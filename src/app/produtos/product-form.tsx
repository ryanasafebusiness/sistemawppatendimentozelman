"use client";

import { useState, useTransition } from "react";

import { Button, Field, Modal, Toggle, inputClass } from "@/components/ui";
import type { Product } from "@/lib/types";

import { saveProductAction, type ProductFormValues } from "./actions";

type Props = {
  product: Product | null;
  onCancel: () => void;
  onSaved: (product: Product, created: boolean) => void;
};

export function ProductForm({ product, onCancel, onSaved }: Props) {
  const [values, setValues] = useState<ProductFormValues>({
    name: product?.name ?? "",
    description: product?.description ?? "",
    price: product ? String(product.price) : "",
    stock: product ? String(product.stock) : "0",
    active: product?.active ?? true,
  });
  const [error, setError] = useState<string | null>(null);
  const [field, setField] = useState<keyof ProductFormValues | null>(null);
  const [pending, startTransition] = useTransition();

  function set<K extends keyof ProductFormValues>(key: K, value: ProductFormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setField(null);
    startTransition(async () => {
      const result = await saveProductAction(product?.id ?? null, values);
      if (result.ok) {
        onSaved(result.product, !product);
      } else {
        setError(result.error);
        setField(result.field ?? null);
      }
    });
  }

  const border = (key: keyof ProductFormValues) =>
    field === key ? " border-red-400" : "";

  return (
    <Modal title={product ? "Editar produto" : "Novo produto"} onClose={onCancel}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Nome">
          <input
            autoFocus
            value={values.name}
            onChange={(e) => set("name", e.target.value)}
            disabled={pending}
            className={inputClass + border("name")}
          />
        </Field>

        <Field label="Descrição" hint="Opcional. Ajuda a Zelman System a explicar o produto.">
          <textarea
            rows={3}
            value={values.description}
            onChange={(e) => set("description", e.target.value)}
            disabled={pending}
            className={inputClass}
          />
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Preço (R$)">
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={values.price}
              onChange={(e) => set("price", e.target.value)}
              disabled={pending}
              className={inputClass + border("price")}
            />
          </Field>
          <Field label="Estoque">
            <input
              type="number"
              step="1"
              min="0"
              value={values.stock}
              onChange={(e) => set("stock", e.target.value)}
              disabled={pending}
              className={inputClass + border("stock")}
            />
          </Field>
        </div>

        <Toggle
          checked={values.active}
          onChange={(v) => set("active", v)}
          disabled={pending}
          label="Ativo (a Zelman System pode oferecer este produto)"
        />

        {error && (
          <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button onClick={onCancel} disabled={pending}>
            Cancelar
          </Button>
          <button
            type="submit"
            disabled={pending}
            className="rounded-md border border-neutral-900 bg-neutral-900 px-3 py-1.5 text-sm text-white transition-colors hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {pending ? "Salvando..." : "Salvar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
