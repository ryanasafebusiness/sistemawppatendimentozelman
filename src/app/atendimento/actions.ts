"use server";

import { currentUser } from "@/lib/auth/server";
import { invalidarCacheChats } from "@/lib/data/atendimento";
import { pausarParaEnviar, setAssumedBy, setNeedsAttention, setPaused } from "@/lib/data/conversations";
import {
  buscarMensagens,
  enviarTexto,
  instanciaAtiva,
  marcarComoLido,
  resolverMidia,
  type UazInstance,
} from "@/lib/uazapi/client";

export type EstadoConversa = {
  paused: boolean;
  assumedBy: string | null;
  precisaAtendente: boolean;
  resolvedAt: string | null;
};

export type ActionResult =
  | { ok: true; estado: EstadoConversa }
  | { ok: false; error: string };

export type Mensagem = {
  id: string;
  fromMe: boolean;
  texto: string;
  tipo: string;
  arquivo: string | null;
  em: string;
  autor: string;
};

export type MensagensResult =
  | { ok: true; mensagens: Mensagem[]; temMais: boolean }
  | { ok: false; error: string };

export type EnvioResult =
  | { ok: true; pausou: boolean }
  | { ok: false; error: string };

function fail(err: unknown): { ok: false; error: string } {
  const error = err instanceof Error ? err.message : String(err);
  console.error("[atendimento]", error);
  return { ok: false, error };
}

/**
 * O middleware já barra quem não está logado, mas uma Server Action é um
 * endpoint POST como outro qualquer: se o matcher do middleware mudar, ela
 * ficaria aberta. Esta é a segunda tranca.
 */
async function exigirSessao(): Promise<string | null> {
  return (await currentUser()) ? null : "Sessão expirada. Entre novamente.";
}

async function exigirInstancia(): Promise<
  { ok: true; instancia: UazInstance } | { ok: false; error: string }
> {
  const instancia = await instanciaAtiva();
  if (!instancia) return { ok: false, error: "Nenhuma instância conectada." };
  return { ok: true, instancia };
}

/* ------------------------------ pausar/assumir ----------------------------- */

export async function togglePausedAction(
  chatid: string,
  paused: boolean,
): Promise<ActionResult> {
  const semSessao = await exigirSessao();
  if (semSessao) return { ok: false, error: semSessao };

  try {
    const linha = await setPaused(chatid, paused);
    return {
      ok: true,
      estado: {
        paused: linha.paused,
        assumedBy: linha.assumed_by,
        precisaAtendente: linha.needs_attention,
        resolvedAt: linha.attention_resolved_at,
      },
    };
  } catch (err) {
    return fail(err);
  }
}

export async function setAssumedByAction(
  chatid: string,
  assumedBy: string | null,
): Promise<ActionResult> {
  const semSessao = await exigirSessao();
  if (semSessao) return { ok: false, error: semSessao };

  const nome = assumedBy?.trim();
  if (assumedBy !== null && !nome) {
    return { ok: false, error: "Informe o nome de quem vai assumir." };
  }

  try {
    const linha = await setAssumedBy(chatid, nome ?? null);
    return {
      ok: true,
      estado: {
        paused: linha.paused,
        assumedBy: linha.assumed_by,
        precisaAtendente: linha.needs_attention,
        resolvedAt: linha.attention_resolved_at,
      },
    };
  } catch (err) {
    return fail(err);
  }
}

/** O atendente clica aqui depois de resolver o que a Layla escalou. */
export async function resolverAtendenteAction(chatid: string): Promise<ActionResult> {
  const semSessao = await exigirSessao();
  if (semSessao) return { ok: false, error: semSessao };

  try {
    const linha = await setNeedsAttention(chatid, false);
    return {
      ok: true,
      estado: {
        paused: linha.paused,
        assumedBy: linha.assumed_by,
        precisaAtendente: linha.needs_attention,
        resolvedAt: linha.attention_resolved_at,
      },
    };
  } catch (err) {
    return fail(err);
  }
}

/**
 * Quando o operador percebe que precisa de apoio humano, marca a conversa
 * explicitamente no mesmo estado que a Layla usa ao escalar.
 */
export async function chamarAtendenteAction(chatid: string): Promise<ActionResult> {
  const semSessao = await exigirSessao();
  if (semSessao) return { ok: false, error: semSessao };

  try {
    const linha = await setNeedsAttention(chatid, true);
    return {
      ok: true,
      estado: {
        paused: linha.paused,
        assumedBy: linha.assumed_by,
        precisaAtendente: linha.needs_attention,
        resolvedAt: linha.attention_resolved_at,
      },
    };
  } catch (err) {
    return fail(err);
  }
}

/* -------------------------------- mensagens -------------------------------- */

