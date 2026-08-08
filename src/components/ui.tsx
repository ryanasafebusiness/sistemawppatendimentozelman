"use client";

import { useEffect } from "react";

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger";
};

const VARIANTS = {
  primary: "bg-slate-900 text-white hover:bg-slate-800 shadow-sm border-transparent dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200",
  secondary: "bg-white text-slate-700 hover:bg-slate-50 border-slate-200 shadow-sm dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:border-slate-800",
  danger: "bg-white text-red-600 hover:bg-red-50 border-red-200 shadow-sm dark:bg-slate-900 dark:text-red-500 dark:hover:bg-slate-800 dark:border-red-900/50",
} as const;

export function Button({ variant = "secondary", className = "", ...props }: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={`rounded-xl border px-4 py-2 text-sm font-medium transition-all duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 ${VARIANTS[variant]} ${className}`}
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
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-slate-900/20 dark:bg-slate-900/80 backdrop-blur-[2px] p-4 py-10 transition-opacity">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-lg overflow-hidden rounded-[1.5rem] bg-white dark:bg-slate-950 shadow-2xl ring-1 ring-slate-900/5 dark:ring-slate-800"
      >
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 px-6 py-4">
          <h2 className="font-semibold text-slate-800 dark:text-slate-200">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-full p-1.5 text-slate-400 transition-colors hover:bg-slate-200/50 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-300"
          >
            <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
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
      <div className="mt-8 flex justify-end gap-3">
        <Button onClick={onCancel} disabled={busy}>
          Cancelar
        </Button>
        <Button variant="danger" onClick={onConfirm} disabled={busy}>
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
      <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 shadow-sm outline-none transition-colors focus:border-slate-400 dark:focus:border-slate-600 focus:ring-2 focus:ring-slate-100 dark:focus:ring-slate-900 disabled:bg-slate-50 dark:disabled:bg-slate-900 disabled:text-slate-500";

export function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-3 text-sm font-medium text-slate-700 dark:text-slate-300">
      <div className="relative flex items-center">
        <input
          type="checkbox"
          className="peer sr-only"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
        />
        <div className="h-5 w-9 rounded-full bg-slate-200 dark:bg-slate-800 transition-colors peer-checked:bg-slate-900 dark:peer-checked:bg-slate-100 peer-disabled:opacity-50 peer-focus:ring-2 peer-focus:ring-slate-200 dark:peer-focus:ring-slate-700 peer-focus:ring-offset-2 dark:peer-focus:ring-offset-slate-950"></div>
        <div className="absolute left-[2px] top-[2px] size-4 rounded-full bg-white dark:bg-slate-950 transition-transform peer-checked:translate-x-4 peer-checked:dark:bg-slate-950"></div>
      </div>
      {label}
    </label>
  );
}
