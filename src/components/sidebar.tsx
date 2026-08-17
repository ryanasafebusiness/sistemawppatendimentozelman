"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  ReceiptText,
  Settings,
  Smartphone,
  X,
} from "lucide-react";

import { logoutAction } from "@/app/login/actions";
import { ContadorEscalacoes } from "@/components/escalacoes";
import { NAV } from "@/lib/nav";
import { ThemeToggle } from "@/components/theme-toggle";

const iconMap: Record<string, React.ReactNode> = {
  "/atendimento": <MessageSquare className="size-5" />,
  "/pedidos": <ReceiptText className="size-5" />,
  "/produtos": <Package className="size-5" />,
  "/conhecimento": <BookOpen className="size-5" />,
  "/conexao": <Smartphone className="size-5" />,
  // Sem este ícone, "Configurações" virava um item invisível na faixa 768-1023,
  // onde a sidebar é um trilho só de ícones.
  "/configuracoes": <Settings className="size-5" />,
};

/**
 * Sidebar em três regimes, decididos por largura de viewport:
 *
 * - `< md` (0-767): gaveta sobreposta. Não ocupa largura nenhuma do layout,
 *   então o conteúdo fica com `viewport - 32` (o `p-4` do `main`).
 * - `md` (768-1023): trilho fixo de 76px, só ícones. Antes a sidebar já abria
 *   em 320px aqui, mas o conteúdo das páginas só vira duas colunas em 1024px:
 *   sobravam 768 - 320 - 64 = 384px para uma tela ainda em modo celular. Com o
 *   trilho sobram 768 - 76 - 48 = 644px.
 * - `>= lg` (1024+): 320px, o desenho completo. O usuário ainda pode colapsar
 *   para 76px, e a preferência persiste.
 */
