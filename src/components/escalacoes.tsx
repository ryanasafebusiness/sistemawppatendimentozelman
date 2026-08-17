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

  const noAtendimento =
    pathname === "/atendimento" || pathname.startsWith("/atendimento/");
  const visivel = total > 0 && !noAtendimento;

  // O wrapper existe sempre, mesmo vazio (`shrink-0` num flex col não ocupa
  // altura). Uma região `aria-live` só anuncia mudanças se já estiver no DOM
  // antes: montá-la junto com o banner não notificaria ninguém.
  return (
    <div aria-live="polite" className="shrink-0">
      {visivel && (
        <Link
          href="/atendimento"
          // Padding acompanha o do `main` no Shell, senão o banner desalinha
          // do conteúdo em cada breakpoint.
          className="flex items-center gap-2 border-b border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-900 transition-colors hover:bg-red-100 md:px-6 lg:px-8 xl:px-10 dark:border-red-900/50 dark:bg-red-950/50 dark:text-red-200 dark:hover:bg-red-950"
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
      )}
    </div>
  );
}

/**
 * Contador vermelho de escalações.
 *
 * Duas formas porque a sidebar tem dois formatos: `inline` é a pílula ao lado
 * do rótulo "Atendimento"; `ponto` é o selo sobre o ícone, para o trilho de
 * 76px, onde não há rótulo. Sem a segunda, o alerta mais importante do painel
 * simplesmente sumiria entre 768 e 1023px — que é exatamente onde a sidebar
 * fica só com ícones.
 *
 * Quem chama define a classe de `display`: a alternância entre as duas formas
 * é por breakpoint, e deixar um `flex` na base brigaria com o `hidden` vindo
 * de fora (mesma especificidade, ordem imprevisível).
 */
export function ContadorEscalacoes({
  variante = "inline",
  className = "",
}: {
  variante?: "inline" | "ponto";
  className?: string;
}) {
  const { total } = useEscalacoes();

  if (total === 0) return null;

  const rotulo = `${total} ${
    total === 1 ? "conversa esperando" : "conversas esperando"
  } atendente`;

  // `aria-label` num <span> sem role (role `generic`) não é exposto de forma
  // confiável pelos leitores de tela. Texto escondido só visualmente é.
  const acessivel = <span className="sr-only">{rotulo}</span>;

  if (variante === "ponto") {
    return (
      <span
        // O `ring` da cor do fundo separa o selo do ícone embaixo dele.
        className={`pointer-events-none absolute -top-1.5 -right-2 min-w-[1.125rem] items-center justify-center rounded-full bg-red-600 px-1 text-[0.625rem] leading-[1.125rem] font-bold text-white ring-2 ring-slate-950 ${className}`}
      >
        {/* "9+" acima de 9: dois dígitos não cabem num selo de 18px sobre o
            ícone. O número exato continua no texto para leitor de tela. */}
        <span aria-hidden="true">{total > 9 ? "9+" : total}</span>
        {acessivel}
      </span>
    );
  }

  return (
    <span
      className={`ml-auto min-w-5 shrink-0 items-center justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-xs font-semibold text-white ${className}`}
    >
      <span aria-hidden="true">{total}</span>
      {acessivel}
    </span>
  );
}
