"use server";

import { semSessao } from "@/lib/auth/guard";

import { reindex, type ReindexResult, type ReindexTipo } from "@/lib/reindex";

/**
 * Chamada pelo client depois que o CRUD já concluiu, para que a UI não fique
 * bloqueada esperando o n8n responder. Falha aqui não desfaz nada.
 */
export async function reindexAction(tipo: ReindexTipo): Promise<ReindexResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  return reindex(tipo);
}
