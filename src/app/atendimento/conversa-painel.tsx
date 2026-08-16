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
        className="mb-1 max-h-72 w-auto rounded-xl object-contain"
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
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200/70 bg-white/60 ring-1 ring-slate-900/5 dark:border-slate-800 dark:bg-slate-950/60 dark:ring-slate-100/10">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100/80 bg-white/65 px-4 py-3 backdrop-blur dark:border-slate-800/70 dark:bg-slate-950/50 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="lg:hidden -ml-1 inline-flex size-10 items-center justify-center rounded-2xl border border-slate-200/80 bg-white/90 text-slate-500 shadow-sm transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-400 dark:hover:bg-slate-900"
            aria-label="Voltar"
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

        <div className="flex flex-wrap items-center gap-2">
          <Button
            className="h-10 rounded-2xl px-3.5"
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
                <Play className="mr-2 size-4" /> Retomar
              </>
            ) : (
              <>
                <Pause className="mr-2 size-4" /> Pausar
              </>
            )}
          </Button>

          <Button
            variant="primary"
            className="h-10 rounded-2xl px-3.5"
            disabled={mudandoEstado || (!conversa.assumedBy && !atendente.trim())}
            title={
              !conversa.assumedBy && !atendente.trim()
                ? "Preencha o nome do atendente"
                : undefined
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
                <UserX className="mr-2 size-4" /> Devolver
              </>
            ) : (
              <>
                <UserCheck className="mr-2 size-4" /> Assumir
              </>
            )}
          </Button>

          <Button
            variant="primary"
            className={`h-10 rounded-2xl px-3.5 text-white ${
              atendenteSolicitado
                ? "bg-rose-600 hover:bg-rose-700"
                : "bg-slate-900 hover:bg-slate-800"
            }`}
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
                <Check className="mr-2 size-4" /> Marcar resolvido
              </>
            ) : (
              <>
                <UserPlus className="mr-2 size-4" /> Chamar atendente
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

      <div
        className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-slate-50 dark:bg-slate-900/50 p-4"
        onScroll={onScrollMensagens}
        aria-busy={carregando}
      >
        {temMais && !carregando && (
          <div className="flex justify-center pb-2">
            <button
              type="button"
              onClick={carregarMais}
              className="flex items-center gap-1.5 rounded-full bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 dark:text-slate-500 shadow-sm ring-1 ring-slate-900/5 dark:ring-slate-100/10 hover:bg-slate-50 dark:bg-slate-900"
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

        {mensagens.map((m) => {
          const dia = rotuloDoDia(m.em);
          const novaData = dia !== diaAnterior;
          diaAnterior = dia;

          return (
            <div key={m.id}>
              {novaData && (
                <div className="my-3 flex justify-center">
                  <span className="rounded-full bg-white dark:bg-slate-950 px-3 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 dark:text-slate-500 shadow-sm ring-1 ring-slate-900/5 dark:ring-slate-100/10">
                    {dia}
                  </span>
                </div>
              )}

              <div className={`flex ${m.fromMe ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm shadow-sm ${
                    m.fromMe
                      ? "rounded-br-md bg-slate-900 text-white"
                      : "rounded-bl-md bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 ring-1 ring-slate-900/5 dark:ring-slate-100/10"
                  }`}
                >
                  {temMidia(m) && (
                    <Midia mensagem={m} url={m.arquivo ?? midias[m.id]} />
                  )}

                  {m.texto ? (
                    <p className="break-words whitespace-pre-wrap">{m.texto}</p>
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
                      className="mt-1 block text-xs underline opacity-80"
                    >
                      abrir anexo
                    </a>
                  )}

                  <div
                    className={`mt-1 text-right text-[10px] ${
                      m.fromMe ? "text-white/50" : "text-slate-400 dark:text-slate-500"
                    }`}
                  >
                    {hora.format(new Date(m.em))}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
        {/* Marcador no PRÓPRIO fluxo da conversa, depois da última mensagem.
            A faixa no topo some de vista assim que o histórico é longo; aqui
            fica onde o olho já está — e é para onde o scroll automático leva. */}
        {conversa.precisaAtendente && (
          <div className="py-3">
            <div className="mx-auto max-w-md rounded-2xl border border-rose-200 bg-white p-4 shadow-sm dark:border-rose-900/60 dark:bg-slate-950/80">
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

      <form onSubmit={enviar} className="flex items-end gap-2 border-t border-slate-100 dark:border-slate-800/60 p-3">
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
          className="max-h-32 min-h-[42px] flex-1 resize-y rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 px-4 py-2.5 text-sm outline-none transition-colors focus:border-slate-400 focus:bg-white dark:focus:bg-slate-950 focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-slate-600 dark:focus-visible:ring-offset-slate-950"
        />
        <button
          type="submit"
          disabled={!texto.trim()}
          className="flex size-[42px] shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-slate-600 dark:focus-visible:ring-offset-slate-950"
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
  return (
    prev.conversa.chatid === next.conversa.chatid &&
    prev.conversa.ultimaMensagemEm === next.conversa.ultimaMensagemEm &&
    prev.conversa.naoLidas === next.conversa.naoLidas &&
    prev.conversa.paused === next.conversa.paused &&
    prev.conversa.assumedBy === next.conversa.assumedBy &&
    prev.atendente === next.atendente
  );
});
