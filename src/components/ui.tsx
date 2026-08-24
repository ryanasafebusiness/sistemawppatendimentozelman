"use client";

import { useEffect, useRef } from "react";

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger";
};

const VARIANTS = {
  primary:
    "border-transparent bg-apple-blue text-white hover:brightness-[0.94]",
  secondary:
    "border-link-blue bg-transparent text-link-blue hover:bg-link-blue/5",
  danger:
    "border-rose-600 bg-transparent text-rose-700 hover:bg-rose-50",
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
      className={`inline-flex min-h-11 items-center justify-center rounded-full border px-[15px] py-[11px] text-[17px] font-normal leading-none tracking-[-0.016em] transition-colors duration-200 disabled:cursor-not-allowed disabled:border-pebble disabled:bg-pebble disabled:text-ash focus-visible:outline-none ${VARIANTS[variant]} ${className}`}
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
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/35 p-4 transition-opacity sm:py-10">
      <div
        ref={painelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        // Altura limitada + corpo rolável: o cabeçalho e o botão Fechar ficam
        // sempre visíveis mesmo com formulários altos (a regra tem `rows=12`).
        // A conta bate com o padding do overlay: p-4 = 2rem, sm:py-10 = 5rem.
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-lg border border-hairline bg-white sm:max-h-[calc(100dvh-5rem)]"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-hairline bg-frost px-6 py-4">
          <h2 className="min-w-0 truncate text-[21px] font-semibold tracking-[-0.005em] text-carbon">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-ash transition-colors hover:bg-pebble hover:text-carbon focus-visible:outline-none"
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
      <div className="text-[17px] leading-[1.47] tracking-[-0.016em] text-graphite">{message}</div>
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
      <span className="mb-2 block text-sm font-normal tracking-[-0.016em] text-graphite">
        {label}
      </span>
      {children}
      {hint && <span className="mt-2 block text-xs tracking-[-0.022em] text-ash">{hint}</span>}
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
  "w-full min-h-11 rounded-lg border border-hairline bg-frost px-3.5 py-2.5 text-base text-carbon outline-none transition-colors placeholder:text-mist focus:border-apple-blue focus:bg-white focus:ring-2 focus:ring-apple-blue/20 disabled:bg-pebble disabled:text-ash sm:text-sm";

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
    <label className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-3 text-sm font-normal text-graphite sm:min-h-6">
      <div className="relative flex shrink-0 items-center">
        <input
          type="checkbox"
          className="peer sr-only"
          checked={checked}
          disabled={disabled}
          aria-label={label ? undefined : ariaLabel}
          onChange={(e) => onChange(e.target.checked)}
        />
        <div className="h-5 w-9 rounded-full bg-pebble transition-colors peer-checked:bg-apple-blue peer-disabled:opacity-50 peer-focus:ring-2 peer-focus:ring-apple-blue/25 peer-focus:ring-offset-2"></div>
        <div className="absolute left-[2px] top-[2px] size-4 rounded-full bg-white transition-transform peer-checked:translate-x-4"></div>
      </div>
      {label}
    </label>
  );
}
