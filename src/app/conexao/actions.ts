"use server";

import { semSessao } from "@/lib/auth/guard";
import { CHAVES, getSetting, setSetting } from "@/lib/data/settings";
import { env } from "@/lib/env";
import {
  adminTokenAtivo,
  baseUrlAtiva,
  conectarInstancia,
  configurarWebhook,
  desconectarInstancia,
  desligarWebhook,
  inspecionarToken,
  instanciaAtiva,
  instanciaPorId,
  invalidarCacheInstancia,
  listarInstancias,
  semToken,
  tokenAtivo,
  webhookAtual,
  type InstanciaPublica,
} from "@/lib/uazapi/client";

/**
 * Path REGISTRADO no n8n hoje para o workflow "layla" — mesma lógica do
 * comentário em `src/lib/reindex.ts`: se o workflow for renomeado lá, troca
 * aqui também.
 */
const LAYLA_WEBHOOK_URL = () => `${env.N8N_BASE_URL}/webhook/zelman-wpp`;

/**
 * Liga a Layla na instância escolhida e DESLIGA em todas as outras da conta.
 *
 * O desligamento é a parte que faltava. O webhook é por instância e não segue
 * o número: antes, trocar de instância no painel só ligava a nova, e a antiga
 * seguia despejando mensagem na Layla indefinidamente. Foi assim que dois
 * WhatsApps diferentes passaram a alimentar o mesmo workflow — com o agente
 * atendendo clientes de um número que o painel nem listava.
 *
 * Best-effort de propósito: a instância já foi validada e salva, e uma falha
 * de rede aqui não pode desfazer a escolha. O que não deu certo aparece no
 * selo "Layla ligada/desligada" da tela.
 */
async function aplicarAutomacao(tokenEscolhido: string): Promise<void> {
  const url = LAYLA_WEBHOOK_URL();

  try {
    await configurarWebhook(tokenEscolhido, url);
  } catch (err) {
    console.error("[conexao] falha ao ligar a automação na instância:", err);
  }

  // Sem admin token não dá para enumerar as outras; nesse caso o operador
  // precisa desligar manualmente na UazAPI. A tela avisa.
  let outras: string[] = [];
  try {
    outras = (await listarInstancias())
      .map((i) => i.token)
      .filter((t) => t && t !== tokenEscolhido);
  } catch (err) {
    console.error("[conexao] falha ao listar instâncias para desligar:", err);
    return;
  }

  await Promise.allSettled(
    outras.map(async (t) => {
      try {
        const atuais = await webhookAtual(t);
        // Só mexe em quem aponta para a Layla: outras automações da conta,
        // apontando para outro lugar, não são problema do painel.
        if (!atuais.some((w) => w.enabled && w.url === url)) return;
        await desligarWebhook(t, url);
        console.log("[conexao] webhook da Layla desligado numa instância antiga");
      } catch (err) {
        console.error("[conexao] falha ao desligar webhook de instância antiga:", err);
      }
    }),
  );
}

export type ConexaoEstado = {
  /** A instância escolhida no painel. null = nenhuma conectada ainda. */
  ativa: InstanciaPublica | null;
  qrcode: string | null;
  paircode: string | null;
  /** Últimos caracteres do token, só para você reconhecer qual está em uso. */
  tokenMascarado: string | null;
  /** true = webhook desta instância está ligado E apontando pra Layla. */
  automacaoLigada: boolean;
  /**
   * Todas as instâncias da conta, para você escolher. Vem vazia quando não há
   * admin token configurado — aí a tela cai no modo manual (colar o token).
   */
  instancias: InstanciaPublica[];
  /** false = sem admin token, não dá para listar. */
  podeListar: boolean;
  /** Servidor UazAPI em uso, para a tela mostrar e deixar editar. */
  servidor: string | null;
  /** true = servidor definido no painel; false = ainda o do ambiente. */
  servidorDoPainel: boolean;
  /** true = existe admin token (do painel ou do ambiente). */
  temAdminToken: boolean;
};

export type ConexaoResult =
  | { ok: true; estado: ConexaoEstado }
  | { ok: false; error: string };

