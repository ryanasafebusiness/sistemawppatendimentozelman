"use server";

import { semSessao } from "@/lib/auth/guard";
import { detalhesDoChat, instanciaAtiva } from "@/lib/uazapi/client";

export type FotosResult =
  | { ok: true; fotos: Record<string, string | null> }
  | { ok: false; error: string };

const LOTE = 24;

/**
 * Cache de fotos de perfil, no servidor.
 *
 * A foto só existe no `/chat/details`, uma chamada por contato (~223ms; 30 em
 * paralelo levam ~1,5s). Pior: medido na instância real, apenas 1 de 30
 * contatos tem foto acessível — os outros têm a privacidade fechada. Sem
 * cache, o painel gastaria 1,5s a cada abertura para descobrir 29 vezes que
 * não há foto. Guardamos o `null` também, justamente por isso.
 *
 * Foto de perfil muda raramente, então o TTL é longo.
 */
const TTL_MS = 30 * 60_000;
const cache = new Map<string, { em: number; url: string | null }>();

export async function carregarFotosAction(chatids: string[]): Promise<FotosResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  const agora = Date.now();
  const fotos: Record<string, string | null> = {};
  const faltando: string[] = [];

  for (const id of new Set(chatids.filter(Boolean))) {
    const hit = cache.get(id);
    if (hit && agora - hit.em < TTL_MS) fotos[id] = hit.url;
    else faltando.push(id);
  }

  if (faltando.length === 0) return { ok: true, fotos };

  try {
    const instancia = await instanciaAtiva();
    if (!instancia) return { ok: false, error: "Nenhuma instância conectada." };

    for (let i = 0; i < faltando.length; i += LOTE) {
      const lote = faltando.slice(i, i + LOTE);
      const r = await Promise.allSettled(
        lote.map((id) => detalhesDoChat(instancia.token, id)),
      );
      lote.forEach((id, n) => {
        const res = r[n];
        const url =
          res.status === "fulfilled"
            ? res.value.imagePreview || res.value.image || null
            : null;
        cache.set(id, { em: Date.now(), url });
        fotos[id] = url;
      });
    }

    return { ok: true, fotos };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error("[fotos]", error);
    return { ok: false, error };
  }
}
