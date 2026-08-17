import type { Metadata } from "next";
import { Suspense } from "react";

import { listarAtendimento, type ConversaMesclada } from "@/lib/data/atendimento";

import { ConversationsTable } from "./conversations-table";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Atendimento | Painel Zelman System",
  description: "Lista de conversas do WhatsApp com pausa, assunção e envio manual.",
};

export default function AtendimentoPage() {
  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Sem o Suspense a página inteira ficava presa no ~1s do /chat/find
          antes de pintar qualquer coisa. Agora o esqueleto aparece na hora e
          a lista entra por streaming. */}
      <Suspense fallback={<Esqueleto />}>
        <Conversas />
      </Suspense>
    </div>
  );
}

async function Conversas() {
  let conversas: ConversaMesclada[] = [];
  let aviso: string | null = null;
  let temMais = false;
  let error: string | null = null;

  try {
    ({ conversas, aviso, temMais } = await listarAtendimento());
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  return (
    <ConversationsTable
      initialConversations={conversas}
      initialAviso={aviso}
      initialError={error}
      initialTemMais={temMais}
    />
  );
}

function Esqueleto() {
  return (
    <div className="@container/atd flex h-full min-h-0 animate-pulse flex-col">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <div className="h-7 w-40 rounded-lg bg-slate-200" />
          <div className="mt-2 h-4 w-52 rounded bg-slate-100 dark:bg-slate-800" />
        </div>
        <div className="h-11 w-64 rounded-2xl bg-slate-100 dark:bg-slate-800" />
      </div>

      {/* Mesmo ponto de corte (container, não viewport) do layout real em
          conversations-table.tsx — senão o esqueleto pinta em duas colunas e a
          lista de verdade entra em uma, ou vice-versa, e a tela salta. */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 @3xl/atd:grid-cols-[300px_1fr] @5xl/atd:grid-cols-[340px_1fr]">
        <div className="space-y-2 overflow-hidden rounded-[1.5rem] bg-white dark:bg-slate-950 p-3 shadow-sm ring-1 ring-slate-900/5 dark:ring-slate-100/10">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="flex gap-3 p-2">
              <div className="size-10 shrink-0 rounded-full bg-slate-100 dark:bg-slate-800" />
              <div className="flex-1 space-y-2 py-1">
                <div className="h-3 w-2/3 rounded bg-slate-100 dark:bg-slate-800" />
                <div className="h-2.5 w-1/3 rounded bg-slate-100 dark:bg-slate-800" />
              </div>
            </div>
          ))}
        </div>
        {/* Some junto com a lista abaixo do corte: em uma coluna só, um
            retângulo vazio embaixo da lista não representa nada do que vai
            pintar depois. */}
        <div className="hidden rounded-[1.5rem] bg-white shadow-sm ring-1 ring-slate-900/5 @3xl/atd:block dark:bg-slate-950 dark:ring-slate-100/10" />
      </div>
    </div>
  );
}
