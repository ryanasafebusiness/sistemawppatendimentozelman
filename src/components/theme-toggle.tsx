"use client";

import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

/**
 * Assinatura vazia: o valor nunca muda depois da hidratação, então não há
 * nada para observar. Precisa ser estável para não reassinar a cada render.
 */
const semInscricao = () => () => {};

/**
 * `false` no HTML do servidor e no primeiro render do cliente (hidratação),
 * `true` dali em diante. Mesmo efeito do antigo `useState` + `useEffect`,
 * mas sem `setState` dentro de effect — este é o jeito que o React
 * recomenda para valores que só existem no cliente.
 */
function useHidratado() {
  return React.useSyncExternalStore(
    semInscricao,
    () => true,
    () => false,
  );
}

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  // O tema em si vem do script inline do next-themes, que já pintou a classe
  // no <html> antes do primeiro paint. Aqui só evitamos marcar o botão ativo
  // antes de hidratar, quando `theme` ainda é undefined no cliente.
  const hidratado = useHidratado();

  if (!hidratado) {
    return (
      <div className="flex w-full items-center justify-between rounded-full border border-white/10 bg-white/5 p-1 animate-pulse">
        {/* h-9 = 36px, a mesma altura do botão real (py-2.5 + ícone size-4),
            para não haver salto de layout ao hidratar. */}
        <div className="h-9 w-1/2 rounded-full bg-white/10" />
        {/* h-9 = 36px, a mesma altura do botão real (py-2.5 + ícone size-4),
            para não haver salto de layout ao hidratar. */}
        <div className="h-9 w-1/2 rounded-full bg-white/10" />
      </div>
    );
  }

  const temaAtual = resolvedTheme ?? "light";

  return (
    <div className="inline-flex w-full items-center rounded-full border border-white/10 bg-white/5 p-1">
      <button
        type="button"
        onClick={() => setTheme("light")}
        aria-pressed={temaAtual === "light"}
        className={`flex flex-1 items-center justify-center rounded-full py-2.5 transition-colors ${
          temaAtual === "light"
            ? "bg-white text-slate-950 shadow-sm ring-1 ring-white/60"
            : "text-slate-300 hover:bg-white/5 hover:text-white"
        }`}
        aria-label="Tema claro"
        title="Claro"
      >
        <Sun className="size-4" />
      </button>
      <button
        type="button"
        onClick={() => setTheme("dark")}
        aria-pressed={temaAtual === "dark"}
        className={`flex flex-1 items-center justify-center rounded-full py-2.5 transition-colors ${
          temaAtual === "dark"
            ? "bg-white text-slate-950 shadow-sm ring-1 ring-white/60"
            : "text-slate-300 hover:bg-white/5 hover:text-white"
        }`}
        aria-label="Tema escuro"
        title="Escuro"
      >
        <Moon className="size-4" />
      </button>
    </div>
  );
}
