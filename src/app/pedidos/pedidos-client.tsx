"use client";

import { useEffect, useState, useTransition } from "react";
import { AlertTriangle, Edit2, Package, Receipt, Trash2, X } from "lucide-react";

import { useToast } from "@/components/toast";
import { Button, ConfirmDialog, Field, inputClass, Modal } from "@/components/ui";
import { formatBRL, formatDateTime } from "@/lib/format";
import type { Order } from "@/lib/types";

/** Sem preço unitário não dá pra calcular valor — pedido ainda não conferido. */
function valorDoPedido(pedido: Order): number | null {
  if (pedido.unit_price === null) return null;
  return pedido.unit_price * (pedido.quantity ?? 1);
}

import { atualizarPedidoAction, excluirPedidoAction } from "./actions";

export function PedidosClient({
  pedidosIniciais,
  erroInicial,
}: {
  pedidosIniciais: Order[];
  erroInicial: string | null;
}) {
  const [pedidos, setPedidos] = useState(pedidosIniciais);
  const [ampliada, setAmpliada] = useState<string | null>(null);
  const [editando, setEditando] = useState<Order | null>(null);
  const [excluindo, setExcluindo] = useState<Order | null>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const total = pedidos.reduce((soma, p) => soma + (valorDoPedido(p) ?? 0), 0);
  const semValor = pedidos.filter((p) => valorDoPedido(p) === null).length;

  // A lupa do comprovante cobre a tela inteira; sem Esc quem usa teclado fica
  // preso, já que o único jeito de sair era clicar (WCAG 2.1.2).
  useEffect(() => {
    if (!ampliada) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setAmpliada(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [ampliada]);

  function onSalvo(pedido: Order) {
    setPedidos((prev) => prev.map((p) => (p.id === pedido.id ? pedido : p)));
    setEditando(null);
    toast.success("Pedido atualizado.");
  }

  function confirmarExclusao() {
    const alvo = excluindo;
    if (!alvo) return;
    startTransition(async () => {
      const r = await excluirPedidoAction(alvo.id);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setPedidos((prev) => prev.filter((p) => p.id !== alvo.id));
      setExcluindo(null);
      toast.success("Pedido excluído.");
    });
  }

  return (
    <div className="@container space-y-6">
      {erroInicial && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 shadow-sm dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
          {erroInicial}
        </div>
      )}

      <section className="rounded-[2rem] border border-white/60 bg-white/80 p-5 shadow-[0_20px_50px_-24px_rgba(15,23,42,0.18)] ring-1 ring-slate-900/5 backdrop-blur dark:border-slate-800/70 dark:bg-slate-950/80 dark:ring-slate-100/10 sm:p-6">
        {/* `@3xl` (768px) e não `lg:`: os dois tiles de estatística não descem
            de ~376px juntos, e o texto ao lado precisa de ~300px. Em 1024px de
            viewport sobram 624px aqui — não dá, então empilha. */}
        <div className="flex flex-col gap-4 @3xl:flex-row @3xl:items-end @3xl:justify-between">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-amber-700 ring-1 ring-inset ring-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:ring-amber-900/60">
              Conferência operacional
            </div>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                Pedidos
              </h1>
              <p className="mt-1 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
                Visual limpo para revisar comprovantes, checar valores e agir rápido sobre cada pedido.
              </p>
            </div>
          </div>

          {pedidos.length > 0 && (
            // 12.5rem (200px) por tile: "R$ 1.234.567,89" em text-xl tabular
            // mede ~165px e o px-4 come 32px. `min-w-fit` saiu porque brigava
            // com o grid — ele impedia a queda para uma coluna e era o que
            // fazia os tiles vazarem em 384px de conteúdo.
            <div className="grid grid-cols-[repeat(auto-fit,minmax(12.5rem,1fr))] gap-3">
              <div className="rounded-2xl bg-slate-50 px-4 py-3 ring-1 ring-inset ring-slate-200/70 dark:bg-slate-900/70 dark:ring-slate-800">
                <div className="text-xs font-medium uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                  Pedidos
                </div>
                <div className="mt-1 text-xl font-semibold text-slate-900 dark:text-slate-100">
                  {pedidos.length}
                </div>
              </div>
              <div className="rounded-2xl bg-emerald-50 px-4 py-3 ring-1 ring-inset ring-emerald-200/70 dark:bg-emerald-950/30 dark:ring-emerald-900/60">
                <div className="text-xs font-medium uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">
                  Total
                </div>
                <div className="mt-1 text-xl font-semibold text-emerald-900 dark:text-emerald-100">
                  {formatBRL(total)}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {pedidos.length === 0 && !erroInicial && (
        <div className="flex flex-col items-center justify-center rounded-[2rem] border border-dashed border-slate-200 bg-white/70 py-16 text-center shadow-sm dark:border-slate-800 dark:bg-slate-950/60">
          <div className="mb-4 rounded-2xl bg-amber-50 p-4 dark:bg-amber-950/30">
            <Package className="size-8 text-slate-400 dark:text-slate-500" />
          </div>
          <p className="font-medium text-slate-500 dark:text-slate-400 text-balance">
            Nenhum pedido registrado ainda.
          </p>
        </div>
      )}

      {pedidos.length > 0 && (
        <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-[1.75rem] border border-white/70 bg-white/90 px-5 py-4 shadow-sm ring-1 ring-slate-900/5 dark:border-slate-800/70 dark:bg-slate-950/90 dark:ring-slate-100/10">
          <div className="text-sm text-slate-500 dark:text-slate-400">
            {pedidos.length} {pedidos.length === 1 ? "pedido" : "pedidos"}
            {semValor > 0 && (
              <span className="text-slate-400 dark:text-slate-500">
                {" "}
                · {semValor} sem valor (produto não vinculado ao catálogo)
              </span>
            )}
          </div>
          <div className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            Total: {formatBRL(total)}
          </div>
        </div>
      )}

      {pedidos.map((p) => (
        <div
          key={p.id}
          className="group flex flex-wrap items-start gap-4 rounded-[1.75rem] border border-white/70 bg-white/90 p-5 shadow-sm ring-1 ring-slate-900/5 transition-all hover:-translate-y-0.5 hover:bg-slate-50 hover:shadow-lg dark:border-slate-800/70 dark:bg-slate-950/90 dark:ring-slate-100/10 dark:hover:bg-slate-900/50"
        >
          {p.receipt_image_url ? (
            <button
              type="button"
              onClick={() => setAmpliada(p.receipt_image_url!)}
              aria-label={`Ampliar comprovante de ${p.customer_name || p.sender}`}
              className="relative size-20 shrink-0 overflow-hidden rounded-[1.25rem] ring-1 ring-inset ring-black/10 transition-transform group-hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 dark:ring-white/10"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={p.receipt_image_url}
                alt="Comprovante"
                className="size-full object-cover"
              />
              <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                <Receipt className="size-6 text-white" />
              </div>
            </button>
          ) : (
            <div className="flex size-20 shrink-0 items-center justify-center rounded-[1.25rem] bg-amber-50 text-amber-500 ring-1 ring-inset ring-amber-200/60 dark:bg-amber-950/30 dark:text-amber-300 dark:ring-amber-900/50">
              <Receipt className="size-6" />
            </div>
          )}

          {/* `min-w-[14rem]` faz a coluna de ações quebrar de linha em vez de
              espremer o texto: o card em 360px de tela tem 288px internos e o
              miolo só teria 104px (288 − 96 da miniatura − 88 dos botões).
              Com 224px de mínimo, 96 + 224 = 320 > 288 e os botões descem. A
              partir de ~408px internos tudo volta para uma linha só. */}
          <div className="min-w-[14rem] flex-1">
            <div className="break-words font-semibold text-slate-900 dark:text-slate-100">
              {p.customer_name || "Sem nome"}
            </div>
            <div className="mt-0.5 break-words text-sm text-slate-500 dark:text-slate-400">
              {p.sender}
            </div>

            <div className="mt-1.5 break-words text-sm text-slate-700 dark:text-slate-300">
              {p.product_name ? (
                <>
                  {p.product_name}
                  {p.quantity ? ` — ${p.quantity}x` : ""}
                </>
              ) : (
                <span className="text-slate-400 dark:text-slate-500">Produto não informado</span>
              )}
            </div>

            <div className="mt-1 text-sm tabular-nums">
              {valorDoPedido(p) !== null ? (
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {formatBRL(valorDoPedido(p)!)}
                  {p.quantity && p.quantity > 1 && (
                    <span className="ml-1.5 font-normal text-xs text-slate-400 dark:text-slate-500">
                      ({formatBRL(p.unit_price!)} cada)
                    </span>
                  )}
                </span>
              ) : (
                <span className="text-slate-400 dark:text-slate-500">Valor a conferir</span>
              )}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm tabular-nums">
              {/* `max-w-full` + `break-all`: o ID da Shopee é uma sequência sem
                  espaços e o selo arredondado vazaria o card em vez de quebrar. */}
              <span className="max-w-full break-all rounded-full bg-slate-100 px-2.5 py-1 font-mono text-xs text-slate-700 ring-1 ring-inset ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700">
                {p.shopee_order_id ? `ID Shopee: ${p.shopee_order_id}` : "Sem ID da Shopee"}
              </span>
              {p.stock_shortfall > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 text-xs font-medium text-amber-800 dark:text-amber-300 ring-1 ring-inset ring-amber-200 dark:ring-amber-900">
                  <AlertTriangle className="size-3.5" />
                  Estoque insuficiente: faltaram {p.stock_shortfall}
                </span>
              )}
              <span className="text-xs text-slate-400">{formatDateTime(p.created_at)}</span>
            </div>
          </div>

          <div className="flex shrink-0 gap-2">
            <Button
              className="flex items-center justify-center rounded-2xl px-3"
              onClick={() => setEditando(p)}
              aria-label={`Editar pedido de ${p.customer_name || p.sender}`}
            >
              <Edit2 className="size-4" />
            </Button>
            <Button
              variant="danger"
              className="flex items-center justify-center rounded-2xl px-3"
              onClick={() => setExcluindo(p)}
              aria-label={`Excluir pedido de ${p.customer_name || p.sender}`}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        </div>
      ))}

      {editando && (
        <PedidoForm pedido={editando} onCancel={() => setEditando(null)} onSaved={onSalvo} />
      )}

      {excluindo && (
        <ConfirmDialog
          title="Excluir pedido"
          confirmLabel="Excluir definitivamente"
          busy={pending}
          message={
            <>
              Excluir o pedido de <strong>{excluindo.customer_name || excluindo.sender}</strong>{" "}
              permanentemente? Essa ação não pode ser desfeita.
            </>
          }
          onConfirm={confirmarExclusao}
          onCancel={() => setExcluindo(null)}
        />
      )}

      {ampliada && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-6 backdrop-blur-md"
          onClick={() => setAmpliada(null)}
        >
          <button
            type="button"
            autoFocus
            aria-label="Fechar comprovante"
            className="absolute right-6 top-6 flex size-11 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            onClick={() => setAmpliada(null)}
          >
            <X className="size-6" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={ampliada}
            alt="Comprovante ampliado"
            className="max-h-full max-w-full rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}

function PedidoForm({
  pedido,
  onCancel,
  onSaved,
}: {
  pedido: Order;
  onCancel: () => void;
  onSaved: (pedido: Order) => void;
}) {
  const [customerName, setCustomerName] = useState(pedido.customer_name ?? "");
  const [productName, setProductName] = useState(pedido.product_name ?? "");
  const [quantity, setQuantity] = useState(pedido.quantity ? String(pedido.quantity) : "");
  const [unitPrice, setUnitPrice] = useState(
    pedido.unit_price !== null ? String(pedido.unit_price) : "",
  );
  const [shopeeOrderId, setShopeeOrderId] = useState(pedido.shopee_order_id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const r = await atualizarPedidoAction(pedido.id, {
        customerName,
        productName,
        quantity,
        unitPrice,
        shopeeOrderId,
      });
      if (r.ok) {
        onSaved(r.pedido);
      } else {
        setError(r.error);
      }
    });
  }

  return (
    <Modal title="Editar pedido" onClose={onCancel}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Nome do cliente">
          <input
            autoFocus
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            disabled={pending}
            className={inputClass}
          />
        </Field>

        {/* Empilha abaixo de `sm`: o corpo do modal em 360px de tela tem 280px,
            e a coluna de quantidade ficaria com 83px — sem espaço para o campo
            numérico com os controles do navegador. */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Field label="Produto">
              <input
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                disabled={pending}
                className={inputClass}
              />
            </Field>
          </div>
          <Field label="Quantidade">
            <input
              type="number"
              step="1"
              min="1"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              disabled={pending}
              className={inputClass}
            />
          </Field>
        </div>

        <Field label="Valor unitário (R$)">
          <input
            value={unitPrice}
            onChange={(e) => setUnitPrice(e.target.value)}
            disabled={pending}
            inputMode="decimal"
            placeholder="Em branco: usa o preço do catálogo"
            className={`${inputClass} tabular-nums`}
          />
        </Field>

        <Field label="ID do pedido na Shopee">
          <input
            value={shopeeOrderId}
            onChange={(e) => setShopeeOrderId(e.target.value)}
            disabled={pending}
            className={`${inputClass} font-mono`}
          />
        </Field>

        {error && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button onClick={onCancel} disabled={pending}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={pending}>
            {pending ? "Salvando..." : "Salvar"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
