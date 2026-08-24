"use client";

import {
  AlertTriangle,
  ChevronDown,
  Clock,
  Check,
  MessageSquare,
  RotateCcw,
  UserCheck,
  Users,
} from "lucide-react";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import useSWR, { mutate as mutateGlobal } from "swr";

import { Avatar } from "@/components/avatar";
import { SegmentedControl } from "@/components/ios";
import type { ConversaMesclada } from "@/lib/data/atendimento";
import { formatDateTime } from "@/lib/format";

import { ConversaPainel } from "./conversa-painel";
import { carregarFotosAction } from "./fotos-action";

const POLL_MS = 15_000;
const ATENDENTE_KEY = "zelmansystem:atendente";
const CONTROLES_KEY = "zelmansystem:atendimento-controles-hidden";

const PAGINA = 50;

type Props = {
  initialConversations: ConversaMesclada[];
  initialAviso: string | null;
  initialError: string | null;
  initialTemMais: boolean;
};

export function ConversationsTable({
  initialConversations,
  initialAviso,
  initialError,
  initialTemMais,
}: Props) {
  // localStorage não existe no SSR. `useSyncExternalStore` devolve "" no
  // servidor e na hidratação, e o valor salvo logo depois — sem passar por um
  // effect que faria setState em cascata.
  const atendenteSalvo = React.useSyncExternalStore(
    () => () => {},
    () => localStorage.getItem(ATENDENTE_KEY) ?? "",
    () => "",
  );
  // Enquanto for null, vale o que está no localStorage; ao digitar, vale o
  // que a pessoa digitou.
  const [atendenteEditado, setAtendenteEditado] = useState<string | null>(null);
  const atendente = atendenteEditado ?? atendenteSalvo;
  // Começa SEM conversa selecionada — de propósito.
  //
  // Antes isto era `initialConversations[0]?.chatid`, e como o layout
  // mestre/detalhe esconde a lista enquanto há conversa aberta, a lista nunca
  // aparecia num container estreito: a pessoa caía direto dentro da conversa
  // do topo. Era o "não está mostrando os chats".
  //
  // De quebra, abrir a conversa dispara `marcarLidoAction`. Com a
  // pré-seleção, só carregar a página já marcava como lida a conversa do topo
  // — que a ordenação define como a escalação mais antiga em aberto.
  const [selecionada, setSelecionada] = useState<string | null>(null);
  const [limite, setLimite] = useState(PAGINA);
  const [grupos, setGrupos] = useState(false);
  const [controlesOcultos, setControlesOcultos] = useState(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem(CONTROLES_KEY) === "1";
  });

  function alternarControles() {
    setControlesOcultos((prev) => {
      const next = !prev;
      localStorage.setItem(CONTROLES_KEY, next ? "1" : "0");
      return next;
    });
  }

  // SWR fetcher
  const fetcher = async (url: string) => {
    const res = await fetch(url);
    const body = await res.json();
    if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
    return body as { conversas: ConversaMesclada[]; aviso: string | null; temMais: boolean };
  };

  const url = `/api/conversations?limit=${limite}&grupos=${grupos ? 1 : 0}`;
  
  // `fallbackData` faz `data` nunca ser undefined, então não dá para usar
  // `data` como sinal de "já buscou". Este flag é esse sinal.
  const [buscouDoCliente, setBuscouDoCliente] = useState(false);

  const { data, error: swrError, mutate, isValidating } = useSWR(url, fetcher, {
    fallbackData: { conversas: initialConversations, aviso: initialAviso, temMais: initialTemMais },
    refreshInterval: POLL_MS,
    revalidateOnFocus: true,
    onSuccess: () => setBuscouDoCliente(true),
  });

  // Dicionário de sobrescritas por chatid, aplicado por cima do que o SWR
  // devolve. Evita ter que dar mutate no array inteiro — que com paginação
  // exigiria reconstruir a página certa a cada clique.
  const [optimisticState, setOptimisticState] = useState<
    Record<
      string,
      {
        paused: boolean;
        assumedBy: string | null;
        naoLidas: number;
        precisaAtendente: boolean;
        resolvedAt: string | null;
        updatedAt: string;
      }
    >
  >({});

  // `initialError` vem de uma falha no render do servidor (`page.tsx` engole a
  // exceção de `listarAtendimento()` para a página ainda pintar). Sem ele
  // aqui, UazAPI ou Supabase fora do ar viravam uma lista vazia silenciosa até
  // o primeiro poll do SWR falhar 15s depois — ou para sempre, se o poll
  // desse certo. Some assim que uma busca do cliente funciona.
  const error = swrError
    ? swrError instanceof Error
      ? swrError.message
      : String(swrError)
    : buscouDoCliente
      ? null
      : initialError;
  const conversasBase = data?.conversas ?? initialConversations;
  const aviso = data?.aviso ?? initialAviso;
  const temMais = data?.temMais ?? initialTemMais;

  // Mescla o estado real do servidor com o estado otimista da sessão, e sobe
  // quem está esperando atendente para o topo.
  //
  // A ordenação por escalação vem ANTES da data porque o critério aqui não é
  // "o que é mais recente" e sim "o que trava uma venda": a Layla já disse ao
  // cliente que ia chamar alguém, e cada minuto conta. Entre duas escaladas, a
  // mais antiga primeiro — é quem espera há mais tempo.
  //
  // O `useMemo` aqui é por IDENTIDADE, não por custo de CPU: `conversas` é
  // dependência do effect das fotos. Como array literal, ele era novo a cada
  // render — e este componente re-renderiza a cada tecla digitada no campo
  // "Seu nome". Ou seja: cada tecla refazia map+sort das 36 conversas e
  // reexecutava o effect. Agora só refaz quando o servidor ou o estado
  // otimista realmente mudam.
  const conversas = useMemo(
    () =>
      conversasBase
        .map((c) => {
          const patch = optimisticState[c.chatid];
          if (!patch) return c;

          const convergiu =
            c.paused === patch.paused &&
            c.assumedBy === patch.assumedBy &&
            c.precisaAtendente === patch.precisaAtendente &&
            c.resolvedAt === patch.resolvedAt &&
            c.naoLidas === patch.naoLidas;
          const servidorAtualizado = c.updatedAt > patch.updatedAt;

          return convergiu || servidorAtualizado ? c : { ...c, ...patch };
        })
        .sort((a, b) => {
          if (a.precisaAtendente !== b.precisaAtendente) return a.precisaAtendente ? -1 : 1;
          if (a.precisaAtendente) {
            return (a.ultimaMensagemEm ?? "").localeCompare(b.ultimaMensagemEm ?? "");
          }
          return 0;
        }),
    [conversasBase, optimisticState],
  );

  const selecionadaEfetiva =
    selecionada && conversas.some((c) => c.chatid === selecionada)
      ? selecionada
      : selecionada
        ? conversas[0]?.chatid ?? null
        : null;

  function onAtendenteChange(value: string) {
    setAtendenteEditado(value);
    localStorage.setItem(ATENDENTE_KEY, value);
  }

  const refresh = useCallback(() => {
    mutate();
  }, [mutate]);

  // Estável para não recriar a prop do painel a cada render.
  const voltarParaLista = useCallback(() => setSelecionada(null), []);

  const onEstadoMudou = useCallback(
    (
      chatid: string,
      paused: boolean,
      assumedBy: string | null,
      precisaAtendente: boolean,
      resolvedAt: string | null,
    ) => {
      setOptimisticState((prev) => ({
        ...prev,
        [chatid]: {
          ...(prev[chatid] ?? { naoLidas: 0 }),
          paused,
          assumedBy,
          precisaAtendente,
          resolvedAt,
          updatedAt: new Date().toISOString(),
        },
      }));
      // O banner e o contador da sidebar vivem fora desta árvore e têm o
      // próprio polling de 15s. Sem este empurrão, resolver uma escalação
      // deixaria o contador vermelho na tela por mais um ciclo — o que faz
      // parecer que o clique não funcionou.
      mutateGlobal("/api/escalacoes");
    },
    [],
  );

  /**
   * Some com o badge de não lidas assim que a conversa é aberta.
   */
  const onLido = useCallback((chatid: string) => {
    setOptimisticState((prev) => {
      const current = prev[chatid];
      // Se não havia badge antes ou já foi limpo, não re-renderiza
      if (current?.naoLidas === 0) return prev; 
      
      return {
        ...prev,
        [chatid]: { ...current, naoLidas: 0, updatedAt: new Date().toISOString() },
      };
    });
  }, []);

  /**
   * Fotos de perfil, carregadas DEPOIS da lista aparecer.
   *
   * Custa ~1,5s para 30 contatos e a maioria não tem foto (medido: 3%), então
   * isso jamais pode entrar no caminho crítico. A lista pinta com as iniciais
   * e as poucas fotos existentes entram por cima quando chegam.
   */
  const [fotos, setFotos] = useState<Record<string, string | null>>({});

  useEffect(() => {
    const pendentes = conversas
      .map((c) => c.chatid)
      .filter((id) => !(id in fotos))
      .slice(0, 60);
    if (pendentes.length === 0) return;

    let vivo = true;
    carregarFotosAction(pendentes).then((r) => {
      if (!vivo) return;
      setFotos((prev) => ({
        // Marca como resolvido mesmo em erro, senão tenta de novo sem parar.
        ...Object.fromEntries(pendentes.map((id) => [id, null])),
        ...prev,
        ...(r.ok ? r.fotos : {}),
      }));
    });
    return () => {
      vivo = false;
    };
  }, [conversas, fotos]);

  const atual = conversas.find((c) => c.chatid === selecionadaEfetiva) ?? null;
  const atualComFoto = atual
    ? { ...atual, avatar: atual.avatar ?? fotos[atual.chatid] ?? null }
    : null;

  return (
    // `@container/atd` na raiz: a largura desta div é exatamente a área útil
    // do `main`, que é o número que interessa para o corte mestre/detalhe lá
    // embaixo. Serve de container sem precisar de uma div a mais.
    <div className="@container/atd flex h-full min-h-0 flex-col">
      <header className="mb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Atendimento
        </h1>
        <p className="max-w-2xl text-sm text-slate-500 dark:text-slate-400 text-pretty">
          Conversas do WhatsApp em uma lista única.
        </p>
      </header>

      {error && (
        <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </div>
      )}
      {aviso && (
        <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          {aviso}
        </div>
      )}

      {/* O ponto de corte mestre/detalhe é uma CONTAINER query, não uma media
          query, porque o que decide se duas colunas cabem é a largura útil
          desta área — e ela não é função só do viewport: a sidebar do painel
          alterna entre 320px (aberta) e 76px (colapsada). Num viewport de
          1024px isso são 624px ou 868px de espaço útil, 244px de diferença
          para o MESMO `lg:`. Era por isso que o `lg:grid-cols-[320px_1fr]`
          antigo entregava um painel de 288px justamente em 1024px com a
          sidebar aberta (1024 − 320 sidebar − 80 padding − 320 lista − 16 gap).
          Medindo o container, a decisão passa a ser sobre o espaço real. */}
      <div className="flex min-h-0 flex-1 flex-col @3xl/atd:grid @3xl/atd:grid-cols-[300px_1fr] @3xl/atd:gap-4 @5xl/atd:grid-cols-[340px_1fr]">
        <aside
          className={`${selecionadaEfetiva ? "hidden @3xl/atd:flex" : "flex"} min-h-0 flex-1 flex-col`}
          aria-busy={isValidating}
        >
          <div
            aria-label="Conversas"
            className="min-h-0 flex-1 overflow-y-auto rounded-lg bg-white dark:bg-slate-950 p-2 ring-1 ring-slate-900/5 dark:ring-slate-100/10"
          >
            {conversas.length === 0 && !aviso && (
              <div className="flex flex-col items-center justify-center py-16">
                <div className="mb-4 rounded-full bg-slate-50 dark:bg-slate-900 p-4">
                  <MessageSquare className="size-8 text-slate-300" />
                </div>
                <p className="font-medium text-slate-500 dark:text-slate-400 dark:text-slate-500">
                  Nenhuma conversa ainda.
                </p>
              </div>
            )}

            {conversas.map((c) => (
              <ConversaItem
                key={c.chatid}
                conversa={c}
                // `selecionadaEfetiva`, não `selecionada`: quando a conversa
                // escolhida sai da lista (filtro de grupos, paginação), o
                // painel cai para `conversas[0]` — e com `selecionada` aqui
                // nenhum item ficava destacado.
                ativa={c.chatid === selecionadaEfetiva}
                foto={fotos[c.chatid]}
                onSelect={setSelecionada}
              />
            ))}

            {temMais && (
              <button
                type="button"
                onClick={() => {
                  const novo = limite + PAGINA;
                  setLimite(novo);
                }}
                // `min-h-11` = 44px: alvo de toque mínimo em mobile. Com
                // `py-2.5` + `text-xs` a altura era 36px.
                className="mt-1 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 text-xs font-medium text-slate-500 dark:text-slate-400 dark:text-slate-500 hover:bg-slate-50 dark:bg-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-slate-600 dark:focus-visible:ring-offset-slate-950"
              >
                <ChevronDown className="size-3.5" /> Carregar mais conversas
              </button>
            )}
          </div>

          {controlesOcultos ? (
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={alternarControles}
                className="text-xs font-medium text-slate-500 underline decoration-slate-300 underline-offset-4 transition-colors hover:text-slate-700 dark:text-slate-400 dark:decoration-slate-700 dark:hover:text-slate-200"
              >
                Mostrar controles
              </button>
            </div>
          ) : (
            <div className="mt-4 flex flex-wrap items-center gap-2" aria-busy={isValidating}>
              <div className="relative">
                <label htmlFor="atendente" className="sr-only">
                  Seu nome
                </label>
                <UserCheck className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <input
                  id="atendente"
                  value={atendente}
                  onChange={(e) => onAtendenteChange(e.target.value)}
                  placeholder="Seu nome"
                  aria-label="Seu nome"
                  className="h-10 w-40 rounded-2xl border-0 bg-transparent px-3 pl-9 text-sm text-slate-900 outline-none ring-0 placeholder:text-slate-400 focus:ring-0 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>

              {/* Era um botão de alternância só com o rótulo "Grupos": ligado
                  ou desligado só se lia pela cor de fundo, e "Grupos" aceso
                  não dizia se a lista estava mostrando SÓ grupos ou grupos
                  TAMBÉM. O segmented control nomeia os dois estados, que é
                  exatamente o caso de uso dele. O valor continua sendo o mesmo
                  booleano que vai no `?grupos=` da API. */}
              <SegmentedControl
                label="Filtrar conversas"
                value={grupos ? "grupos" : "diretas"}
                onValueChange={(v) => setGrupos(v === "grupos")}
                options={[
                  { value: "diretas", label: "Diretas", icon: <MessageSquare className="size-3.5" /> },
                  { value: "grupos", label: "Grupos", icon: <Users className="size-3.5" /> },
                ]}
              />

              <button
                type="button"
                onClick={() => refresh()}
                disabled={isValidating}
                className="inline-flex h-10 items-center gap-2 rounded-2xl px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:text-slate-300 dark:hover:bg-slate-900"
              >
                <RotateCcw className={`size-4 ${isValidating ? "animate-spin" : ""}`} />
                {isValidating ? "Atualizando..." : "Atualizar"}
              </button>

              <button
                type="button"
                onClick={alternarControles}
                className="ml-auto text-xs font-medium text-slate-500 underline decoration-slate-300 underline-offset-4 transition-colors hover:text-slate-700 dark:text-slate-400 dark:decoration-slate-700 dark:hover:text-slate-200"
              >
                Ocultar controles
              </button>
            </div>
          )}
        </aside>

        {atualComFoto ? (
          <div
            className={`${!selecionadaEfetiva ? "hidden @3xl/atd:flex" : "flex"} flex-1 min-h-0 flex-col`}
          >
            <ConversaPainel
              key={atualComFoto.chatid}
              conversa={atualComFoto}
              atendente={atendente}
              onEstadoMudou={onEstadoMudou}
              onLido={onLido}
              onBack={voltarParaLista}
            />
          </div>
        ) : (
          <section className="hidden @3xl/atd:flex min-h-0 flex-1 items-center justify-center rounded-lg bg-white dark:bg-slate-950 text-sm text-slate-400 dark:text-slate-500 ring-1 ring-slate-900/5 dark:ring-slate-100/10">
            Selecione uma conversa.
          </section>
        )}
      </div>
    </div>
  );
}

