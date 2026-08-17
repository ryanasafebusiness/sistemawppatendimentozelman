"use client";

import { useEffect, useRef } from "react";

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger";
};

const VARIANTS = {
  primary:
    "border-transparent bg-emerald-600 text-white shadow-sm hover:bg-emerald-500 dark:bg-emerald-400 dark:text-slate-950 dark:hover:bg-emerald-300",
  secondary:
    "border-slate-200 bg-white/90 text-slate-700 shadow-sm hover:bg-white dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:bg-slate-900",
  danger:
    "border-rose-200 bg-white/90 text-rose-700 shadow-sm hover:bg-rose-50 dark:border-rose-900/50 dark:bg-slate-900/80 dark:text-rose-300 dark:hover:bg-rose-950/30",
} as const;

export function Button({ variant = "secondary", className = "", ...props }: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      // `min-h-11` (44px) só abaixo de `sm`: com o dedo o alvo precisa de 44px
      // (o padrão daqui dava 38px), mas no desktop o ponteiro não precisa e
      // crescer a altura estouraria as linhas densas do atendimento — por isso
      // `sm:min-h-0` devolve a altura natural.
      // `inline-flex items-center justify-center`: um <button> é inline-block,
      // então `<Icon/> Texto` alinhava por BASELINE — o ícone ficava baixo em
      // todo botão com ícone do painel. Sem `gap` de propósito: os consumidores
      // já passam `mr-2` no ícone, e somar os dois dobraria o espaço.
      //
      // PENDENTE: a base também fixa `px-4`, e sem `tailwind-merge` quem passa
      // `px-3.5` perde em silêncio (o Tailwind ordena `px-3.5` antes de `px-4`,
      // então a base vence independente da ordem no className). Conserto de
      // verdade pede `tailwind-merge` ou uma prop `size`.
      className={`inline-flex min-h-11 items-center justify-center rounded-2xl border px-4 py-2 text-sm font-medium transition-colors duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white sm:min-h-0 dark:focus-visible:ring-emerald-300 dark:focus-visible:ring-offset-slate-950 ${VARIANTS[variant]} ${className}`}
    />
  );
}

