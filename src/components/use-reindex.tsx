"use client";

import { useCallback, useState } from "react";

import { reindexAction } from "@/app/reindex-action";
import { useToast } from "@/components/toast";
import type { ReindexTipo } from "@/lib/reindex";

/**
 * Dispara a reindexação sem bloquear a UI: o chamador não precisa dar await,
 * o único efeito visível é o indicador "Atualizando busca...".
 */
export function useReindex(tipo: ReindexTipo) {
  const [pending, setPending] = useState(0);
  const toast = useToast();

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
      .finally(() => setPending((n) => n - 1));
  }, [tipo, toast]);

  return { reindexing: pending > 0, runReindex: run };
}

export function ReindexIndicator({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-neutral-500">
      <span className="size-1.5 animate-pulse rounded-full bg-neutral-400" />
      Atualizando busca...
    </span>
  );
}
