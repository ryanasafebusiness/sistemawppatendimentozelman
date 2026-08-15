import { NextResponse, type NextRequest } from "next/server";

import { encontrarConversa } from "@/lib/data/conversations";
import { createOrder, resolverProdutoPorNome } from "@/lib/data/orders";
import { autorizado } from "@/lib/n8n-auth";
import { checarLimite } from "@/lib/rate-limit";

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
 *
 * A rota é idempotente: chamar duas vezes com o mesmo `shopeeOrderId` devolve
 * o mesmo pedido (`duplicado: true`) em vez de criar outro.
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

  // Depois da auth e da validação, igual às outras rotas /api/n8n: 401 e 400
  // não consomem cota de quem manda request malformada. A idempotência por
  // `shopee_order_id` já cobre a reexecução do n8n; isto cobre o resto —
  // pedido é escrita de dinheiro, é a rota que menos pode ser martelada.
  const excedeu = checarLimite(request, "pedidos", sender);
  if (excedeu) return excedeu;

  const quantidade =
    typeof quantity === "number" && Number.isInteger(quantity) && quantity > 0 ? quantity : null;

  const nomeProduto =
    typeof productName === "string" && productName.trim() ? productName.trim() : null;

  try {
    const conversa = await encontrarConversa(sender);

    // Resolve o texto livre da Layla contra o catálogo. Se não achar ou ficar
    // ambíguo, segue sem `product_id` — o pedido vale mais que o vínculo.
    const produto = await resolverProdutoPorNome(nomeProduto);

    const { pedido, duplicado, estoque } = await createOrder({
      sender,
      customerName: typeof customerName === "string" && customerName.trim() ? customerName.trim() : null,
      productName: nomeProduto,
      quantity: quantidade,
      productId: produto?.id ?? null,
      // Congela o preço do catálogo no momento da venda.
      unitPrice: produto?.price ?? null,
      shopeeOrderId: typeof shopeeOrderId === "string" && shopeeOrderId.trim() ? shopeeOrderId.trim() : null,
      receiptImageUrl: conversa?.last_receipt_url ?? null,
    });

    return NextResponse.json({
      ok: true,
      pedido,
      duplicado,
      estoque,
      // A venda já aconteceu no WhatsApp; o pedido existe mesmo sem estoque.
      estoqueInsuficiente: (estoque?.faltante ?? 0) > 0,
    });
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error("[api/n8n/pedidos] POST", error);
    return NextResponse.json({ error }, { status: 500 });
  }
}
