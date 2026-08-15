"use client";

import { useState, useTransition } from "react";
import { Plus, Edit2, Trash2, Package, Tag, Archive } from "lucide-react";

import { useToast } from "@/components/toast";
import { Button, ConfirmDialog } from "@/components/ui";
import { ReindexIndicator, useReindex } from "@/components/use-reindex";
import { formatBRL } from "@/lib/format";
import type { Product } from "@/lib/types";

import { deleteProductAction } from "./actions";
import { ProductForm } from "./product-form";

type Props = { initialProducts: Product[]; initialError: string | null };

const byName = (a: Product, b: Product) => a.name.localeCompare(b.name, "pt-BR");

export function ProductsClient({ initialProducts, initialError }: Props) {
  const [products, setProducts] = useState(initialProducts);
  const [error] = useState<string | null>(initialError);
  const [editing, setEditing] = useState<Product | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<Product | null>(null);
  const [pending, startTransition] = useTransition();
  const { reindexing, runReindex, status: reindexStatus } = useReindex("produtos");
  const toast = useToast();

  function onSaved(product: Product, created: boolean) {
    setProducts((prev) =>
      created
        ? [...prev, product].sort(byName)
        : prev.map((p) => (p.id === product.id ? product : p)).sort(byName),
    );
    setEditing(undefined);
    toast.success(created ? "Produto criado." : "Produto atualizado.");
    runReindex();
  }

  function confirmDelete() {
    const target = deleting;
    if (!target) return;
    startTransition(async () => {
      const result = await deleteProductAction(target.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setProducts((prev) => prev.filter((p) => p.id !== target.id));
      setDeleting(null);
      toast.success("Produto excluído.");
      runReindex();
    });
  }

  return (
    <div className="flex flex-col h-full">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Produtos</h1>
          <ReindexIndicator active={reindexing} status={reindexStatus} />
        </div>
        
        <Button variant="primary" onClick={() => setEditing(null)} className="flex items-center gap-2 rounded-xl">
          <Plus className="size-4" />
          Novo produto
        </Button>
      </div>

      {error && (
        <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 shadow-sm">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 pb-6">
        {products.length === 0 && !error && (
          <div className="col-span-full flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-200 dark:border-slate-800 py-16">
            <div className="rounded-full bg-slate-50 dark:bg-slate-900 p-4 mb-4">
              <Package className="size-8 text-slate-300" />
            </div>
            <p className="text-slate-500 dark:text-slate-400 dark:text-slate-500 font-medium">Nenhum produto cadastrado.</p>
          </div>
        )}
        
        {products.map((p) => (
          <div 
            key={p.id} 
            className={`flex flex-col justify-between rounded-[1.5rem] bg-white dark:bg-slate-950 p-5 shadow-sm ring-1 transition-all hover:shadow-md ${p.active ? 'ring-slate-900/5 dark:ring-slate-100/10' : 'ring-slate-200 dark:ring-slate-800 bg-slate-50 dark:bg-slate-900/50'}`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="font-semibold text-slate-900 dark:text-slate-100 text-lg line-clamp-1">{p.name}</div>
                <span
                  className={`shrink-0 inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                    p.active
                      ? "bg-emerald-50 text-emerald-700 ring-emerald-200/60"
                      : "bg-neutral-100 text-neutral-600 ring-neutral-200"
                  }`}
                >
                  {p.active ? "Ativo" : "Inativo"}
                </span>
              </div>
              
              {p.description && (
                <div className="mt-2 line-clamp-2 text-sm text-slate-500 dark:text-slate-400 dark:text-slate-500">
                  {p.description}
                </div>
              )}
            </div>

            <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800/60">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium tabular-nums">
                  <Tag className="size-4 text-slate-400 dark:text-slate-500" />
                  {formatBRL(p.price)}
                </div>
                <div className="flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400 dark:text-slate-500 tabular-nums">
                  <Archive className="size-4 text-slate-400 dark:text-slate-500" />
                  {p.stock} unid.
                </div>
              </div>
              
              <div className="flex gap-2">
                <Button className="flex-1 rounded-xl" onClick={() => setEditing(p)}>
                  <Edit2 className="mr-2 size-4" /> Editar
                </Button>
                <Button variant="danger" className="rounded-xl px-3" onClick={() => setDeleting(p)} aria-label="Excluir">
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {editing !== undefined && (
        <ProductForm
          product={editing}
          onCancel={() => setEditing(undefined)}
          onSaved={onSaved}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title="Excluir produto"
          confirmLabel="Excluir definitivamente"
          busy={pending}
          message={
            <>
              Excluir <strong>{deleting.name}</strong> permanentemente? Essa ação não pode
              ser desfeita. Para tirar o produto de circulação sem perder o cadastro, use
              Editar e desmarque &ldquo;Ativo&rdquo;.
            </>
          }
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
