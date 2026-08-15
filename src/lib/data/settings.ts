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
const cache = new Map<string, { em: number; valor: string | null }>();

export function invalidarCacheSettings() {
  cache.clear();
}

export async function getSetting(key: string): Promise<string | null> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.em < TTL_MS) return hit.valor;

  const { data, error } = await supabase()
    .from("app_settings")
    .select("value")
    .eq("key", key)
    .maybeSingle();

  if (error) {
    // Configuração indisponível não pode derrubar o painel: o chamador cai
    // no valor da variável de ambiente.
    console.error("[settings] leitura falhou:", error.message);
    return null;
  }

  const valor = data?.value ?? null;
  cache.set(key, { em: Date.now(), valor });
  return valor;
}

export async function setSetting(key: string, value: string | null): Promise<void> {
  const { error } = await supabase()
    .from("app_settings")
    .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: "key" });

  if (error) throw new Error(`Erro ao salvar a configuração: ${error.message}`);
  invalidarCacheSettings();
}