export function Sidebar({ userEmail }: { userEmail: string | null }) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("zelmansystem:sidebar-collapsed") === "1";
  });

  const gatilhoRef = useRef<HTMLButtonElement>(null);
  const fecharRef = useRef<HTMLButtonElement>(null);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem("zelmansystem:sidebar-collapsed", next ? "1" : "0");
      return next;
    });
  }

  // Fecha a gaveta em qualquer troca de rota, inclusive no botão voltar do
  // navegador — o `onClick` dos links sozinho não cobre esse caso. Ajuste
  // durante o render, e não num efeito: assim o painel nunca chega a pintar
  // aberto na rota nova (e o React Compiler reclama de setState em efeito).
  const [rotaAnterior, setRotaAnterior] = useState(pathname);
  if (rotaAnterior !== pathname) {
    setRotaAnterior(pathname);
    setIsOpen(false);
  }

  // Esc fecha a gaveta e devolve o foco ao hambúrguer. Sem isso o foco fica
  // preso num painel invisível depois de fechar.
  useEffect(() => {
    if (!isOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setIsOpen(false);
        gatilhoRef.current?.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen]);

  // Ao abrir, joga o foco para dentro da gaveta.
  useEffect(() => {
    if (isOpen) fecharRef.current?.focus();
  }, [isOpen]);

  // Visibilidade dos rótulos. Strings literais inteiras: o Tailwind lê o
  // código-fonte, então classe montada por concatenação não seria gerada.
  const rotulos = collapsed ? "md:hidden" : "md:hidden lg:block";
  const rotulosFlex = collapsed ? "flex md:hidden" : "flex md:hidden lg:flex";
  // O inverso: variantes só-ícone, para o trilho.
  const soIcone = collapsed ? "hidden md:flex" : "hidden md:flex lg:hidden";
  // Rótulos do menu somem da tela no trilho, mas NÃO da árvore de
  // acessibilidade: com `hidden` os links ficariam sem nome nenhum entre 768 e
  // 1023px (só um ícone SVG). `sr-only` esconde só visualmente.
  const rotulosSr = collapsed ? "md:sr-only" : "md:sr-only lg:not-sr-only";

  return (
    <>
      {/* Barra superior do mobile. Fica em fluxo (empurra o conteúdo para
          baixo uma vez só); a gaveta em si é sobreposta. */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-800 bg-slate-950 px-4 py-3 text-slate-100 md:hidden">
        <Link href="/" className="flex items-center gap-3" title="Painel inicial">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-400 text-slate-950">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2L2 22h20L12 2z" />
            </svg>
          </span>
          <span className="text-[0.7rem] font-semibold uppercase tracking-[0.28em] text-emerald-300/80">
            Zelman System
          </span>
        </Link>
        <button
          ref={gatilhoRef}
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Abrir menu"
          aria-expanded={isOpen}
          aria-controls="menu-lateral"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-slate-200 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
        >
          <Menu className="size-5" />
        </button>
      </header>

      {/* Fundo escuro: fecha ao tocar fora, e deixa claro que é sobreposição. */}
      {isOpen && (
        <div
          onClick={() => setIsOpen(false)}
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-slate-950/70 md:hidden"
        />
      )}

      <aside
        id="menu-lateral"
        aria-label="Navegação principal"
        className={`fixed inset-y-0 left-0 z-50 flex w-[min(20rem,85vw)] shrink-0 flex-col overflow-hidden bg-slate-950 text-slate-100 shadow-2xl transition-transform duration-200 ease-out md:static md:z-auto md:h-[100dvh] md:w-[4.75rem] md:translate-x-0 md:visible md:border-r md:border-slate-800 md:shadow-none ${
          isOpen ? "translate-x-0 visible" : "invisible -translate-x-full"
        } ${collapsed ? "lg:w-[4.75rem]" : "lg:w-80"}`}
      >
        <div className={`shrink-0 border-b border-white/10 px-4 py-5 md:px-3 ${collapsed ? "" : "lg:px-6"}`}>
          {/*
            No trilho sobram 76 - 24 (px-3) = 52px de largura. Logo (44) e
            botão de recolher (40) lado a lado dariam 44 + 8 + 40 = 92px, que
            não cabe — então, quando recolhido, os dois empilham na vertical.
          */}
          <div
            className={`flex items-start justify-between gap-4 md:justify-center ${
              collapsed ? "lg:flex-col lg:items-center lg:gap-2" : "lg:justify-between"
            }`}
          >
            <Link
              href="/"
              className={`group flex items-center gap-3 text-left md:gap-0 ${collapsed ? "" : "lg:gap-3"}`}
              title="Painel inicial"
            >
              <span className="relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-emerald-400 text-slate-950">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 2L2 22h20L12 2z" />
                </svg>
              </span>
              <span className={rotulos}>
                <span className="block text-[0.7rem] font-semibold uppercase tracking-[0.28em] text-emerald-300/80">
                  Zelman System
                </span>
                <span className="mt-1 block text-lg font-semibold tracking-tight text-white">
                  Atendimento
                </span>
              </span>
            </Link>

            {/* Vazio entre 768 e 1023 (recolher só existe em lg, fechar só
                abaixo de md). Sem o `md:hidden` o container continuaria
                gerando o `gap-4` do pai e descentralizaria o logo no trilho. */}
            <div className="flex shrink-0 items-center gap-2 md:hidden lg:flex">
              {/* Colapsar só existe a partir de lg: entre 768 e 1023 a sidebar
                  já é o trilho, não há segundo estado para alternar. */}
              <button
                type="button"
                onClick={toggleCollapsed}
                className="hidden size-10 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-slate-200 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 lg:inline-flex"
                aria-label={collapsed ? "Expandir menu lateral" : "Recolher menu lateral"}
                title={collapsed ? "Expandir" : "Recolher"}
              >
                {collapsed ? <ChevronRight className="size-5" /> : <ChevronLeft className="size-5" />}
              </button>
              <button
                ref={fecharRef}
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Fechar menu"
                className="inline-flex size-11 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-slate-200 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 md:hidden"
              >
                <X className="size-5" />
              </button>
            </div>
          </div>
        </div>

        <div className={`min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-2 ${collapsed ? "" : "lg:px-5"}`}>
          <nav className="flex flex-col gap-1">
            {NAV.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              const icon = iconMap[item.href];

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  title={item.label}
                  className={`group flex items-center rounded-2xl px-4 py-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 md:justify-center md:px-0 ${
                    active
                      ? "bg-white text-slate-950 ring-1 ring-white/70"
                      : "text-slate-300 hover:bg-white/5 hover:text-white"
                  } ${collapsed ? "" : "lg:justify-start lg:px-4"}`}
                  onClick={() => setIsOpen(false)}
                >
                  {/* `relative` para ancorar o ponto de escalações no trilho. */}
                  <span
                    className={`relative flex shrink-0 items-center justify-center transition-transform ${
                      active ? "text-emerald-500" : "text-slate-400 group-hover:text-slate-200"
                    } mr-3 md:mr-0 ${collapsed ? "" : "lg:mr-3"}`}
                  >
                    {icon}
                    {item.href === "/atendimento" && (
                      <ContadorEscalacoes variante="ponto" className={soIcone} />
                    )}
                  </span>
                  <span className={`min-w-0 flex-1 truncate ${rotulosSr}`}>{item.label}</span>
                  {item.href === "/atendimento" && (
                    <ContadorEscalacoes variante="inline" className={rotulosFlex} />
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className={`shrink-0 px-4 pb-4 md:px-2 md:pb-3 ${collapsed ? "" : "lg:px-5 lg:pb-5"}`}>
          <div className="space-y-2">
            {/* Sempre visível, inclusive no trilho: escondê-lo deixaria quem
                está entre 768 e 1023px sem nenhuma forma de trocar o tema. Na
                pílula de 60px (76 do trilho - 16 do px-2) cada metade fica com
                30px de largura por 36 de altura — acima do mínimo de 24. */}
            <ThemeToggle />
            {userEmail && (
              <p className={`truncate text-xs text-slate-400 ${rotulos}`} title={userEmail}>
                {userEmail}
              </p>
            )}
            <form action={logoutAction}>
              <button
                type="submit"
                title="Sair"
                // O rótulo some no trilho, então o nome acessível precisa vir
                // do aria-label — senão o botão fica sem nome entre 768 e 1023.
                aria-label="Sair"
                className={`flex w-full items-center rounded-2xl px-4 py-3 text-sm font-medium text-slate-300 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 md:justify-center md:px-0 ${
                  collapsed ? "" : "lg:justify-start lg:px-4"
                }`}
              >
                <LogOut
                  className={`size-5 shrink-0 mr-3 md:mr-0 ${collapsed ? "" : "lg:mr-3"}`}
                />
                <span className={rotulos}>Sair</span>
              </button>
            </form>
          </div>
        </div>
      </aside>
    </>
  );
}