/** Prévia da instância de um token candidato, ANTES de trocar de verdade. */
export type PreviaResult =
  | { ok: true; previa: InstanciaPublica }
  | { ok: false; error: string };

function fail(err: unknown): { ok: false; error: string } {
  const error = err instanceof Error ? err.message : String(err);
  console.error("[conexao]", error);
  return { ok: false, error };
}

function mascarar(token: string | null): string | null {
  if (!token) return null;
  return token.length <= 8 ? "••••" : `••••${token.slice(-6)}`;
}

/** true só se algum webhook da instância está ligado e aponta pra Layla. */
async function automacaoLigada(token: string): Promise<boolean> {
  try {
    const webhooks = await webhookAtual(token);
    const alvo = LAYLA_WEBHOOK_URL();
    return webhooks.some((w) => w.enabled && w.url === alvo);
  } catch (err) {
    console.error("[conexao] falha ao ler o webhook da instância:", err);
    return false;
  }
}

/**
 * Nunca devolve token — só o que pode aparecer no browser.
 *
 * A lista passa por `semToken()` uma a uma: `/instance/all` traz o token de
 * TODAS as instâncias da conta, e nenhum deles pode chegar ao cliente. A tela
 * escolhe por `id`; quem resolve id -> token é sempre o servidor.
 */
async function montarEstado(qrcode?: string, paircode?: string): Promise<ConexaoEstado> {
  invalidarCacheInstancia();
  const [ativa, atual, listaRes, servidor, servidorSalvo, admin] = await Promise.all([
    instanciaAtiva(),
    tokenAtivo(),
    listarInstancias().catch((err) => {
      console.error("[conexao] falha ao listar instâncias:", err);
      return [] as Awaited<ReturnType<typeof listarInstancias>>;
    }),
    baseUrlAtiva().catch(() => null),
    getSetting(CHAVES.uazapiBaseUrl),
    adminTokenAtivo(),
  ]);

  return {
    ativa: ativa ? semToken(ativa) : null,
    qrcode: qrcode || ativa?.qrcode || null,
    paircode: paircode || ativa?.paircode || null,
    tokenMascarado: mascarar(atual),
    automacaoLigada: ativa ? await automacaoLigada(ativa.token) : false,
    instancias: listaRes.map(semToken),
    podeListar: listaRes.length > 0,
    servidor,
    servidorDoPainel: Boolean(servidorSalvo),
    temAdminToken: Boolean(admin),
  };
}

export async function carregarEstadoAction(): Promise<ConexaoResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  try {
    return { ok: true, estado: await montarEstado() };
  } catch (err) {
    return fail(err);
  }
}

export async function conectarAction(telefone?: string): Promise<ConexaoResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  try {
    const ativa = await instanciaAtiva();
    if (!ativa) {
      return {
        ok: false,
        error: "Nenhuma instância conectada. Escolha uma na lista acima.",
      };
    }
    const r = await conectarInstancia(ativa.token, telefone?.trim() || undefined);
    return { ok: true, estado: await montarEstado(r.qrcode, r.paircode) };
  } catch (err) {
    return fail(err);
  }
}

/** Liga a automação na instância ativa agora, sem trocar de token. */
export async function ativarAutomacaoAction(): Promise<ConexaoResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  try {
    const ativa = await instanciaAtiva();
    if (!ativa) return { ok: false, error: "Nenhuma instância configurada." };

    await aplicarAutomacao(ativa.token);
    return { ok: true, estado: await montarEstado() };
  } catch (err) {
    return fail(err);
  }
}

export async function desconectarAction(): Promise<ConexaoResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  try {
    const ativa = await instanciaAtiva();
    if (!ativa) return { ok: false, error: "Nenhuma instância configurada." };
    await desconectarInstancia(ativa.token);
    return { ok: true, estado: await montarEstado() };
  } catch (err) {
    return fail(err);
  }
}

export async function validarTokenAction(token: string): Promise<PreviaResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  const limpo = token.trim();
  if (!limpo) return { ok: false, error: "Cole o token da instância." };

  try {
    const instancia = await inspecionarToken(limpo);
    if (!instancia) {
      return { ok: false, error: "Token inválido: a UazAPI não reconheceu." };
    }
    return { ok: true, previa: semToken(instancia) };
  } catch {
    return {
      ok: false,
      error: "Token inválido ou instância inacessível. Confira e tente de novo.",
    };
  }
}

