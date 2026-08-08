"use server";

import { semSessao } from "@/lib/auth/guard";
import { CHAVES, getSetting, setSetting } from "@/lib/data/settings";

export type ConfigEstado = {
  pixKey: string | null;
  shopeeFreteUrl: string | null;
};

export type ConfigResult =
  | { ok: true; estado: ConfigEstado }
  | { ok: false; error: string };

function fail(err: unknown): { ok: false; error: string } {
  const error = err instanceof Error ? err.message : String(err);
  console.error("[configuracoes]", error);
  return { ok: false, error };
}

export async function carregarConfigAction(): Promise<ConfigResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  try {
    const [pixKey, shopeeFreteUrl] = await Promise.all([
      getSetting(CHAVES.pixKey),
      getSetting(CHAVES.shopeeFreteUrl),
    ]);
    return { ok: true, estado: { pixKey, shopeeFreteUrl } };
  } catch (err) {
    return fail(err);
  }
}

export async function salvarConfigAction(
  pixKey: string,
  shopeeFreteUrl: string,
): Promise<ConfigResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  const pix = pixKey.trim();
  const frete = shopeeFreteUrl.trim();
  if (!pix) return { ok: false, error: "Informe a chave PIX." };
  if (!frete) return { ok: false, error: "Informe o link de frete da Shopee." };

  try {
    await setSetting(CHAVES.pixKey, pix);
    await setSetting(CHAVES.shopeeFreteUrl, frete);
    return { ok: true, estado: { pixKey: pix, shopeeFreteUrl: frete } };
  } catch (err) {
    return fail(err);
  }
}
