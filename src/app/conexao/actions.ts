"use server";

import { semSessao } from "@/lib/auth/guard";
import { CHAVES, getSetting, setSetting } from "@/lib/data/settings";
import { env } from "@/lib/env";
import {
  conectarInstancia,
  configurarWebhook,
  desconectarInstancia,
  inspecionarToken,
  instanciaAtiva,
  invalidarCacheInstancia,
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
 * Liga a automação na instância ativa. Best-effort: o webhook é por
 * instância (não segue o número sozinho), então isso precisa rodar sempre
 * que o painel troca de token — mas uma falha aqui não pode quebrar a troca
 * em si, o token já foi validado e salvo.
 */
async function ligarAutomacao(token: string): Promise<void> {
  try {
    await configurarWebhook(token, LAYLA_WEBHOOK_URL());
  } catch (err) {
    console.error("[conexao] falha ao ligar a automação na instância:", err);
  }
}

export type ConexaoEstado = {
  /** A instância do UAZAPI_TOKEN. null quando o token é inválido. */
  ativa: InstanciaPublica | null;
  qrcode: string | null;
  paircode: string | null;
  /** Últimos caracteres do token, só para você reconhecer qual está em uso. */
  tokenMascarado: string | null;
  /** true = veio da tela; false = ainda é o valor da variável de ambiente. */
  vemDoBanco: boolean;
  /** true = webhook desta instância está ligado E apontando pra Layla. */
  automacaoLigada: boolean;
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

/** Nunca devolve o token — só o que pode aparecer no browser. */
async function montarEstado(qrcode?: string, paircode?: string): Promise<ConexaoEstado> {
  invalidarCacheInstancia();
  const [ativa, salvo, atual] = await Promise.all([
    instanciaAtiva(),
    getSetting(CHAVES.uazapiToken),
    tokenAtivo(),
  ]);

  return {
    ativa: ativa ? semToken(ativa) : null,
    qrcode: qrcode || ativa?.qrcode || null,
    paircode: paircode || ativa?.paircode || null,
    tokenMascarado: mascarar(atual),
    vemDoBanco: Boolean(salvo),
    automacaoLigada: ativa ? await automacaoLigada(ativa.token) : false,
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
        error: "Token de instância inválido. Confira UAZAPI_TOKEN no ambiente.",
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

    await configurarWebhook(ativa.token, LAYLA_WEBHOOK_URL());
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
    await ligarAutomacao(limpo);
    return { ok: true, estado: await montarEstado() };
  } catch (err) {
    return fail(err);
  }
}

export async function restaurarPadraoAction(): Promise<ConexaoResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  try {
    await setSetting(CHAVES.uazapiToken, null);
    invalidarCacheInstancia();
    const doAmbiente = await tokenAtivo();
    if (doAmbiente) await ligarAutomacao(doAmbiente);
    return { ok: true, estado: await montarEstado() };
  } catch (err) {
    return fail(err);
  }
}
