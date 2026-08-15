import "server-only";

import { supabase } from "@/lib/supabase";
import type { Order } from "@/lib/types";

const COLUMNS =
  "id, sender, customer_name, product_name, quantity, product_id, unit_price, shopee_order_id, receipt_image_url, stock_shortfall, created_at";

/** Janela da dedup por sender quando não há `shopee_order_id` para servir de chave. */
const JANELA_DEDUP_MS = 60_000;

export async function listOrders(): Promise<Order[]> {
  const { data, error } = await supabase()
    .from("orders")
    .select(COLUMNS)
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Erro ao listar pedidos: ${error.message}`);
  return (data ?? []).map(normalize);
}

export type OrderInput = {
  sender: string;
  customerName: string | null;
  productName: string | null;
  quantity: number | null;
  productId: string | null;
  unitPrice: number | null;
  shopeeOrderId: string | null;
  receiptImageUrl: string | null;
};

export type BaixaEstoque = {
  estoqueAnterior: number;
  estoqueAtual: number;
  /** Unidades que não couberam no estoque. 0 quando a venda foi coberta. */
  faltante: number;
};

export type CreateOrderResult = {
  pedido: Order;
  /** true quando a chamada caiu num pedido que já existia (retentativa do n8n). */
  duplicado: boolean;
  /** null quando não houve baixa: pedido deduplicado, sem produto do catálogo ou sem quantidade. */
  estoque: BaixaEstoque | null;
};

/**
 * Idempotente por `shopee_order_id`. O n8n reexecuta nós e a Layla às vezes
 * chama a tool duas vezes: sem isso, cada retentativa virava pedido duplicado.
 *
 * A checagem prévia resolve o caso comum (retentativa alguns segundos depois);
 * a violação de unique (23505) resolve a corrida real — duas execuções
 * simultâneas em que ambas passaram pelo SELECT antes de qualquer INSERT.
 * Nesse caminho o 23505 é sucesso, não erro.
 */
export async function createOrder(input: OrderInput): Promise<CreateOrderResult> {
  const existente = await encontrarPedidoRepetido(input);
  if (existente) {
    return { pedido: await mesclarPedido(existente, input), duplicado: true, estoque: null };
  }

  const { data, error } = await supabase()
    .from("orders")
    .insert(paraLinha(input))
    .select(COLUMNS)
    .single();

  if (error) {
    if (error.code === "23505" && input.shopeeOrderId) {
      const vencedor = await buscarPorShopeeOrderId(input.shopeeOrderId);
      if (vencedor) {
        return { pedido: await mesclarPedido(vencedor, input), duplicado: true, estoque: null };
      }
    }
    throw new Error(`Erro ao salvar o pedido: ${error.message}`);
  }

  const pedido = normalize(data);

  // Só a criação dá baixa. Se descontássemos também na dedup, uma retentativa
  // do n8n zeraria o estoque duas vezes pela mesma venda.
  const estoque = await baixarEstoque(pedido);
  if (estoque && estoque.faltante > 0) {
    return { pedido: await registrarFalta(pedido, estoque.faltante), duplicado: false, estoque };
  }

  return { pedido, duplicado: false, estoque };
}

export type OrderUpdate = Partial<
  Pick<
    OrderInput,
    "customerName" | "productName" | "quantity" | "productId" | "unitPrice" | "shopeeOrderId"
  >
>;

export async function updateOrder(id: string, patch: OrderUpdate): Promise<Order> {
  const dbPatch: Record<string, unknown> = {};
  if ("customerName" in patch) dbPatch.customer_name = patch.customerName;
  if ("productName" in patch) dbPatch.product_name = patch.productName;
  if ("quantity" in patch) dbPatch.quantity = patch.quantity;
  if ("productId" in patch) dbPatch.product_id = patch.productId;
  if ("unitPrice" in patch) dbPatch.unit_price = patch.unitPrice;
  if ("shopeeOrderId" in patch) dbPatch.shopee_order_id = patch.shopeeOrderId;

  const { data, error } = await supabase()
    .from("orders")
    .update(dbPatch)
    .eq("id", id)
    .select(COLUMNS)
    .single();

  if (error) throw new Error(`Erro ao editar o pedido: ${error.message}`);
  return normalize(data);
}

export async function deleteOrder(id: string): Promise<void> {
  const { error } = await supabase().from("orders").delete().eq("id", id);
  if (error) throw new Error(`Erro ao excluir o pedido: ${error.message}`);
}

export type ProdutoResolvido = { id: string; price: number };

/**
 * A Layla manda o nome do produto como texto livre. Resolvemos para o catálogo
 * só quando não há dúvida: um único produto ativo casando (primeiro nome exato
 * case-insensitive, depois "contém"). Ambíguo ou desconhecido devolve null —
 * o pedido é gravado só com o texto livre e a conferência é humana na aba
 * Pedidos. Nunca falhar o pedido por causa disso: a venda já aconteceu.
 */
export async function resolverProdutoPorNome(nome: string | null): Promise<ProdutoResolvido | null> {
  const termo = nome?.trim();
  if (!termo) return null;

  const exato = await buscarProdutos(termo);
  if (exato.length === 1) return exato[0];
  if (exato.length > 1) return null;

  const parcial = await buscarProdutos(`%${escaparLike(termo)}%`);
  return parcial.length === 1 ? parcial[0] : null;
}

async function buscarProdutos(padrao: string): Promise<ProdutoResolvido[]> {
  const { data, error } = await supabase()
    .from("products")
    .select("id, price")
    .eq("active", true)
    .ilike("name", padrao)
    .limit(2);

  if (error) throw new Error(`Erro ao buscar o produto: ${error.message}`);
  return (data ?? []).map((p) => ({ id: p.id as string, price: Number(p.price) }));
}

/** `%` e `_` são curingas do LIKE — nome de produto pode conter os dois. */
function escaparLike(valor: string): string {
  return valor.replace(/[\\%_]/g, (c) => `\\${c}`);
}

async function encontrarPedidoRepetido(input: OrderInput): Promise<Order | null> {
  if (input.shopeeOrderId) return buscarPorShopeeOrderId(input.shopeeOrderId);

  // Sem `shopee_order_id` não existe chave para deduplicar de verdade. O
  // critério possível é temporal: um pedido do mesmo sender criado agora há
  // pouco e também sem ID é, na prática, a mesma venda chegando duas vezes
  // (retentativa do n8n ou tool chamada em dobro). Fora da janela assumimos
  // que é uma compra nova de verdade.
  const desde = new Date(Date.now() - JANELA_DEDUP_MS).toISOString();
  const { data, error } = await supabase()
    .from("orders")
    .select(COLUMNS)
    .eq("sender", input.sender)
    .is("shopee_order_id", null)
    .gte("created_at", desde)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(`Erro ao verificar pedido duplicado: ${error.message}`);
  return data ? normalize(data) : null;
}

async function buscarPorShopeeOrderId(shopeeOrderId: string): Promise<Order | null> {
  const { data, error } = await supabase()
    .from("orders")
    .select(COLUMNS)
    .eq("shopee_order_id", shopeeOrderId)
    .maybeSingle();

  if (error) throw new Error(`Erro ao verificar pedido duplicado: ${error.message}`);
  return data ? normalize(data) : null;
}

/**
 * Atualiza o pedido que já existe com o que veio de novo. Campos vazios na
 * repetição não apagam o que já estava lá: uma reexecução parcial do n8n pode
 * vir sem o nome do cliente, e perder o dado seria pior que ignorá-lo.
 */
async function mesclarPedido(existente: Order, input: OrderInput): Promise<Order> {
  const patch: Record<string, unknown> = {};
  if (input.customerName) patch.customer_name = input.customerName;
  if (input.productName) patch.product_name = input.productName;
  if (input.quantity !== null) patch.quantity = input.quantity;
  if (input.productId) patch.product_id = input.productId;
  if (input.unitPrice !== null) patch.unit_price = input.unitPrice;
  if (input.shopeeOrderId) patch.shopee_order_id = input.shopeeOrderId;
  if (input.receiptImageUrl) patch.receipt_image_url = input.receiptImageUrl;

  if (Object.keys(patch).length === 0) return existente;

  const { data, error } = await supabase()
    .from("orders")
    .update(patch)
    .eq("id", existente.id)
    .select(COLUMNS)
    .single();

  if (error) throw new Error(`Erro ao atualizar o pedido existente: ${error.message}`);
  return normalize(data);
}

/**
 * Baixa no estoque via RPC atômica (`stock = stock - qty` dentro do Postgres).
 * Read-modify-write no JS deixaria duas vendas simultâneas do último item
 * descontarem o mesmo saldo.
 */
async function baixarEstoque(pedido: Order): Promise<BaixaEstoque | null> {
  if (!pedido.product_id || !pedido.quantity || pedido.quantity <= 0) return null;

  const { data, error } = await supabase().rpc("decrementar_estoque", {
    p_product_id: pedido.product_id,
    p_quantidade: pedido.quantity,
  });

  // A venda já aconteceu no WhatsApp: falha na baixa não pode derrubar o
  // pedido, só vira log para a conferência humana.
  if (error) {
    console.error("[orders] falha ao baixar estoque", error.message);
    return null;
  }

  const linha = (data as { estoque_anterior: number; estoque_atual: number; faltante: number }[])[0];
  if (!linha) return null;

  return {
    estoqueAnterior: linha.estoque_anterior,
    estoqueAtual: linha.estoque_atual,
    faltante: linha.faltante,
  };
}

async function registrarFalta(pedido: Order, faltante: number): Promise<Order> {
  const { data, error } = await supabase()
    .from("orders")
    .update({ stock_shortfall: faltante })
    .eq("id", pedido.id)
    .select(COLUMNS)
    .single();

  if (error) {
    console.error("[orders] falha ao registrar estoque insuficiente", error.message);
    return { ...pedido, stock_shortfall: faltante };
  }
  return normalize(data);
}

function paraLinha(input: OrderInput): Record<string, unknown> {
  return {
    sender: input.sender,
    customer_name: input.customerName,
    product_name: input.productName,
    quantity: input.quantity,
    product_id: input.productId,
    unit_price: input.unitPrice,
    shopee_order_id: input.shopeeOrderId,
    receipt_image_url: input.receiptImageUrl,
  };
}

// `unit_price` é numeric: o Postgres devolve string para não perder precisão.
function normalize(row: Record<string, unknown>): Order {
  return {
    ...(row as Order),
    unit_price: row.unit_price === null || row.unit_price === undefined ? null : Number(row.unit_price),
    stock_shortfall: Number(row.stock_shortfall ?? 0),
  };
}
