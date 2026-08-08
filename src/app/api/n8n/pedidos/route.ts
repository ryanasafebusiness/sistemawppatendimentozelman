import { NextResponse, type NextRequest } from "next/server";

import { encontrarConversa } from "@/lib/data/conversations";
import { createOrder } from "@/lib/data/orders";
import { autorizado } from "@/lib/n8n-auth";

export const dynamic = "force-dynamic";

/**
 * A Layla chama isso quando o cliente manda o ID da compra do frete na
 * Shopee — depois de já ter mandado o comprovante do PIX. Sem validação de
 * valor: isso fica pra conferência humana na aba Pedidos.
 *
 * O comprovante NÃO vem no corpo: a Layla não teria como reproduzir a imagem
 * como argumento de function-call de forma confiável, e a imagem pode ter
 * chegado numa mensagem (execução) anterior. Em vez disso, todo `sender`
 * grava sua última imagem recebida via `/api/n8n/comprovante` — aqui só
 * lemos o que já está salvo pra esse sender.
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

  const { sender, customerName, productName, quantity, shopeeOrderId } = (corpo ?? {}) as {
    sender?: unknown;
    customerName?: unknown;
    productName?: unknown;
    quantity?: unknown;
    shopeeOrderId?: unknown;
  };

  if (typeof sender !== "string" || !sender.trim()) {
    return NextResponse.json({ error: "Informe { sender: string }." }, { status: 400 });
  }

  const quantidade =
    typeof quantity === "number" && Number.isInteger(quantity) && quantity > 0 ? quantity : null;

  try {
    const conversa = await encontrarConversa(sender);
    const pedido = await createOrder({
      sender,
      customerName: typeof customerName === "string" && customerName.trim() ? customerName.trim() : null,
      productName: typeof productName === "string" && productName.trim() ? productName.trim() : null,
      quantity: quantidade,
      shopeeOrderId: typeof shopeeOrderId === "string" && shopeeOrderId.trim() ? shopeeOrderId.trim() : null,
      receiptImageUrl: conversa?.last_receipt_url ?? null,
    });
    return NextResponse.json({ ok: true, pedido });
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error("[api/n8n/pedidos] POST", error);
    return NextResponse.json({ error }, { status: 500 });
  }
}
