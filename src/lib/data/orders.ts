import "server-only";

import { supabase } from "@/lib/supabase";
import type { Order } from "@/lib/types";

const COLUMNS =
  "id, sender, customer_name, product_name, quantity, shopee_order_id, receipt_image_url, created_at";

export async function listOrders(): Promise<Order[]> {
  const { data, error } = await supabase()
    .from("orders")
    .select(COLUMNS)
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Erro ao listar pedidos: ${error.message}`);
  return (data ?? []) as Order[];
}

export type OrderInput = {
  sender: string;
  customerName: string | null;
  productName: string | null;
  quantity: number | null;
  shopeeOrderId: string | null;
  receiptImageUrl: string | null;
};

export async function createOrder(input: OrderInput): Promise<Order> {
  const { data, error } = await supabase()
    .from("orders")
    .insert({
      sender: input.sender,
      customer_name: input.customerName,
      product_name: input.productName,
      quantity: input.quantity,
      shopee_order_id: input.shopeeOrderId,
      receipt_image_url: input.receiptImageUrl,
    })
    .select(COLUMNS)
    .single();

  if (error) throw new Error(`Erro ao salvar o pedido: ${error.message}`);
  return data as Order;
}

export type OrderUpdate = Partial<
  Pick<OrderInput, "customerName" | "productName" | "quantity" | "shopeeOrderId">
>;

export async function updateOrder(id: string, patch: OrderUpdate): Promise<Order> {
  const dbPatch: Record<string, unknown> = {};
  if ("customerName" in patch) dbPatch.customer_name = patch.customerName;
  if ("productName" in patch) dbPatch.product_name = patch.productName;
  if ("quantity" in patch) dbPatch.quantity = patch.quantity;
  if ("shopeeOrderId" in patch) dbPatch.shopee_order_id = patch.shopeeOrderId;

  const { data, error } = await supabase()
    .from("orders")
    .update(dbPatch)
    .eq("id", id)
    .select(COLUMNS)
    .single();

  if (error) throw new Error(`Erro ao editar o pedido: ${error.message}`);
  return data as Order;
}

export async function deleteOrder(id: string): Promise<void> {
  const { error } = await supabase().from("orders").delete().eq("id", id);
  if (error) throw new Error(`Erro ao excluir o pedido: ${error.message}`);
}
