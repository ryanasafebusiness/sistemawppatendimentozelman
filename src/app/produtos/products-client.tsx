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
  const ativos = products.filter((p) => p.active).length;
  const inativos = products.length - ativos;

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
    <div className="flex h-full flex-col gap-6">
      <section className="rounded-[2rem] border border-white/60 bg-white/80 p-5 shadow-[0_20px_50px_-24px_rgba(15,23,42,0.18)] ring-1 ring-slate-900/5 backdrop-blur dark:border-slate-800/70 dark:bg-slate-950/80 dark:ring-slate-100/10 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900/60">
              Catálogo ativo
            </div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                Produtos
              </h1>
              <ReindexIndicator active={reindexing} status={reindexStatus} />
            </div>
            <p className="max-w-2xl text-sm text-slate-500 dark:text-slate-400">
              Lista visual para operar estoque, preço e disponibilidade sem perder leitura rápida.
            </p>
          </div>

          <Button variant="primary" onClick={() => setEditing(null)} className="flex items-center gap-2 rounded-2xl">
            <Plus className="size-4" />
            Novo produto
          </Button>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-slate-50 px-4 py-3 ring-1 ring-inset ring-slate-200/70 dark:bg-slate-900/70 dark:ring-slate-800">
            <div className="text-xs font-medium uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
              Total
            </div>
            <div className="mt-1 text-xl font-semibold text-slate-900 dark:text-slate-100">
              {products.length}
            </div>
          </div>
          <div className="rounded-2xl bg-emerald-50 px-4 py-3 ring-1 ring-inset ring-emerald-200/70 dark:bg-emerald-950/30 dark:ring-emerald-900/60">
            <div className="text-xs font-medium uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">
              Ativos
            </div>
            <div className="mt-1 text-xl font-semibold text-emerald-900 dark:text-emerald-100">
              {ativos}
            </div>
          </div>
          <div className="rounded-2xl bg-amber-50 px-4 py-3 ring-1 ring-inset ring-amber-200/70 dark:bg-amber-950/30 dark:ring-amber-900/60">
            <div className="text-xs font-medium uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">
              Inativos
            </div>
            <div className="mt-1 text-xl font-semibold text-amber-900 dark:text-amber-100">
              {inativos}
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 shadow-sm dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 pb-6 md:grid-cols-2 lg:grid-cols-3">
        {products.length === 0 && !error && (
          <div className="col-span-full flex flex-col items-center justify-center rounded-[2rem] border border-dashed border-slate-200 bg-white/70 py-16 shadow-sm dark:border-slate-800 dark:bg-slate-950/60">
            <div className="mb-4 rounded-full bg-emerald-50 p-4 dark:bg-emerald-950/30">
              <Package className="size-8 text-slate-300" />
            </div>
            <p className="font-medium text-slate-500 dark:text-slate-400">
              Nenhum produto cadastrado.
            </p>
          </div>
        )}
        
        {products.map((p) => (
          <div 
            key={p.id} 
            className={`flex flex-col justify-between rounded-[1.75rem] border p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg ${
              p.active
                ? "border-white/70 bg-white/90 ring-1 ring-slate-900/5 dark:border-slate-800/70 dark:bg-slate-950/90 dark:ring-slate-100/10"
                : "border-slate-200/80 bg-slate-50/90 ring-1 ring-slate-200/60 dark:border-slate-800 dark:bg-slate-900/70 dark:ring-slate-800"
            }`}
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

            <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800/60">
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
                <Button className="flex-1 rounded-2xl" onClick={() => setEditing(p)}>
                  <Edit2 className="mr-2 size-4" /> Editar
                </Button>
                <Button variant="danger" className="rounded-2xl px-3" onClick={() => setDeleting(p)} aria-label="Excluir">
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