export async function carregarMensagensAction(
  chatid: string,
  limite = 60,
): Promise<MensagensResult> {
  const semSessao = await exigirSessao();
  if (semSessao) return { ok: false, error: semSessao };

  try {
    const inst = await exigirInstancia();
    if (!inst.ok) return inst;

    const { messages, hasMore } = await buscarMensagens(
      inst.instancia.token,
      chatid,
      limite,
    );

    const mensagens = messages
      .map(
        (m): Mensagem => ({
          id: m.messageid || m.id,
          fromMe: m.fromMe,
          texto: m.text ?? "",
          tipo: m.messageType,
          arquivo: m.fileURL || null,
          em: new Date(m.messageTimestamp).toISOString(),
          autor: m.senderName || "",
        }),
      )
      // A API devolve da mais recente para a mais antiga; a leitura é ao contrário.
      .sort((a, b) => a.em.localeCompare(b.em));

    return { ok: true, mensagens, temMais: Boolean(hasMore) };
  } catch (err) {
    return fail(err);
  }
}

/** id da mensagem -> URL da mídia, ou null quando não deu para resolver. */
export type MidiasResult =
  | { ok: true; urls: Record<string, string | null> }
  | { ok: false; error: string };

// Medido com 24 mídias na instância real: lotes de 8 = 1678ms, de 12 = 952ms,
// de 24 = 727ms. A UazAPI aguenta o paralelismo; o teto existe só para não
// disparar centenas de requisições de uma vez numa conversa muito longa.
const LOTE_MIDIA = 24;

/**
 * Resolve a mídia de VÁRIAS mensagens numa chamada só.
 *
 * Uma action por imagem não funciona: o Next serializa Server Actions, uma de
 * cada vez por cliente. Medido na instância real, 8 imagens levavam 2774ms em
 * fila contra 826ms em paralelo (227ms quando a UazAPI já tem em cache).
 * O lote limita quantas requisições sobem de uma vez, para não afogar a API.
 */
export async function carregarMidiasAction(ids: string[]): Promise<MidiasResult> {
  const semSessaoMsg = await exigirSessao();
  if (semSessaoMsg) return { ok: false, error: semSessaoMsg };

  const unicos = [...new Set(ids.filter(Boolean))];
  if (unicos.length === 0) return { ok: true, urls: {} };

  try {
    const inst = await exigirInstancia();
    if (!inst.ok) return inst;

    const urls: Record<string, string | null> = {};

    for (let i = 0; i < unicos.length; i += LOTE_MIDIA) {
      const lote = unicos.slice(i, i + LOTE_MIDIA);
      const resolvidos = await Promise.allSettled(
        lote.map((id) => resolverMidia(inst.instancia.token, id)),
      );
      lote.forEach((id, n) => {
        const r = resolvidos[n];
        urls[id] = r.status === "fulfilled" ? r.value.fileURL || null : null;
      });
    }

    return { ok: true, urls };
  } catch (err) {
    return fail(err);
  }
}

/** Zera as não lidas. Falhar aqui não atrapalha nada, então não propaga erro. */
export async function marcarLidoAction(chatid: string): Promise<void> {
  if (await exigirSessao()) return;
  try {
    const inst = await exigirInstancia();
    if (!inst.ok) return;
    await marcarComoLido(inst.instancia.token, chatid);
    // O contador de não lidas acabou de mudar na UazAPI; o cache de 8s ainda
    // tem o valor velho e faria o badge verde reaparecer no próximo polling.
    invalidarCacheChats();
  } catch (err) {
    console.error("[atendimento] markRead:", err);
  }
}

export async function enviarMensagemAction(
  chatid: string,
  texto: string,
  atendente: string,
): Promise<EnvioResult> {
  const semSessao = await exigirSessao();
  if (semSessao) return { ok: false, error: semSessao };

  const corpo = texto.trim();
  if (!corpo) return { ok: false, error: "Escreva uma mensagem." };

  try {
    const inst = await exigirInstancia();
    if (!inst.ok) return inst;

    // Pausa ANTES de enviar: se o bot responder no meio, o cliente recebe duas
    // respostas. Melhor pausar à toa do que responder em dobro. Uma chamada
    // só (paused + assumed_by juntos) pra não somar duas idas ao banco antes
    // do envio de verdade sair.
    let pausou = false;
    try {
      const linha = await pausarParaEnviar(chatid, atendente.trim() || null);
      pausou = linha.paused;
    } catch (err) {
      console.error("[atendimento] falha ao pausar antes de enviar:", err);
    }

    await enviarTexto(inst.instancia.token, chatid, corpo);
    return { ok: true, pausou };
  } catch (err) {
    return fail(err);
  }
}
