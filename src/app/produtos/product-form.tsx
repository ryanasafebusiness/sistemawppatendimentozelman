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
    field === key ? " border-rose-400" : "";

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

        {/* Empilha abaixo de `sm`: em 280px de corpo de modal cada coluna teria
            124px, e com o px-3.5 sobrariam 96px para o número. */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button onClick={onCancel} disabled={pending}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={pending}
            className="rounded-2xl"
          >
            {pending ? "Salvando..." : "Salvar"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
