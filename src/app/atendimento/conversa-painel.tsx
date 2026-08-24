"use client";

import {
  AlertTriangle,
  Bot,
  Check,
  ChevronUp,
  ArrowLeft,
  Loader2,
  Pause,
  Play,
  Send,
  UserCheck,
  UserPlus,
  UserX,
} from "lucide-react";
import Image from "next/image";
import React, { useEffect, useMemo, useRef, useState, useTransition } from "react";
import useSWR from "swr";

import { Avatar } from "@/components/avatar";
import { Bolha } from "@/components/ios";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui";
import type { ConversaMesclada } from "@/lib/data/atendimento";

import {
  carregarMensagensAction,
  carregarMidiasAction,
  chamarAtendenteAction,
  enviarMensagemAction,
  marcarLidoAction,
  resolverAtendenteAction,
  setAssumedByAction,
  togglePausedAction,
  type Mensagem,
} from "./actions";

const POLL_MS = 10_000;

/** Referência estável para o caso "SWR ainda não trouxe nada". */
const VAZIO: Mensagem[] = [];
const PAGINA = 60;

function idOtimista() {
  return `otimista-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const hora = new Intl.DateTimeFormat("pt-BR", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Sao_Paulo",
});
const diaLongo = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "long",
  year: "numeric",
  timeZone: "America/Sao_Paulo",
});
const diaCurto = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
});

/** "Hoje" / "Ontem" / data por extenso — para a régua entre os dias. */
function rotuloDoDia(iso: string): string {
  const d = new Date(iso);
  const hoje = new Date();
  const ontem = new Date(hoje);
  ontem.setDate(hoje.getDate() - 1);

  const chave = (x: Date) => diaCurto.format(x);
  if (chave(d) === chave(hoje)) return "Hoje";
  if (chave(d) === chave(ontem)) return "Ontem";
  return diaLongo.format(d);
}

// Os tipos vêm da UazAPI: ImageMessage, AudioMessage, DocumentMessage...
function ehImagem(m: Mensagem) {
  return /image|sticker/i.test(m.tipo);
}
function ehAudio(m: Mensagem) {
  return /audio|ptt/i.test(m.tipo);
}
function temMidia(m: Mensagem) {
  return ehImagem(m) || ehAudio(m);
}

/** Renderiza a mídia a partir da URL já resolvida em lote pelo pai. */
function Midia({ mensagem, url }: { mensagem: Mensagem; url: string | null | undefined }) {
  if (url === undefined) {
    return (
      <div className="mb-1 flex items-center gap-2 text-xs opacity-70">
        <Loader2 className="size-3 animate-spin" /> carregando mídia...
      </div>
    );
  }
  if (url === null) {
    return <p className="mb-1 text-xs italic opacity-70">[mídia indisponível]</p>;
  }
  if (ehAudio(mensagem)) {
    return <audio controls preload="none" src={url} className="mb-1 w-56 max-w-full" />;
  }
  return (
    <a href={url} target="_blank" rel="noreferrer" className="block max-w-full">
      <Image
        src={url}
        alt={mensagem.texto || "imagem"}
        width={800}
        height={800}
        // Sempre sem otimizar. A mídia vem do servidor UazAPI, que agora é
        // configurável na aba Conexão — e `images.remotePatterns` do
        // next.config é fixado em tempo de build. Otimizar exigiria conhecer o
        // host antes do deploy; apontar o painel para outro provedor voltaria
        // "hostname is not configured" em runtime, que nem aparece no build.
        // Servida direto do src, qualquer host funciona.
        unoptimized
        // `max-w-full` explícito: `w-auto` com `max-h-72` deixa a largura
        // livre numa imagem panorâmica, e depender só do `max-width:100%` do
        // preflight é frágil demais para o caso de estourar a bolha.
        className="mb-1 max-h-72 w-auto max-w-full rounded-xl object-contain"
      />
    </a>
  );
}

export const ConversaPainel = React.memo(function ConversaPainel({
  conversa,
  atendente,
  onEstadoMudou,
  onLido,
  onBack,
}: {
  conversa: ConversaMesclada;
  atendente: string;
  onEstadoMudou: (
    chatid: string,
    paused: boolean,
    assumedBy: string | null,
    precisaAtendente: boolean,
    resolvedAt: string | null,
  ) => void;
  onLido: (chatid: string) => void;
  onBack: () => void;
}) {
  const [limite, setLimite] = useState(PAGINA);
  const [texto, setTexto] = useState("");
  const [enviando, startEnvio] = useTransition();
  const [mudandoEstado, startEstado] = useTransition();
  const atendenteSolicitado = conversa.precisaAtendente;
  const atendenteResolvido = !conversa.precisaAtendente && Boolean(conversa.resolvedAt);
  const fim = useRef<HTMLDivElement>(null);
  const rolarAoFim = useRef(true);
  const toast = useToast();

  const { data, error: swrError, mutate, isLoading } = useSWR(
    conversa.chatid ? [conversa.chatid, limite] : null,
    async ([chatid, lim]) => {
      const r = await carregarMensagensAction(chatid, lim);
      if (!r.ok) throw new Error(r.error);
      return r;
    },
    { 
      refreshInterval: POLL_MS, 
      revalidateOnFocus: true,
      keepPreviousData: true 
    }
  );

  // `?? VAZIO` e não `?? []`: um literal novo a cada render invalidaria os
  // useMemo abaixo enquanto o SWR ainda não trouxe nada.
  const mensagensServidor = data?.mensagens ?? VAZIO;
  const temMais = data?.temMais ?? false;
  const erro = swrError ? String(swrError) : null;
  const carregando = isLoading;

  // id da mensagem -> URL. Sobrevive ao polling, então cada mídia só é
  // resolvida uma vez por sessão, não a cada 10 segundos.
  const [midias, setMidias] = useState<Record<string, string | null>>({});

  // Mensagens que o atendente acabou de mandar, mostradas na hora — o envio
  // de verdade (pausar + UazAPI) roda em segundo plano. Some assim que o
  // próximo `mutate()` trouxer a mensagem real do servidor.
  const [enviosOtimistas, setEnviosOtimistas] = useState<Mensagem[]>([]);

  // Some o otimista assim que a mensagem real (mesmo texto, enviada por mim) chegar do servidor.
  //
  // Os dois useMemo existem por identidade, não por custo de CPU: `mensagens`
  // é dependência de três effects abaixo. Como array literal, ele era novo a
  // cada render e fazia os três rodarem sempre — inclusive o do
  // `scrollIntoView`, que arrastava a conversa para o fim em todo render.
  const otimistasPendentes = useMemo(
    () => {
      const confirmadas = new Map<string, number>();

      for (const mensagem of mensagensServidor) {
        if (!mensagem.fromMe) continue;
        confirmadas.set(mensagem.texto, (confirmadas.get(mensagem.texto) ?? 0) + 1);
      }

      return enviosOtimistas.filter((otimista) => {
        const disponiveis = confirmadas.get(otimista.texto) ?? 0;
        if (disponiveis <= 0) return true;
        confirmadas.set(otimista.texto, disponiveis - 1);
        return false;
      });
    },
    [enviosOtimistas, mensagensServidor],
  );
  const mensagens = useMemo(
    () => [...mensagensServidor, ...otimistasPendentes],
    [mensagensServidor, otimistasPendentes],
  );

  // Conversa aberta: marca como lida.
  //
  // Não zera mais `midias`/`enviosOtimistas`/`limite` aqui: o pai monta este
  // componente com `key={chatid}` (ver conversations-table.tsx), então trocar
  // de conversa já remonta tudo do zero. Os setState eram redundantes e
  // rodavam um render extra a cada troca.
  useEffect(() => {
    rolarAoFim.current = true;
    onLido(conversa.chatid);
    marcarLidoAction(conversa.chatid);
  }, [conversa.chatid, onLido]);

  // Mensagem nova chegando com a conversa aberta também conta como lida
  const totalAnterior = useRef(0);
  useEffect(() => {
    if (mensagens.length > totalAnterior.current && totalAnterior.current > 0) {
      onLido(conversa.chatid);
      marcarLidoAction(conversa.chatid);
    }
    totalAnterior.current = mensagens.length;
  }, [mensagens.length, conversa.chatid, onLido]);

  useEffect(() => {
    // Não arrasta o usuário para baixo quando ele subiu para ler o histórico.
    // `precisaAtendente` entra nas deps porque o marcador de escalação é
    // renderizado no fim do fluxo: sem isso ele apareceria fora da área
    // visível quando a escalação chega com a conversa já aberta.
    if (rolarAoFim.current) fim.current?.scrollIntoView({ block: "end" });
  }, [mensagens, conversa.precisaAtendente]);

  // Resolve toda a mídia nova numa chamada só. Uma action por imagem seria
  // serializada pelo Next e ficaria lenta na proporção do número de imagens.
  useEffect(() => {
    const pendentes = mensagens
      .filter((m) => temMidia(m) && !(m.id in midias))
      .map((m) => m.id);
    if (pendentes.length === 0) return;

    let vivo = true;
    carregarMidiasAction(pendentes).then((r) => {
      if (!vivo) return;
      setMidias((prev) =>
        r.ok
          ? { ...prev, ...r.urls }
          : { ...prev, ...Object.fromEntries(pendentes.map((id) => [id, null])) },
      );
    });
    return () => {
      vivo = false;
    };
  }, [mensagens, midias]);

  function carregarMais() {
    const novo = limite + PAGINA;
    rolarAoFim.current = false;
    setLimite(novo);
  }

  function onScrollMensagens(e: React.UIEvent<HTMLDivElement>) {
    const alvo = e.currentTarget;
    const pertoDoFim = alvo.scrollHeight - alvo.scrollTop - alvo.clientHeight < 48;
    rolarAoFim.current = pertoDoFim;
  }

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    const corpo = texto.trim();
    if (!corpo) return;

    // Mostra a mensagem na hora — o envio de verdade (pausar + UazAPI) roda
    // em segundo plano, sem travar a tela esperando a rede.
    setTexto("");
    rolarAoFim.current = true;
    const otimistaId = idOtimista();

    setEnviosOtimistas((prev) => [
      ...prev,
      {
        id: otimistaId,
        fromMe: true,
        texto: corpo,
        tipo: "text",
        arquivo: null,
        em: new Date().toISOString(),
        autor: atendente.trim(),
      },
    ]);

    startEnvio(async () => {
      const r = await enviarMensagemAction(conversa.chatid, corpo, atendente);
      if (!r.ok) {
        toast.error(r.error);
        setEnviosOtimistas((prev) => prev.filter((m) => m.id !== otimistaId));
        return;
      }
      if (r.pausou && !conversa.paused) {
        onEstadoMudou(
          conversa.chatid,
          true,
          conversa.assumedBy ?? (atendente.trim() || null),
          conversa.precisaAtendente,
          conversa.resolvedAt,
        );
        toast.success("Bot pausado nesta conversa — você assumiu a resposta.");
      }
      await mutate();
    });
  }

  let diaAnterior: string | null = null;

  return (
    // `@container/painel`: o que dita o que cabe no cabeçalho e nas bolhas é a
    // largura DESTE painel, não a do viewport. Em uma coluna ele ocupa a área
    // toda; em duas colunas ele é a área menos 316px (lista + gap). Uma media
    // query não sabe distinguir os dois casos no mesmo viewport.
    <section className="@container/painel flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200/70 bg-white/60 ring-1 ring-slate-900/5 dark:border-slate-800 dark:bg-slate-950/60 dark:ring-slate-100/10">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100/80 bg-white/65 px-4 py-3 dark:border-slate-800/70 dark:bg-slate-950/50 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          {/* Some exatamente quando a lista passa a ficar sempre visível —
              mesmo limite (`@3xl/atd`) usado no `aside` da lista, senão
              existiria uma faixa sem lista e sem botão de voltar.
              `size-11` = 44px, o alvo de toque mínimo. */}
          <button
            type="button"
            onClick={onBack}
            className="@3xl/atd:hidden -ml-1 inline-flex size-11 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 bg-white/90 text-slate-500 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-2 dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-400 dark:hover:bg-slate-900 dark:focus-visible:ring-slate-600 dark:focus-visible:ring-offset-slate-950"
            aria-label="Voltar para a lista de conversas"
          >
            <ArrowLeft className="size-5" />
          </button>
          <Avatar nome={conversa.nome} url={conversa.avatar} className="size-11" />
          <div className="min-w-0">
            <div className="truncate text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              {conversa.nome}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                {conversa.telefone}
              </div>
              {atendenteResolvido && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:ring-emerald-900/60">
                  <Check className="size-3" />
                  Resolvido
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Rótulos só a partir de um painel de 42rem (672px).
            Conta: os três botões com texto somam 410px (`px-4` do Button = 32,
            ícone 16, `mr-2` 8, e os rótulos "Pausar" 48 / "Assumir" 56 /
            "Chamar atendente" 122) mais 16px de gaps. Com 12px de gap para a
            identidade e ~32px de padding do header, o cabeçalho só cabe em
            uma linha a partir de ~572px — e ainda deixaria 122px para avatar +
            nome. Em 672px sobram 210px, que é onde o nome para de virar
            reticências. Abaixo disso vira só ícone: 3 × 48px + 16 de gap =
            160px, que somados aos 112px de voltar + avatar cabem nos 296px
            úteis de um viewport de 360px. */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            className="h-10 rounded-2xl px-3.5"
            aria-label={conversa.paused ? "Retomar o bot" : "Pausar o bot"}
            title={conversa.paused ? "Retomar o bot" : "Pausar o bot"}
            disabled={mudandoEstado}
            onClick={() =>
              startEstado(async () => {
                const r = await togglePausedAction(conversa.chatid, !conversa.paused);
                if (!r.ok) return toast.error(r.error);
                onEstadoMudou(
                  conversa.chatid,
                  r.estado.paused,
                  r.estado.assumedBy,
                  r.estado.precisaAtendente,
                  r.estado.resolvedAt,
                );
                toast.success(r.estado.paused ? "Bot pausado." : "Bot retomado.");
              })
            }
          >
            {conversa.paused ? (
              <>
                <Play className="size-4 @2xl/painel:mr-2" />
                <span className="hidden @2xl/painel:inline">Retomar</span>
              </>
            ) : (
              <>
                <Pause className="size-4 @2xl/painel:mr-2" />
                <span className="hidden @2xl/painel:inline">Pausar</span>
              </>
            )}
          </Button>

          <Button
            className="h-10 rounded-2xl px-3.5"
            disabled={mudandoEstado || (!conversa.assumedBy && !atendente.trim())}
            aria-label={conversa.assumedBy ? "Devolver a conversa" : "Assumir a conversa"}
            title={
              !conversa.assumedBy && !atendente.trim()
                ? "Preencha o nome do atendente"
                : conversa.assumedBy
                  ? "Devolver a conversa"
                  : "Assumir a conversa"
            }
            onClick={() =>
              startEstado(async () => {
                const r = await setAssumedByAction(
                  conversa.chatid,
                  conversa.assumedBy ? null : atendente,
                );
                if (!r.ok) return toast.error(r.error);
                onEstadoMudou(
                  conversa.chatid,
                  r.estado.paused,
                  r.estado.assumedBy,
                  r.estado.precisaAtendente,
                  r.estado.resolvedAt,
                );
              })
            }
          >
            {conversa.assumedBy ? (
              <>
                <UserX className="size-4 @2xl/painel:mr-2" />
                <span className="hidden @2xl/painel:inline">Devolver</span>
              </>
            ) : (
              <>
                <UserCheck className="size-4 @2xl/painel:mr-2" />
                <span className="hidden @2xl/painel:inline">Assumir</span>
              </>
            )}
          </Button>

          <Button
            className={`h-10 rounded-2xl px-3.5 text-white ${
              atendenteSolicitado
                ? "bg-rose-600 hover:bg-rose-700"
                : "bg-slate-900 hover:bg-slate-800"
            }`}
            aria-label={
              atendenteSolicitado ? "Marcar como resolvido" : "Chamar um atendente"
            }
            title={atendenteSolicitado ? "Marcar como resolvido" : "Chamar um atendente"}
            disabled={mudandoEstado}
            onClick={() =>
              startEstado(async () => {
                const r = atendenteSolicitado
                  ? await resolverAtendenteAction(conversa.chatid)
                  : await chamarAtendenteAction(conversa.chatid);
                if (!r.ok) return toast.error(r.error);
                onEstadoMudou(
                  conversa.chatid,
                  r.estado.paused,
                  r.estado.assumedBy,
                  r.estado.precisaAtendente,
                  r.estado.resolvedAt,
                );
                toast.success(
                  atendenteSolicitado
                    ? "Chamado de atendente resolvido."
                    : "Atendente solicitado para esta conversa.",
                );
              })
            }
          >
            {atendenteSolicitado ? (
              <>
                <Check className="size-4 @2xl/painel:mr-2" />
                <span className="hidden @2xl/painel:inline">Marcar resolvido</span>
              </>
            ) : (
              <>
                <UserPlus className="size-4 @2xl/painel:mr-2" />
                <span className="hidden @2xl/painel:inline">Chamar atendente</span>
              </>
            )}
          </Button>
        </div>
      </header>

      {(conversa.precisaAtendente || conversa.resolvedAt) && (
        <div
          className={`flex items-center justify-between gap-3 border-b px-4 py-2.5 text-sm ${
            conversa.precisaAtendente
              ? "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/35 dark:text-rose-50"
              : "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/35 dark:text-emerald-50"
          }`}
        >
          <div className="flex min-w-0 items-center gap-2">
            {conversa.precisaAtendente ? (
              <AlertTriangle className="size-4 shrink-0" />
            ) : (
              <Check className="size-4 shrink-0" />
            )}
            <p className="min-w-0 text-pretty font-medium leading-snug">
              {conversa.precisaAtendente
                ? "Atendente solicitado. O bot foi pausado."
                : "Pedido de atendente resolvido. A conversa voltou ao fluxo normal."}
            </p>
          </div>
          <span
            className={`shrink-0 rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ring-inset ${
              conversa.precisaAtendente
                ? "ring-rose-200 dark:bg-slate-950/60 dark:ring-rose-900/60"
                : "ring-emerald-200 dark:bg-slate-950/60 dark:ring-emerald-900/60"
            }`}
          >
            {conversa.precisaAtendente ? "Em aberto" : "Resolvido"}
          </span>
        </div>
      )}

      {!conversa.paused && (
        <div className="flex items-center gap-2 border-b border-slate-200/70 bg-slate-50 px-4 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300">
          <Bot className="size-4 shrink-0" />
          O bot está respondendo esta conversa. Ao enviar daqui, ele é pausado
          automaticamente.
        </div>
      )}

      {/* `role="log"` é o papel canônico de um histórico de conversa: o leitor
          de tela anuncia só o que chega depois, sem reler o histórico. */}
      <div
        role="log"
        aria-label={`Mensagens da conversa com ${conversa.nome}`}
        // `space-y-[2px]`: o espaçamento entre bolhas do MESMO bloco. A folga
        // entre blocos vem do `pt-2` que cada início de sequência aplica —
        // separar por autor é o que dá o ritmo do iMessage.
        className="min-h-0 flex-1 space-y-[2px] overflow-y-auto bg-frost p-4 dark:bg-slate-900/50"
        onScroll={onScrollMensagens}
        aria-busy={carregando}
      >
        {temMais && !carregando && (
          <div className="flex justify-center pb-2">
            <button
              type="button"
              onClick={carregarMais}
              // `min-h-11` = 44px de alvo de toque; com `py-1.5 text-xs` dava 28px.
              className="flex min-h-11 items-center gap-1.5 rounded-full bg-white dark:bg-slate-950 px-4 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 dark:text-slate-500 ring-1 ring-slate-900/5 dark:ring-slate-100/10 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 dark:hover:bg-slate-900"
            >
              <ChevronUp className="size-3.5" /> Carregar mensagens anteriores
            </button>
          </div>
        )}

        {carregando && (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-400 dark:text-slate-500">
            <Loader2 className="size-4 animate-spin" /> Carregando mensagens...
          </div>
        )}

        {erro && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
            <p>{erro}</p>
            <button
              type="button"
              onClick={() => void mutate()}
              className="mt-3 inline-flex items-center rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 focus-visible:ring-offset-red-50"
            >
              Tentar novamente
            </button>
          </div>
        )}

        {!carregando && !erro && mensagens.length === 0 && (
          <p className="py-10 text-center text-sm text-slate-400 dark:text-slate-500">
            Nenhuma mensagem nesta conversa.
          </p>
        )}

        {mensagens.map((m, i) => {
          const dia = rotuloDoDia(m.em);
          const novaData = dia !== diaAnterior;
          diaAnterior = dia;

          // Agrupamento do iMessage: mensagens seguidas do mesmo autor viram
          // um bloco colado, e só a ÚLTIMA leva rabinha. A régua de data
          // quebra a sequência — duas mensagens minhas separadas por "Ontem"
          // não são o mesmo bloco.
          const proxima = mensagens[i + 1];
          const anterior = mensagens[i - 1];
          const fechaSequencia =
            !proxima ||
            proxima.fromMe !== m.fromMe ||
            rotuloDoDia(proxima.em) !== dia;
          const abreSequencia = novaData || !anterior || anterior.fromMe !== m.fromMe;

          return (
            <div key={m.id} className={abreSequencia && !novaData ? "pt-2" : undefined}>
              {novaData && (
                <div className="my-3 flex justify-center">
                  <span className="rounded-full bg-white dark:bg-slate-950 px-3 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 dark:text-slate-500 ring-1 ring-slate-900/5 dark:ring-slate-100/10">
                    {dia}
                  </span>
                </div>
              )}

              <div className={`flex ${m.fromMe ? "justify-end" : "justify-start"}`}>
                <Bolha minha={m.fromMe} comRabinha={fechaSequencia}>
                  {temMidia(m) && (
                    <Midia mensagem={m} url={m.arquivo ?? midias[m.id]} />
                  )}

                  {m.texto ? (
                    // `wrap-anywhere` (overflow-wrap: anywhere) e não
                    // `break-words`: só o primeiro reduz o min-content da
                    // caixa, que é o que segura o estouro dentro de um flex.
                    <p className="wrap-anywhere whitespace-pre-wrap">{m.texto}</p>
                  ) : (
                    !temMidia(m) && (
                      <p className="italic opacity-70">[{m.tipo || "mídia"}]</p>
                    )
                  )}

                  {m.arquivo && !temMidia(m) && (
                    <a
                      href={m.arquivo}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 block wrap-anywhere text-xs underline opacity-80"
                    >
                      abrir anexo
                    </a>
                  )}

                  {/* A hora só na última da sequência, como no iOS: repetir o
                      horário em cada bolha de um bloco de cinco polui e não
                      informa nada — elas chegaram no mesmo minuto. */}
                  {fechaSequencia && (
                    <div
                      className={`mt-0.5 text-right text-[10px] ${
                        m.fromMe ? "text-white/60" : "text-mist dark:text-slate-400"
                      }`}
                    >
                      {hora.format(new Date(m.em))}
                    </div>
                  )}
                </Bolha>
              </div>
            </div>
          );
        })}
        {/* Marcador no PRÓPRIO fluxo da conversa, depois da última mensagem.
            A faixa no topo some de vista assim que o histórico é longo; aqui
            fica onde o olho já está — e é para onde o scroll automático leva. */}
        {conversa.precisaAtendente && (
          <div className="py-3">
            <div className="mx-auto max-w-md rounded-2xl border border-rose-200 bg-white p-4 dark:border-rose-900/60 dark:bg-slate-950/80">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-rose-600 text-white">
                  <AlertTriangle className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    A Layla pediu um atendente humano
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 text-wrap">
                    O bot foi pausado. Responda por aqui e finalize com “Marcar resolvido”
                    quando o caso terminar.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
        <div ref={fim} />
      </div>

      {/* `pb-[env(safe-area-inset-bottom)]`: no iPhone em pé a barra de gestos
          cobre os últimos ~34px, e sem isso o botão de enviar fica debaixo
          dela. `max(...)` mantém os 12px normais onde a barra não existe. */}
      <form
        onSubmit={enviar}
        className="flex items-end gap-2 border-t border-hairline/60 bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-800/60 dark:bg-slate-950"
      >
        <label htmlFor="mensagem" className="sr-only">
          Escreva uma mensagem
        </label>
        <textarea
          id="mensagem"
          rows={1}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              enviar(e);
            }
          }}
          placeholder="Escreva uma mensagem..."
          aria-label="Escreva uma mensagem"
          // 44px (não 42) para bater o alvo de toque mínimo, e `min-w-0` para
          // o textarea poder encolher: em 360px sobram 304px úteis (328 do
          // conteúdo menos os 24 do `p-3`), 44 do botão e 8 do gap deixam
          // 252px para ele.
          // `text-base` (16px) e não `text-sm`: abaixo de 16px o Safari do
          // iPhone dá zoom automático ao focar o campo e deixa o painel
          // deslocado, sem jeito de voltar — mesma razão do `inputClass` em
          // ui.tsx. `rounded-[22px]` é a pílula do compositor do iMessage:
          // metade da altura mínima de 44px.
          className="max-h-32 min-h-11 min-w-0 flex-1 resize-y rounded-[22px] border border-hairline bg-frost px-4 py-2.5 text-base outline-none transition-colors placeholder:text-mist focus:border-apple-blue focus:bg-white focus:ring-2 focus:ring-apple-blue/20 dark:border-slate-800 dark:bg-slate-900/50 dark:focus:bg-slate-950 sm:text-sm"
        />
        <button
          type="submit"
          disabled={!texto.trim()}
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-apple-blue text-white transition-[filter] hover:brightness-[0.94] disabled:cursor-not-allowed disabled:bg-pebble disabled:text-ash focus-visible:outline-none"
          aria-label="Enviar"
        >
          {enviando ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Send className="size-4" />
          )}
        </button>
      </form>
    </section>
  );
}, (prev, next) => {
  // `avatar` e `nome` entram porque o cabeçalho pinta os dois. Sem `avatar`,
  // a foto que o pai resolve em segundo plano (`carregarFotosAction`) chegava
  // como prop nova e este comparador a descartava — o cabeçalho ficava preso
  // na inicial para sempre.
  return (
    prev.conversa.chatid === next.conversa.chatid &&
    prev.conversa.nome === next.conversa.nome &&
    prev.conversa.avatar === next.conversa.avatar &&
    prev.conversa.ultimaMensagemEm === next.conversa.ultimaMensagemEm &&
    prev.conversa.naoLidas === next.conversa.naoLidas &&
    prev.conversa.paused === next.conversa.paused &&
    prev.conversa.assumedBy === next.conversa.assumedBy &&
    prev.conversa.precisaAtendente === next.conversa.precisaAtendente &&
    prev.conversa.resolvedAt === next.conversa.resolvedAt &&
    prev.atendente === next.atendente
  );
});