export async function trocarInstanciaAction(token: string): Promise<ConexaoResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  const limpo = token.trim();
  if (!limpo) return { ok: false, error: "Cole o token da instância." };

  try {
    const instancia = await inspecionarToken(limpo);
    if (!instancia) {
      return { ok: false, error: "Token inválido: a UazAPI não reconheceu." };
    }

    await setSetting(CHAVES.uazapiToken, limpo);
    invalidarCacheInstancia();
    await aplicarAutomacao(limpo);
    return { ok: true, estado: await montarEstado() };
  } catch (err) {
    return fail(err);
  }
}

/**
 * Troca o servidor UazAPI que o painel usa.
 *
 * Solta a instância escolhida junto, e isso não é zelo excessivo: o token de
 * uma instância só existe dentro do servidor que a hospeda. Mantê-lo depois de
 * trocar a URL faria o painel bater num host novo com credencial de outro —
 * todas as chamadas falhariam com erro de autenticação, e a tela mostraria
 * "instância inválida" em vez de "escolha uma instância".
 *
 * O webhook da instância antiga NÃO é desligado aqui: ela vive no servidor
 * anterior, que pode nem estar mais acessível. Se ela ainda apontar para a
 * Layla, é preciso desligar por lá — a tela avisa.
 */
export async function salvarServidorAction(
  baseUrl: string,
  adminToken: string,
): Promise<ConexaoResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  const url = baseUrl.trim().replace(/\/+$/, "");
  if (!url) return { ok: false, error: "Informe a URL do servidor UazAPI." };

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, error: "URL inválida. Use algo como https://seu-servidor.com" };
  }
  if (parsed.protocol !== "https:" && parsed.hostname !== "localhost") {
    return { ok: false, error: "Use https:// — o token da instância viaja nessa conexão." };
  }

  try {
    const anterior = await baseUrlAtiva().catch(() => null);
    const mudou = anterior !== url;

    await setSetting(CHAVES.uazapiBaseUrl, url);
    await setSetting(CHAVES.uazapiAdminToken, adminToken.trim() || null);

    if (mudou) await setSetting(CHAVES.uazapiToken, null);
    invalidarCacheInstancia();

    return { ok: true, estado: await montarEstado() };
  } catch (err) {
    return fail(err);
  }
}

/**
 * Conecta o painel à instância escolhida na lista.
 *
 * Recebe `id` e não token: o token de cada instância nunca sai do servidor.
 */
export async function selecionarInstanciaAction(id: string): Promise<ConexaoResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  const limpo = id.trim();
  if (!limpo) return { ok: false, error: "Escolha uma instância." };

  try {
    const instancia = await instanciaPorId(limpo);
    if (!instancia) {
      return {
        ok: false,
        error: "Instância não encontrada na conta. Atualize a lista e tente de novo.",
      };
    }

    await setSetting(CHAVES.uazapiToken, instancia.token);
    invalidarCacheInstancia();
    await aplicarAutomacao(instancia.token);
    return { ok: true, estado: await montarEstado() };
  } catch (err) {
    return fail(err);
  }
}

/**
 * Solta a instância: o painel volta a não operar nenhuma.
 *
 * Desliga a Layla junto — deixar o webhook ligado numa instância que o painel
 * não gerencia mais é exatamente o defeito que trouxe dois WhatsApps para o
 * mesmo workflow.
 */
export async function desconectarDoPainelAction(): Promise<ConexaoResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  try {
    const atual = await tokenAtivo();
    if (atual) {
      try {
        await desligarWebhook(atual, LAYLA_WEBHOOK_URL());
      } catch (err) {
        console.error("[conexao] falha ao desligar a Layla ao desconectar:", err);
      }
    }

    await setSetting(CHAVES.uazapiToken, null);
    invalidarCacheInstancia();
    return { ok: true, estado: await montarEstado() };
  } catch (err) {
    return fail(err);
  }
}
