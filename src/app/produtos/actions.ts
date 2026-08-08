"use server";

import { semSessao } from "@/lib/auth/guard";

import {
  createProduct,
  deleteProduct,
  updateProduct,
  type ProductInput,
} from "@/lib/data/products";
import type { Product } from "@/lib/types";

export type ProductFormValues = {
  name: string;
  description: string;
  price: string;
  stock: string;
  active: boolean;
};

export type SaveResult =
  | { ok: true; product: Product }
  | { ok: false; error: string; field?: keyof ProductFormValues };

export type DeleteResult = { ok: true } | { ok: false; error: string };

function parse(
  values: ProductFormValues,
): { ok: true; input: ProductInput } | { ok: false; error: string; field: keyof ProductFormValues } {
  const name = values.name.trim();
  if (!name) return { ok: false, error: "O nome é obrigatório.", field: "name" };

  const price = Number(values.price.replace(",", "."));
  if (!Number.isFinite(price) || price <= 0) {
    return { ok: false, error: "O preço precisa ser um número maior que zero.", field: "price" };
  }

  const stock = Number(values.stock);
  if (!Number.isInteger(stock) || stock < 0) {
    return { ok: false, error: "O estoque precisa ser um inteiro maior ou igual a zero.", field: "stock" };
  }

  return {
    ok: true,
    input: {
      name,
      description: values.description.trim() || null,
      price: Math.round(price * 100) / 100,
      stock,
      active: values.active,
    },
  };
}

function fail(err: unknown): { ok: false; error: string } {
  const error = err instanceof Error ? err.message : String(err);
  console.error("[produtos]", error);
  return { ok: false, error };
}

export async function saveProductAction(
  id: string | null,
  values: ProductFormValues,
): Promise<SaveResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  const parsed = parse(values);
  if (!parsed.ok) return parsed;

  try {
    const product = id
      ? await updateProduct(id, parsed.input)
      : await createProduct(parsed.input);
    return { ok: true, product };
  } catch (err) {
    return fail(err);
  }
}

export async function deleteProductAction(id: string): Promise<DeleteResult> {
  const bloqueio = await semSessao();
  if (bloqueio) return { ok: false, error: bloqueio };

  try {
    await deleteProduct(id);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}
