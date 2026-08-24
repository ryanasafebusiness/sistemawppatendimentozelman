"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Primitivas no idioma do iOS, montadas sobre os tokens que já existem em
 * `globals.css` (apple-blue, carbon, frost, pebble, pill 980px).
 *
 * Os padrões vêm do catálogo do 21st.dev — o Segmented Control é um port do
 * `@ddoemonn/segmented-control`. O que veio de lá é a ESTRUTURA: papel de
 * radiogroup, tabindex móvel, navegação por setas e o truque das duas camadas
 * para o rótulo trocar de cor junto com o polegar.
 *
 * O que NÃO veio: `motion/react`. O original anima o polegar com spring, e
 * trazer a lib inteira (~34kB gz) por uma transição de 200ms não se paga num
 * painel que hoje roda com 9 dependências. Aqui é `transform` + `transition`
 * do CSS, que o compositor resolve na GPU igual.
 */

/* ------------------------------------------------------------------ *
 * Segmented Control
 * ------------------------------------------------------------------ */

export type SegmentedOption = {
  value: string;
  label: string;
  icon?: React.ReactNode;
  disabled?: boolean;
};

export function SegmentedControl({
  options,
  label,
  value,
  defaultValue,
  onValueChange,
  className = "",
}: {
  options: SegmentedOption[];
  /** Nome acessível do grupo. Obrigatório: um radiogroup sem nome não é anunciado. */
  label: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  className?: string;
}) {
  const count = Math.max(1, options.length);
  const template = `repeat(${count}, minmax(0, 1fr))`;

  const [internal, setInternal] = useState(
    () => defaultValue ?? options[0]?.value ?? "",
  );

  const controlado = value !== undefined;
  const atual = controlado ? value : internal;
  const achado = options.findIndex((o) => o.value === atual);
  const index = achado < 0 ? 0 : achado;

  const botoes = useRef<(HTMLButtonElement | null)[]>([]);

  // O original do 21st guarda `onValueChange` numa ref e a reatribui durante o
  // render, para o callback não mudar de identidade. Aqui isso é erro de lint
  // (`react-hooks/refs`) e, de todo jeito, seria otimização sem alvo: nenhum
  // dos callbacks abaixo é prop de componente memoizado — todos morrem em
  // handler de evento deste mesmo componente. Dependência normal, então.
  const selecionar = useCallback(
    (proximo: string) => {
      if (!controlado) setInternal(proximo);
      if (proximo !== atual) onValueChange?.(proximo);
    },
    [controlado, atual, onValueChange],
  );

  /** Próximo índice habilitado na direção `dir`, dando a volta. */
  const proximoAtivo = useCallback(
    (de: number, dir: number) => {
      let i = de;
      for (let k = 0; k < count; k++) {
        i = (i + dir + count) % count;
        if (!options[i]?.disabled) return i;
      }
      return de;
    },
    [count, options],
  );

  const ir = useCallback(
    (i: number) => {
      const opcao = options[i];
      if (!opcao || opcao.disabled) return;
      botoes.current[i]?.focus();
      selecionar(opcao.value);
    },
    [options, selecionar],
  );

  function onKeyDown(e: React.KeyboardEvent, i: number) {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      ir(proximoAtivo(i, 1));
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      ir(proximoAtivo(i, -1));
    } else if (e.key === "Home") {
      e.preventDefault();
      ir(proximoAtivo(count - 1, 1));
    } else if (e.key === "End") {
      e.preventDefault();
      ir(proximoAtivo(0, -1));
    }
  }

  const conteudo = (opcao: SegmentedOption) => (
    <>
      {opcao.icon}
      <span className="truncate">{opcao.label}</span>
    </>
  );

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`relative select-none rounded-full bg-pebble/60 p-[2px] dark:bg-slate-800/70 ${className}`}
    >
      <div className="relative grid" style={{ gridTemplateColumns: template }}>
        {/* Camada 1: os rótulos em repouso. `aria-hidden` porque quem carrega
            a semântica são os botões da camada 3 — sem isso o leitor de tela
            leria cada rótulo três vezes (repouso + máscara + botão). */}
        {options.map((opcao, i) => (
          <span
            key={opcao.value}
            aria-hidden
            className={`${SEG} pointer-events-none ${
              opcao.disabled
                ? "text-mist/60"
                : i === index
                  ? "text-transparent"
                  : "text-graphite dark:text-slate-300"
            }`}
          >
            {conteudo(opcao)}
          </span>
        ))}

        {/* Camada 2: o polegar. Dentro dele, a MESMA fileira de rótulos
            deslocada no sentido contrário — assim o texto selecionado é
            recortado pelo polegar e acompanha a animação em vez de piscar de
            uma cor para a outra no fim da transição. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 overflow-hidden rounded-full bg-white shadow-[0_3px_8px_rgba(0,0,0,0.12),0_1px_1px_rgba(0,0,0,0.04)] transition-transform duration-[250ms] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none dark:bg-slate-600"
          style={{
            width: `${100 / count}%`,
            transform: `translateX(${index * 100}%)`,
          }}
        >
          <div
            className="absolute inset-0 transition-transform duration-[250ms] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none"
            style={{ transform: `translateX(${index * -100}%)` }}
          >
            <div
              className="absolute inset-y-0 left-0 grid"
              style={{ width: `${count * 100}%`, gridTemplateColumns: template }}
            >
              {options.map((opcao) => (
                <span
                  key={opcao.value}
                  className={`${SEG} font-medium text-carbon dark:text-white`}
                >
                  {conteudo(opcao)}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Camada 3: os alvos reais. Um radiogroup tem UM ponto de parada no
            Tab — só o selecionado fica com tabindex 0, e as setas movem dentro
            (padrão APG para radio group).
            `rounded-full` porque `globals.css` força pill em todo <button>
            com !important; aqui não atrapalha, o botão é transparente. */}
        <div className="absolute inset-0 grid" style={{ gridTemplateColumns: template }}>
          {options.map((opcao, i) => (
            <button
              key={opcao.value}
              ref={(node) => {
                botoes.current[i] = node;
              }}
              type="button"
              role="radio"
              aria-checked={i === index}
              aria-disabled={opcao.disabled || undefined}
              tabIndex={i === index ? 0 : -1}
              onClick={() => !opcao.disabled && selecionar(opcao.value)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className="min-h-11 cursor-pointer rounded-full outline-none focus-visible:ring-2 focus-visible:ring-apple-blue/60 sm:min-h-0"
            >
              <span className="sr-only">{opcao.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * `min-h-11` (44px) só abaixo de `sm`, mesma regra do `Button` em ui.tsx: o
 * dedo precisa de 44px, o ponteiro não — e no desktop a altura do iOS (28px)
 * é o que faz o controle parecer nativo.
 */
const SEG =
  "flex min-h-11 items-center justify-center gap-1.5 px-3 py-[6px] text-center text-[13px] leading-[18px] tracking-[-0.01em] whitespace-nowrap sm:min-h-0";

/* ------------------------------------------------------------------ *
 * Bolha de mensagem (iMessage)
 * ------------------------------------------------------------------ */

/**
 * A "rabinha" da bolha do iMessage, desenhada em SVG.
 *
 * Não dá para fazer com `border-radius`: a curva do iOS é côncava de um lado
 * e convexa do outro. O caminho é espelhado no eixo X para o lado de quem
 * envia, e `fill="currentColor"` deixa a cor a cargo do pai — que é quem sabe
 * se a bolha é azul (minha) ou branca (do contato).
 */
function Rabinha({ lado }: { lado: "esquerda" | "direita" }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 8 13"
      width="8"
      height="13"
      className={`absolute bottom-0 ${
        lado === "direita" ? "-right-[7px]" : "-left-[7px] -scale-x-100"
      }`}
    >
      <path
        d="M0 0v7c0 3.3 2.2 5.4 5.4 6 .9.2 1.6-.4 1.9-1 .3-.7.1-1.5-.6-2C4.6 8.6 4 7.3 4 5.6V0H0z"
        fill="currentColor"
      />
    </svg>
  );
}

export function Bolha({
  minha,
  comRabinha = true,
  className = "",
  children,
}: {
  /** `true` = enviada pelo painel (azul, à direita). */
  minha: boolean;
  /** Só a última de uma sequência do mesmo autor leva rabinha, como no iOS. */
  comRabinha?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      // `min-w-0` porque a bolha é item de flex: `min-width:auto` resolve para
      // o min-content, que numa URL sem espaços é a URL inteira — e
      // min-content GANHA de `max-width`. O teto de 42rem (~75 caracteres) é
      // medida de leitura, senão num painel de 1200px a linha ia a 1020px.
      className={`relative min-w-0 max-w-[min(85%,42rem)] px-[14px] py-[7px] text-[15px] leading-[1.35] ${
        minha
          ? "rounded-[20px] bg-apple-blue text-white"
          : "rounded-[20px] bg-white text-carbon ring-1 ring-black/[0.04] dark:bg-slate-800 dark:text-slate-50 dark:ring-white/10"
      } ${className}`}
    >
      {children}
      {comRabinha && (
        <span
          className={
            minha
              ? "text-apple-blue"
              : "text-white dark:text-slate-800"
          }
        >
          <Rabinha lado={minha ? "direita" : "esquerda"} />
        </span>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Action Sheet
 * ------------------------------------------------------------------ */

const SELETOR_FOCAVEL =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

function focaveis(raiz: HTMLElement | null): HTMLElement[] {
  if (!raiz) return [];
  return Array.from(raiz.querySelectorAll<HTMLElement>(SELETOR_FOCAVEL)).filter(
    (el) => el.offsetParent !== null,
  );
}

export type AcaoSheet = {
  label: string;
  onSelect: () => void;
  /** Vermelho, para ações destrutivas — a convenção do iOS. */
  destrutiva?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
};

/**
 * O action sheet do iOS: sobe de baixo no celular, vira um cartão centralizado
 * no desktop (onde uma folha colada na base do monitor não faz sentido).
 *
 * O foco segue as mesmas regras do `Modal` de ui.tsx — leva para dentro ao
 * abrir, devolve para quem abriu ao fechar, Esc fecha e Tab circula (WCAG
 * 2.1.2). Não foi extraído para um helper compartilhado de propósito: o Modal
 * escolhe o primeiro focável NÃO-botão (para cair no campo de um formulário) e
 * aqui a folha é só botões.
 */
export function ActionSheet({
  title,
  description,
  acoes,
  cancelLabel = "Cancelar",
  onClose,
}: {
  title?: string;
  description?: string;
  acoes: AcaoSheet[];
  cancelLabel?: string;
  onClose: () => void;
}) {
  const painelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    focaveis(painelRef.current)[0]?.focus();
    return () => anterior?.focus?.();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      if (e.key !== "Tab") return;

      const lista = focaveis(painelRef.current);
      if (lista.length === 0) return;

      const primeiro = lista[0];
      const ultimo = lista[lista.length - 1];
      const ativo = document.activeElement;
      const dentro = painelRef.current?.contains(ativo ?? null) ?? false;

      if (e.shiftKey && (ativo === primeiro || !dentro)) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && (ativo === ultimo || !dentro)) {
        e.preventDefault();
        primeiro.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-2 sm:items-center sm:p-4"
      onClick={(e) => {
        // Só o clique no fundo fecha. Sem o teste, o clique que sobe de um
        // botão de dentro fecharia a folha antes da ação rodar.
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={painelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title ?? "Ações"}
        // `pb-[env(safe-area-inset-bottom)]`: no iPhone a barra de gestos come
        // os últimos ~34px, e sem isso o botão Cancelar fica embaixo dela.
        className="w-full max-w-md space-y-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:pb-2"
      >
        <div className="overflow-hidden rounded-[14px] bg-white/95 backdrop-blur-xl dark:bg-slate-900/95">
          {(title || description) && (
            <div className="border-b border-hairline/70 px-4 py-3 text-center dark:border-slate-700/70">
              {title && (
                <p className="text-[13px] font-semibold text-carbon dark:text-slate-100">
                  {title}
                </p>
              )}
              {description && (
                <p className="mt-1 text-[13px] leading-snug text-ash dark:text-slate-400">
                  {description}
                </p>
              )}
            </div>
          )}
          {acoes.map((acao) => (
            <button
              key={acao.label}
              type="button"
              disabled={acao.disabled}
              onClick={() => {
                acao.onSelect();
                onClose();
              }}
              // `!rounded-none` derruba o pill que `globals.css` força em todo
              // <button> com !important — numa pilha de linhas do iOS o
              // arredondado é do GRUPO, não de cada linha.
              className={`flex min-h-[56px] w-full items-center justify-center gap-2 border-b border-hairline/70 px-4 text-[17px] transition-colors last:border-b-0 hover:bg-frost disabled:opacity-40 dark:border-slate-700/70 dark:hover:bg-slate-800 !rounded-none ${
                acao.destrutiva
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-link-blue dark:text-signal-blue"
              }`}
            >
              {acao.icon}
              {acao.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="flex min-h-[56px] w-full items-center justify-center rounded-[14px] bg-white/95 text-[17px] font-semibold text-link-blue backdrop-blur-xl transition-colors hover:bg-frost dark:bg-slate-900/95 dark:text-signal-blue dark:hover:bg-slate-800 !rounded-[14px]"
        >
          {cancelLabel}
        </button>
      </div>
    </div>
  );
}
