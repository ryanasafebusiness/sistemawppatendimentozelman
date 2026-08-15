import { NextResponse, type NextRequest } from "next/server";

import { CHAVES, getSetting } from "@/lib/data/settings";
import { autorizado } from "@/lib/n8n-auth";
import { checarLimite } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Chave PIX e link de frete que a Layla usa na conversa — configurados na
 * tela de Configurações, não no prompt. Assim dá pra trocar sem editar o
 * workflow no n8n.
 */
export async function GET(request: NextRequest) {
  if (!autorizado(request)) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  // Esta rota não recebe `sender` — sobra só o teto por origem. Ela é a mais
  // barata das quatro (duas leituras cacheadas por 30s), então o limite alto
  // por IP é proteção suficiente.
  const excedeu = checarLimite(request, "config", null);
  if (excedeu) return excedeu;

  try {
    const [pixKey, shopeeFreteUrl] = await Promise.all([
      getSetting(CHAVES.pixKey),
      getSetting(CHAVES.shopeeFreteUrl),
    ]);
    return NextResponse.json({ pixKey, shopeeFreteUrl });
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error("[api/n8n/config] GET", error);
    return NextResponse.json({ error }, { status: 500 });
  }
}