const ConversaItem = React.memo(
  function ConversaItem({
    conversa: c,
    ativa,
    foto,
    onSelect,
  }: {
    conversa: ConversaMesclada;
    ativa: boolean;
    foto: string | null | undefined;
    onSelect: (id: string) => void;
  }) {
    return (
      <button
        type="button"
        onClick={() => onSelect(c.chatid)}
        aria-current={ativa ? "true" : undefined}
        // Quem precisa de atendente fica vermelho mesmo quando é a conversa
        // aberta: o estado "ativa" não pode apagar o alerta.
        className={`mb-1 flex w-full items-start gap-3 rounded-2xl p-3 text-left transition-colors ${
          c.precisaAtendente
            ? ativa
              ? "bg-red-100 ring-1 ring-red-300 dark:bg-red-900/50 dark:ring-red-800"
              : "bg-red-50 ring-1 ring-red-200 hover:bg-red-100 dark:bg-red-950/40 dark:ring-red-900/60 dark:hover:bg-red-950/70"
            : ativa
              ? "bg-slate-100 dark:bg-slate-800"
              : "hover:bg-slate-50 dark:bg-slate-900"
        } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-slate-600 dark:focus-visible:ring-offset-slate-950`}
      >
        <Avatar nome={c.nome} url={c.avatar ?? foto} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
              {c.nome}
            </span>
            {c.naoLidas > 0 && (
              <span className="shrink-0 rounded-full bg-emerald-500 px-1.5 text-[10px] font-bold text-white">
                {c.naoLidas}
              </span>
            )}
          </div>
          <div className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500">
            <Clock className="size-3" />
            {formatDateTime(c.ultimaMensagemEm)}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {c.precisaAtendente && (
              <Badge tone="red">
                <AlertTriangle className="mr-1 size-2.5" /> Atendente solicitado
              </Badge>
            )}
            {!c.precisaAtendente && c.resolvedAt && (
              <Badge tone="emerald">
                <Check className="mr-1 size-2.5" /> Resolvido
              </Badge>
            )}
            <Badge tone={c.paused ? "amber" : "emerald"}>
              {c.paused ? "Pausado" : "Automático"}
            </Badge>
            {c.assumedBy && <Badge tone="blue">{c.assumedBy}</Badge>}
          </div>
        </div>
      </button>
    );
  },
  // O comparador precisa cobrir TUDO que o item pinta. `nome` e `avatar`
  // faltavam: o nome vem do WhatsApp e muda quando o contato é salvo na
  // agenda, e `avatar` é o que o item mostra quando existe (`c.avatar ?? foto`)
  // — sem ele, a foto que chega do servidor no meio da sessão ficava presa.
  (prev, next) => {
    return (
      prev.ativa === next.ativa &&
      prev.foto === next.foto &&
      prev.conversa.chatid === next.conversa.chatid &&
      prev.conversa.nome === next.conversa.nome &&
      prev.conversa.avatar === next.conversa.avatar &&
      prev.conversa.ultimaMensagemEm === next.conversa.ultimaMensagemEm &&
      prev.conversa.naoLidas === next.conversa.naoLidas &&
      prev.conversa.paused === next.conversa.paused &&
      prev.conversa.assumedBy === next.conversa.assumedBy &&
      prev.conversa.precisaAtendente === next.conversa.precisaAtendente
      && prev.conversa.resolvedAt === next.conversa.resolvedAt
    );
  }
);

const TONES = {
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-200/60",
  amber: "bg-amber-50 text-amber-700 ring-amber-200/60",
  blue: "bg-blue-50 text-blue-700 ring-blue-200/60",
  red: "bg-red-50 text-red-700 ring-red-200/60",
} as const;

function Badge({ tone, children }: { tone: keyof typeof TONES; children: React.ReactNode }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}
