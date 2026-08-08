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
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
        Pedidos
      </h1>
      <p className="mt-1 mb-6 text-sm text-slate-500 dark:text-slate-400 text-pretty">
        Nome, comprovante e ID da compra do frete que a Layla registrou. Sem validação
        automática de valor — confira o comprovante aqui.
      </p>

      <PedidosClient pedidosIniciais={pedidos} erroInicial={error} />
    </div>
  );
}
