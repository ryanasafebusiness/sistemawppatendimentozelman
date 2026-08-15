import { NextResponse, type NextRequest } from "next/server";

import { setLastReceiptUrl } from "@/lib/data/conversations";
import { autorizado } from "@/lib/n8n-auth";
import { checarLimite } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Chamada pelo workflow (não pela IA) toda vez que chega uma imagem — não é
 * uma decisão da Layla, é passo automático do fluxo. Guarda a última imagem
 * do sender; `POST /api/n8n/pedidos` lê isso na hora de criar o pedido.
 */
export async function POST(request: NextRequest) {
  if (!autorizado(request)) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  let corpo: unknown;
  try {
    corpo = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });
  }

  const { sender, receiptImageUrl } = (corpo ?? {}) as {
    sender?: unknown;
    receiptImageUrl?: unknown;
  };

  if (typeof sender !== "string" || !sender.trim()) {
    return NextResponse.json({ error: "Informe { sender: string }." }, { status: 400 });
  }
  if (typeof receiptImageUrl !== "string" || !receiptImageUrl.trim()) {
    return NextResponse.json({ error: "Informe { receiptImageUrl: string }." }, { status: 400 });
  }

  const excedeu = checarLimite(request, "comprovante", sender);
  if (excedeu) return excedeu;

  try {
    await setLastReceiptUrl(sender, receiptImageUrl.trim());
    return NextResponse.json({ ok: true });
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error("[api/n8n/comprovante] POST", error);
    return NextResponse.json({ error }, { status: 500 });
  }
}
