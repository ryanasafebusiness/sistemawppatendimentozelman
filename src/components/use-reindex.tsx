"use client";

import { useCallback, useEffect, useState } from "react";

import { reindexAction, reindexStatusAction } from "@/app/reindex-action";
import { useToast } from "@/components/toast";
import type { ReindexStatus, ReindexTipo } from "@/lib/reindex";

/**
 * Dispara a reindexação sem bloquear a UI: o chamador não precisa dar await.
 * Além do indicador "Atualizando busca...", devolve o status da ÚLTIMA
 * reindexação — carregado na montagem e recarregado a cada disparo — para a
 * tela conseguir avisar "o RAG está desatualizado" mesmo quando a falha
 * aconteceu em outra sessão.
 */
export function useReindex(tipo: ReindexTipo) {
  const [pending, setPending] = useState(0);
  const [status, setStatus] = useState<ReindexStatus | null>(null);
  const toast = useToast();

  const carregarStatus = useCallback(() => {
    reindexStatusAction(tipo)
      .then(setStatus)
      // Falha ao ler o status não é erro do usuário: ele não pediu isso e não
      // pode fazer nada. Fica só "desconhecido" (nenhum selo na tela).
      .catch(() => setStatus(null));
  }, [tipo]);

  useEffect(carregarStatus, [carregarStatus]);

  const run = useCallback(() => {
    setPending((n) => n + 1);
    reindexAction(tipo)
      .then((result) => {
        if (!result.ok) {
          toast.error(
            `A alteração foi salva, mas a reindexação da busca falhou: ${result.error}`,
          );
        }
      })
      .finally(() => {
        setPending((n) => n - 1);
        carregarStatus();
      });
  }, [tipo, toast, carregarStatus]);

  return { reindexing: pending > 0, runReindex: run, status };
}

function haQuantoTempo(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms)) return "";
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const horas = Math.floor(min / 60);
  if (horas < 24) return `há ${horas} h`;
  return `há ${Math.floor(horas / 24)} d`;
}

export function ReindexIndicator({
  active,
  status,
}: {
  active: boolean;
  status?: ReindexStatus | null;
}) {
  // O rótulo é relativo ("há 3 min"), então precisa envelhecer sozinho —
  // senão fica congelado em "agora" enquanto a aba estiver aberta.
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 60_000);
    return () => clearInterval(id);
  }, []);

  if (active) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
        <span className="size-1.5 animate-pulse rounded-full bg-slate-400" />
        Atualizando busca...
      </span>
    );
  }

  if (!status) return null;

  if (!status.ok) {
    return (
      <span
        title={status.error ?? undefined}
        className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-400"
      >
        <span className="size-1.5 rounded-full bg-red-500" />
        Busca desatualizada — reindexação falhou {haQuantoTempo(status.em)}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
      <span className="size-1.5 rounded-full bg-emerald-500" />
      Busca atualizada {haQuantoTempo(status.em)}
    </span>
  );
}
