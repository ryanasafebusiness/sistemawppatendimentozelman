"use server";

import { semSessao } from "@/lib/auth/guard";

import {
  lerStatusReindex,
  reindex,
  type ReindexResult,
  type ReindexStatus,
  type ReindexTipo,
} from "@/lib/reindex";

/**
 * Chamada pelo client depois que o CRUD já concluiu, para que a UI não fique
 * bloqueada esperando o n8n responder. Falha aqui não desfaz nada.
 */
export async function reindexAction(tipo: ReindexTipo): Promise<ReindexResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  return reindex(tipo);
}

/**
 * Status da última reindexação, para a tela avisar que o RAG está velho mesmo
 * quando a falha aconteceu em outra sessão (ou em outra aba, ou ontem).
 * Devolve null quando não há registro — a UI trata como "desconhecido" e não
 * inventa um "OK".
 */
export async function reindexStatusAction(tipo: ReindexTipo): Promise<ReindexStatus | null> {
  const bloqueio = await semSessao();
  if (bloqueio) return null;

  return lerStatusReindex(tipo);
}