export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const painelRef = useRef<HTMLDivElement>(null);

  // Montagem/desmontagem: leva o foco para dentro e devolve para quem abriu.
  // Deps vazias de propósito — os pais passam `onClose` como arrow inline, e
  // com `[onClose]` este efeito rodaria a cada render, roubando o foco do
  // campo enquanto o usuário digita.
  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    const alvo =
      focaveis(painelRef.current).find((el) => el.tagName !== "BUTTON") ??
      focaveis(painelRef.current)[0];
    alvo?.focus();
    return () => anterior?.focus?.();
  }, []);

  // Esc fecha e Tab circula dentro do diálogo: sem o laço o teclado escapa
  // para o conteúdo atrás do overlay, que continua na árvore (WCAG 2.1.2).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      if (e.key !== "Tab") return;

      const lista = focaveis(painelRef.current);
      if (lista.length === 0) return;

      const primeiro = lista[0];
      const ultimo = lista[lista.length - 1];
      const ativo = document.activeElement;
      const dentro = painelRef.current?.contains(ativo ?? null) ?? false;

      if (e.shiftKey && (ativo === primeiro || !dentro)) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && (ativo === ultimo || !dentro)) {
        e.preventDefault();
        primeiro.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-slate-900/20 p-4 backdrop-blur-[2px] transition-opacity sm:py-10 dark:bg-slate-900/80">
      <div
        ref={painelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        // Altura limitada + corpo rolável: o cabeçalho e o botão Fechar ficam
        // sempre visíveis mesmo com formulários altos (a regra tem `rows=12`).
        // A conta bate com o padding do overlay: p-4 = 2rem, sm:py-10 = 5rem.
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-[1.75rem] bg-white/95 shadow-[0_30px_90px_rgba(15,23,42,0.24)] ring-1 ring-slate-900/5 backdrop-blur sm:max-h-[calc(100dvh-5rem)] dark:bg-slate-950/95 dark:ring-slate-800/80"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-6 py-4 dark:border-slate-800 dark:bg-slate-900/60">
          <h2 className="min-w-0 truncate font-semibold text-slate-800 dark:text-slate-200">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex size-9 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-200/50 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 dark:hover:bg-slate-800 dark:hover:text-slate-300"
          >
            <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
}

const SELETOR_FOCAVEL =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Focáveis visíveis do diálogo. `offsetParent` descarta o que está oculto. */
function focaveis(raiz: HTMLElement | null): HTMLElement[] {
  if (!raiz) return [];
  return Array.from(raiz.querySelectorAll<HTMLElement>(SELETOR_FOCAVEL)).filter(
    (el) => el.offsetParent !== null,
  );
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel = "Confirmar",
  busy,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal title={title} onClose={onCancel}>
      <div className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{message}</div>
      {/* Empilhado por padrão: "Cancelar" + "Excluir definitivamente" pedem
          ~300px lado a lado e o corpo do modal em 360px de tela tem 280px
          (360 − 32 do overlay − 48 do p-6). A ordem visual segue o DOM, então
          a ordem de foco continua batendo com a leitura. */}
      <div className="mt-8 flex flex-col gap-2 sm:flex-row sm:justify-end sm:gap-3">
        <Button onClick={onCancel} disabled={busy} className="w-full sm:w-auto">
          Cancelar
        </Button>
        <Button
          variant="danger"
          onClick={onConfirm}
          disabled={busy}
          className="w-full sm:w-auto"
        >
          {busy ? "Excluindo..." : confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
        {label}
      </span>
      {children}
      {hint && <span className="mt-1.5 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

/**
 * `text-base sm:text-sm`: o Safari do iPhone dá zoom automático ao focar um
 * campo com fonte menor que 16px, e o usuário fica com o painel deslocado sem
 * jeito de voltar. 16px no celular resolve; no desktop volta para 14px, que é
 * a densidade que o resto do painel usa.
 */
export const inputClass =
  "w-full min-h-11 rounded-2xl border border-slate-200/80 bg-white/90 px-3.5 py-2.5 text-base text-slate-900 shadow-sm outline-none transition-colors placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50 disabled:text-slate-500 sm:min-h-0 sm:text-sm dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-slate-950 dark:focus:ring-emerald-950 dark:disabled:bg-slate-900";

export function Toggle({
  checked,
  onChange,
  label,
  ariaLabel,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  /**
   * Nome acessível quando `label` é vazio (o controle aparece sozinho na
   * ponta de um card). Sem isso o checkbox fica sem nome — falha dura de
   * WCAG 4.1.2, porque o leitor de tela só anuncia "caixa de seleção".
   */
  ariaLabel?: string;
  disabled?: boolean;
}) {
  return (
    // `min-h-11` no celular e `sm:min-h-6` no desktop: a pista tem só 20px de
    // altura e o rótulo é o alvo real de clique. 24px é o mínimo da SC 2.5.8;
    // 44px é o alvo confortável para o dedo.
    <label className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-3 text-sm font-medium text-slate-700 sm:min-h-6 dark:text-slate-300">
      <div className="relative flex shrink-0 items-center">
        <input
          type="checkbox"
          className="peer sr-only"
          checked={checked}
          disabled={disabled}
          aria-label={label ? undefined : ariaLabel}
          onChange={(e) => onChange(e.target.checked)}
        />
        <div className="h-5 w-9 rounded-full bg-slate-200 dark:bg-slate-800 transition-colors peer-checked:bg-slate-900 dark:peer-checked:bg-slate-100 peer-disabled:opacity-50 peer-focus:ring-2 peer-focus:ring-slate-200 dark:peer-focus:ring-slate-700 peer-focus:ring-offset-2 dark:peer-focus:ring-offset-slate-950"></div>
        <div className="absolute left-[2px] top-[2px] size-4 rounded-full bg-white dark:bg-slate-950 transition-transform peer-checked:translate-x-4 peer-checked:dark:bg-slate-950"></div>
      </div>
      {label}
    </label>
  );
}
