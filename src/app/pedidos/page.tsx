import { listOrders } from "@/lib/data/orders";
import type { Order } from "@/lib/types";

import { PedidosClient } from "./pedidos-client";

export const dynamic = "force-dynamic";

export default async function PedidosPage() {
  let pedidos: Order[] = [];
  let error: string | null = null;

  try {
    pedidos = await listOrders();
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PedidosClient pedidosIniciais={pedidos} erroInicial={error} />
    </div>
  );
}
