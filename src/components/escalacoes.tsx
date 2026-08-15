"use client";

import { AlertTriangle, ArrowRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import React, { createContext, useContext, useEffect, useRef } from "react";
import useSWR from "swr";

/** Mesma cadência do polling da aba Atendimento, para os dois não divergirem. */
const POLL_MS = 15_000;

type Escalacoes = { total: number };

const EscalacoesContext = createContext<Escalacoes>({ total: 0 });

/** Quantas conversas estão esperando atendente humano agora. */
export function useEscalacoes() {
  return useContext(EscalacoesContext);
}

async function fetcher(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as { total: number; senders: string[] };
}

/**
 * Bip curto via Web Audio, em vez de um arquivo de áudio.
 *
 * Duas razões: não precisa versionar um binário no repo, e o som é gerado na
 * hora, então não há request nem cache para dar errado.
 *
 * O navegador bloqueia áudio até a primeira interação do usuário com a
 * página. Não dá para contornar (nem se deve), então a falha é silenciosa: na
 * prática quem está operando o painel já clicou em algo antes da primeira
 * escalação chegar. O banner e o contador não dependem disto.
 */
function bip() {
  try {
    type ComWebkit = typeof window & { webkitAudioContext?: typeof AudioContext };
    const Ctx = window.AudioContext ?? (window as ComWebkit).webkitAudioContext;
    if (!Ctx) return;

    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const ganho = ctx.createGain();

    osc.type = "sine";
    osc.frequency.value = 880;
    // Ataque e decaimento curtos: um bip seco chama atenção sem assustar, e
    // sem o "clique" que dá ao cortar a onda no zero bruto.
    ganho.gain.setValueAtTime(0, ctx.currentTime);
    ganho.gain.linearRampToValueAtTime(0.25, ctx.currentTime + 0.01);
    ganho.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.4);

    osc.connect(ganho).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
    osc.onended = () => ctx.close();
  } catch {
    // Sem áudio disponível (permissão, aba sem gesto, navegador antigo).
  }
}

export function EscalacoesProvider({ children }: { children: React.ReactNode }) {
  const { data } = useSWR("/api/escalacoes", fetcher, {
    refreshInterval: POLL_MS,
    revalidateOnFocus: true,
    // Falha aqui não pode virar tela de erro: é um alerta acessório, e o
    // último valor conhecido é melhor que zerar o contador por um 500.
    keepPreviousData: true,
    onError: (err) => console.error("[escalacoes]", err),
  });

  const total = data?.total ?? 0;

  // `null` até a primeira resposta chegar. Sem isso, abrir o painel com uma
  // escalação já pendente tocaria o bip — o som é para o que ACABOU de
  // acontecer, não para o que já estava lá.
  const anterior = useRef<number | null>(null);

  useEffect(() => {
    if (data === undefined) return;
    const antes = anterior.current;
    anterior.current = total;
    if (antes !== null && total > antes) bip();
  }, [total, data]);

  return (
    <EscalacoesContext.Provider value={{ total }}>{children}</EscalacoesContext.Provider>
  );
}

/**
 * Faixa fixa no topo. Fica fora da aba Atendimento de propósito: o ponto é
 * enxergar a escalação estando em Produtos, Pedidos ou Configurações. Dentro
 * do Atendimento ela é redundante — lá a conversa já sobe destacada no topo
 * da lista.
 */
export function BannerEscalacoes() {
  const { total } = useEscalacoes();
  const pathname = usePathname();

  if (total === 0) return null;
  if (pathname === "/atendimento" || pathname.startsWith("/atendimento/")) return null;

  return (
    <Link
      href="/atendimento"
      className="flex items-center gap-2 border-b border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-900 transition-colors hover:bg-red-100 md:px-10 dark:border-red-900/50 dark:bg-red-950/50 dark:text-red-200 dark:hover:bg-red-950"
    >
      <AlertTriangle className="size-4 shrink-0" />
      <span className="min-w-0 flex-1">
        {total === 1
          ? "1 conversa esperando atendente"
          : `${total} conversas esperando atendente`}
      </span>
      <span className="flex shrink-0 items-center gap-1 text-xs opacity-80">
        Ver <ArrowRight className="size-3.5" />
      </span>
    </Link>
  );
}

/** Contador vermelho ao lado de "Atendimento" no menu. */
export function ContadorEscalacoes() {
  const { total } = useEscalacoes();

  if (total === 0) return null;

  return (
    <span
      className="ml-auto flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-xs font-semibold text-white"
      aria-label={`${total} conversa(s) esperando atendente`}
    >
      {total}
    </span>
  );
}
