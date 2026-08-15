"use server";

import { semSessao } from "@/lib/auth/guard";
import {
  deleteOrder,
  resolverProdutoPorNome,
  updateOrder,
  type OrderUpdate,
} from "@/lib/data/orders";
import type { Order } from "@/lib/types";

export type PedidoResult = { ok: true; pedido: Order } | { ok: false; error: string };
export type DeleteResult = { ok: true } | { ok: false; error: string };

function fail(err: unknown): { ok: false; error: string } {
  const error = err instanceof Error ? err.message : String(err);
  console.error("[pedidos]", error);
  return { ok: false, error };
}

export async function atualizarPedidoAction(
  id: string,
  patch: {
    customerName: string;
    productName: string;
    quantity: string;
    unitPrice: string;
    shopeeOrderId: string;
  },
): Promise<PedidoResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  const quantidade = Number(patch.quantity);
  const nomeProduto = patch.productName.trim() || null;

  // Vírgula é o separador decimal que o operador digita no teclado brasileiro.
  const valorUnitario = Number(patch.unitPrice.trim().replace(",", "."));
  const precoInformado =
    patch.unitPrice.trim() && Number.isFinite(valorUnitario) && valorUnitario >= 0
      ? valorUnitario
      : null;

  const update: OrderUpdate = {
    customerName: patch.customerName.trim() || null,
    productName: nomeProduto,
    quantity: Number.isInteger(quantidade) && quantidade > 0 ? quantidade : null,
    shopeeOrderId: patch.shopeeOrderId.trim() || null,
  };

  try {
    // A conferência humana é justamente onde o vínculo com o catálogo se
    // conserta: re-resolvemos o nome corrigido. O preço só vem do catálogo se
    // o operador deixou o campo em branco — valor digitado manda, senão
    // editar o nome reescreveria um preço histórico já conferido.
    const produto = await resolverProdutoPorNome(nomeProduto);
    update.productId = produto?.id ?? null;
    update.unitPrice = precoInformado ?? produto?.price ?? null;

    return { ok: true, pedido: await updateOrder(id, update) };
  } catch (err) {
    return fail(err);
  }
}

export async function excluirPedidoAction(id: string): Promise<DeleteResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  try {
    await deleteOrder(id);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}
