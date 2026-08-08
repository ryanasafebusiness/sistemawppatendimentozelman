import "server-only";

import { env } from "./env";

export type ReindexTipo = "produtos" | "conhecimento";

/**
 * Estes são os paths REGISTRADOS no n8n hoje — conferidos contra a instância.
 * O projeto foi renomeado para "Zelman System", mas os webhooks continuam com
 * o nome antigo; renomear aqui sem renomear lá quebra a reindexação em
 * silêncio. Se um dia os workflows virarem `zelman-reindex-*`, troque aqui.
 */
const WEBHOOKS: Record<ReindexTipo, string> = {
  produtos: "/webhook/layla-reindex-produtos",
  conhecimento: "/webhook/layla-reindex-conhecimento",
};

export type ReindexResult = { ok: boolean; error?: string };

/**
 * Dispara a reindexação do RAG no n8n. Best-effort: qualquer falha é logada
 * e devolvida no retorno, mas nunca lança — a operação de CRUD que já rodou
 * no Supabase continua valendo.
 */
export async function reindex(tipo: ReindexTipo): Promise<ReindexResult> {
  let url: string;
  try {
    url = `${env.N8N_BASE_URL}${WEBHOOKS[tipo]}`;
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error(`[reindex:${tipo}] config inválida:`, error);
    return { ok: false, error };
  }

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tipo, triggered_at: new Date().toISOString() }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      const error = `webhook respondeu ${res.status}`;
      console.error(`[reindex:${tipo}] ${error}`);
      return { ok: false, error };
    }

    return { ok: true };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error(`[reindex:${tipo}] falha ao chamar o webhook:`, error);
    return { ok: false, error };
  }
}
