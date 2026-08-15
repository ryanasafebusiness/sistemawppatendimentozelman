"use client";

import * as React from "react";
import { Moon, Sun, Monitor } from "lucide-react";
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
  const { theme, setTheme } = useTheme();
  // O tema em si vem do script inline do next-themes, que já pintou a classe
  // no <html> antes do primeiro paint. Aqui só evitamos marcar o botão ativo
  // antes de hidratar, quando `theme` ainda é undefined no cliente.
  const hidratado = useHidratado();

  if (!hidratado) {
    return (
      <div className="flex w-full items-center justify-between rounded-2xl bg-slate-50 p-1 dark:bg-slate-900 animate-pulse">
        <div className="h-8 w-1/3 rounded-xl"></div>
        <div className="h-8 w-1/3 rounded-xl"></div>
        <div className="h-8 w-1/3 rounded-xl"></div>
      </div>
    );
  }

  return (
    <div className="flex w-full items-center justify-between rounded-2xl bg-slate-50 p-1 dark:bg-slate-900">
      <button
        onClick={() => setTheme("light")}
        className={`flex flex-1 items-center justify-center rounded-xl py-1.5 transition-all ${
          theme === "light"
            ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/50 dark:bg-slate-800 dark:text-white dark:ring-slate-700"
            : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
        }`}
        title="Claro"
      >
        <Sun className="size-4" />
      </button>
      <button
        onClick={() => setTheme("system")}
        className={`flex flex-1 items-center justify-center rounded-xl py-1.5 transition-all ${
          theme === "system"
            ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/50 dark:bg-slate-800 dark:text-white dark:ring-slate-700"
            : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
        }`}
        title="Sistema"
      >
        <Monitor className="size-4" />
      </button>
      <button
        onClick={() => setTheme("dark")}
        className={`flex flex-1 items-center justify-center rounded-xl py-1.5 transition-all ${
          theme === "dark"
            ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/50 dark:bg-slate-800 dark:text-white dark:ring-slate-700"
            : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
        }`}
        title="Escuro"
      >
        <Moon className="size-4" />
      </button>
    </div>
  );
}
