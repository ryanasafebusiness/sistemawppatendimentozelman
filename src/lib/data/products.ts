import "server-only";

import { supabase } from "@/lib/supabase";
import type { Product } from "@/lib/types";

const COLUMNS = "id, name, description, price, stock, active, created_at, updated_at";

export type ProductInput = {
  name: string;
  description: string | null;
  price: number;
  stock: number;
  active: boolean;
};

export async function listProducts(): Promise<Product[]> {
  const { data, error } = await supabase()
    .from("products")
    .select(COLUMNS)
    .order("name", { ascending: true });

  if (error) throw new Error(`Erro ao listar produtos: ${error.message}`);
  return (data ?? []).map(normalize);
}

export async function createProduct(input: ProductInput): Promise<Product> {
  const { data, error } = await supabase()
    .from("products")
    .insert(input)
    .select(COLUMNS)
    .single();

  if (error) throw new Error(`Erro ao criar o produto: ${error.message}`);
  return normalize(data);
}

export async function updateProduct(id: string, input: ProductInput): Promise<Product> {
  const { data, error } = await supabase()
    .from("products")
    .update({ ...input, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select(COLUMNS)
    .single();

  if (error) throw new Error(`Erro ao editar o produto: ${error.message}`);
  return normalize(data);
}

export async function deleteProduct(id: string): Promise<void> {
  const { error } = await supabase().from("products").delete().eq("id", id);
  if (error) throw new Error(`Erro ao excluir o produto: ${error.message}`);
}

// `price` é numeric(10,2): o Postgres devolve string para não perder precisão.
function normalize(row: Record<string, unknown>): Product {
  return { ...(row as Product), price: Number(row.price) };
}
