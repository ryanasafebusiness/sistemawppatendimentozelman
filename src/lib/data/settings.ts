import "server-only";

import { supabase } from "@/lib/supabase";

export const CHAVES = {
  /** Servidor UazAPI. Sobrescreve `UAZAPI_BASE_URL` do ambiente. */
  uazapiBaseUrl: "uazapi_base_url",
  /** Admin token do servidor acima. Sobrescreve `UAZAPI_ADMIN_TOKEN`. */
  uazapiAdminToken: "uazapi_admin_token",
  uazapiToken: "uazapi_token",
  pixKey: "pix_key",
  shopeeFreteUrl: "shopee_frete_url",
} as const;

/**
 * Cache curto: `tokenAtivo()` é chamado em toda operação da UazAPI, e sem isso
 * cada uma pagaria uma ida ao Postgres antes da chamada útil.
 */
const TTL_MS = 30_000;
/**
 * Erro de leitura vale bem menos: sem isto, uma falha no Supabase não era
 * guardada de jeito nenhum e cada chamada seguinte tentava de novo, em série,
 * antes de cair no valor do ambiente. Um TTL curto absorve a rajada sem
 * atrasar a recuperação.
 */
const TTL_ERRO_MS = 5_000;

const cache = new Map<string, { ate: number; valor: string | null }>();
/**
 * Leituras em voo, por chave.
 *
 * O cache é lookup, não semáforo: duas leituras simultâneas da MESMA chave
 * (acontece toda vez que `listarAtendimento` resolve token e base URL ao mesmo
 * tempo) davam dois SELECT idênticos, porque nenhuma das duas tinha terminado
 * para popular o cache da outra. Aqui a segunda pega carona na primeira.
 */
const emVoo = new Map<string, Promise<void>>();

export function invalidarCacheSettings() {
  cache.clear();
  emVoo.clear();
}

function noPrazo(key: string): { ate: number; valor: string | null } | null {
  const hit = cache.get(key);
  return hit && Date.now() < hit.ate ? hit : null;
}

/** Uma consulta só para todas as chaves pedidas. */
async function ler(keys: string[]): Promise<void> {
  const { data, error } = await supabase()
    .from("app_settings")
    .select("key, value")
    .in("key", keys);

  if (error) {
    // Configuração indisponível não pode derrubar o painel: o chamador cai
    // no valor da variável de ambiente.
    console.error("[settings] leitura falhou:", error.message);
    const ate = Date.now() + TTL_ERRO_MS;
    for (const k of keys) cache.set(k, { ate, valor: null });
    return;
  }

  const ate = Date.now() + TTL_MS;
  const porChave = new Map(
    (data ?? []).map((l) => [(l as { key: string }).key, (l as { value: string | null }).value ?? null]),
  );
  // Chave ausente na tabela também entra no cache, senão toda leitura de uma
  // configuração nunca preenchida (o normal em instalação nova) vai ao banco.
  for (const k of keys) cache.set(k, { ate, valor: porChave.get(k) ?? null });
}

/**
 * Várias configurações numa ida só ao Postgres.
 *
 * O `app_settings` tem 6 linhas: o custo de ler uma chave ou seis é o mesmo
 * (medido com EXPLAIN ANALYZE: 0,10ms de execução contra ~165ms de round-trip
 * do PostgREST). O que pesa é a QUANTIDADE de idas, não o tamanho da consulta.
 */
export async function getSettings(keys: string[]): Promise<Record<string, string | null>> {
  const faltando = keys.filter((k) => !noPrazo(k) && !emVoo.has(k));

  if (faltando.length > 0) {
    const p = ler(faltando).finally(() => {
      for (const k of faltando) emVoo.delete(k);
    });
    for (const k of faltando) emVoo.set(k, p);
  }

  await Promise.all(keys.map((k) => (noPrazo(k) ? undefined : emVoo.get(k))));

  return Object.fromEntries(keys.map((k) => [k, cache.get(k)?.valor ?? null]));
}

export async function getSetting(key: string): Promise<string | null> {
  return (await getSettings([key]))[key];
}

export async function setSetting(key: string, value: string | null): Promise<void> {
  const { error } = await supabase()
    .from("app_settings")
    .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: "key" });

  if (error) throw new Error(`Erro ao salvar a configuração: ${error.message}`);
  invalidarCacheSettings();
}
