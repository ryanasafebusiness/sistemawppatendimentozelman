"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";

type Tone = "success" | "error";
type Toast = { id: number; tone: Tone; message: string };

const ToastContext = createContext<((tone: Tone, message: string) => void) | null>(null);

export function useToast() {
  const push = useContext(ToastContext);
  if (!push) throw new Error("useToast precisa estar dentro de <ToastProvider>");
  return useMemo(
    () => ({
      success: (message: string) => push("success", message),
      error: (message: string) => push("error", message),
    }),
    [push],
  );
}

let nextId = 0;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const push = useCallback((tone: Tone, message: string) => {
    const id = nextId++;
    setToasts((prev) => [...prev, { id, tone, message }]);
    setTimeout(
      () => setToasts((prev) => prev.filter((t) => t.id !== id)),
      tone === "error" ? 8000 : 4000,
    );
  }, []);

  return (
    <ToastContext.Provider value={push}>
      {children}
      {/*
        `w-80` fixo estourava em tela estreita: num viewport de 320px sobrava
        320 - 16(right-4) - 320 = -16px, ou seja, scroll horizontal na página
        inteira. Abaixo de `sm` o toast passa a se ancorar nos dois lados e
        ocupar o que houver; de `sm` (640px) para cima volta aos 320px à
        direita, onde 640 - 16 - 320 = 304px de folga.
      */}
      <div className="pointer-events-none fixed right-4 bottom-4 left-4 z-50 flex flex-col gap-2 sm:left-auto sm:w-80">
        {toasts.map((t) => (
          <div
            key={t.id}
            // Erro interrompe o leitor de tela; sucesso espera a vez.
            role={t.tone === "error" ? "alert" : "status"}
            className={`pointer-events-auto rounded-lg border px-4 py-3 text-sm shadow-lg ${
              t.tone === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950 dark:text-emerald-100"
                : "border-red-200 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950 dark:text-red-100"
            }`}
          >
            <div className="flex items-start gap-3">
              <span className="min-w-0 flex-1 break-words">{t.message}</span>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                // 24x24 é o mínimo do WCAG 2.5.8; o "✕" solto dava ~12x16.
                className="-mt-0.5 -mr-1 inline-flex size-6 shrink-0 items-center justify-center rounded text-xs opacity-60 transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
                aria-label="Fechar aviso"
              >
                ✕
              </button>
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
