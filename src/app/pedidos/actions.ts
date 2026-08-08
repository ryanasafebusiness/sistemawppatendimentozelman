"use server";

import { semSessao } from "@/lib/auth/guard";
import { deleteOrder, updateOrder, type OrderUpdate } from "@/lib/data/orders";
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
    shopeeOrderId: string;
  },
): Promise<PedidoResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  const quantidade = Number(patch.quantity);

  const update: OrderUpdate = {
    customerName: patch.customerName.trim() || null,
    productName: patch.productName.trim() || null,
    quantity: Number.isInteger(quantidade) && quantidade > 0 ? quantidade : null,
    shopeeOrderId: patch.shopeeOrderId.trim() || null,
  };

  try {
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
