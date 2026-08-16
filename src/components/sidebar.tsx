"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  ReceiptText,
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
};

export function Sidebar({ userEmail }: { userEmail: string | null }) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("zelmansystem:sidebar-collapsed") === "1";
  });

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem("zelmansystem:sidebar-collapsed", next ? "1" : "0");
      return next;
    });
  }

  return (
    <aside
      className={`flex shrink-0 flex-col border-b border-slate-200/70 bg-slate-950 text-slate-100 md:h-[100dvh] md:border-b-0 md:border-r md:border-slate-800 ${
        collapsed ? "md:w-[4.75rem]" : "md:w-80"
      }`}
    >
      <div className={`border-b border-white/10 px-4 py-5 ${collapsed ? "md:px-3" : "md:px-6"}`}>
        <div className="flex items-start justify-between gap-4">
          <Link
            href="/"
            className={`group flex items-center text-left ${collapsed ? "gap-0 md:gap-0" : "gap-3"}`}
            title="Painel inicial"
          >
            <span className="relative flex size-11 items-center justify-center overflow-hidden rounded-2xl bg-emerald-400 text-slate-950">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2L2 22h20L12 2z" />
              </svg>
            </span>
            {!collapsed && (
              <span>
                <span className="block text-[0.7rem] font-semibold uppercase tracking-[0.28em] text-emerald-300/80">
                  Zelman System
                </span>
                <span className="mt-1 block text-lg font-semibold tracking-tight text-white">
                  Atendimento
                </span>
              </span>
            )}
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleCollapsed}
              className="hidden md:inline-flex size-10 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-slate-200 transition-colors hover:bg-white/10"
              aria-label={collapsed ? "Expandir sidebar" : "Colapsar sidebar"}
              title={collapsed ? "Expandir" : "Colapsar"}
            >
              {collapsed ? <ChevronRight className="size-5" /> : <ChevronLeft className="size-5" />}
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(!isOpen)}
              className="inline-flex size-11 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-slate-200 transition-colors hover:bg-white/10 md:hidden"
              aria-label={isOpen ? "Fechar menu" : "Abrir menu"}
            >
              {isOpen ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </div>
      </div>

      <div className={`${isOpen ? "block" : "hidden"} md:block flex-1 overflow-y-auto px-4 py-4 ${collapsed ? "md:px-2" : "md:px-5"}`}>
        <nav className="flex flex-col gap-1">
          {NAV.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const icon = iconMap[item.href];

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                title={collapsed ? item.label : undefined}
                className={`group flex items-center rounded-2xl text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 ${
                  active
                    ? "bg-white text-slate-950 ring-1 ring-white/70"
                    : "text-slate-300 hover:bg-white/5 hover:text-white"
                } ${collapsed ? "justify-center px-3 py-3 md:px-0" : "px-4 py-3"}`}
                onClick={() => setIsOpen(false)}
              >
                <span className={`transition-transform ${active ? "text-emerald-500" : "text-slate-400 group-hover:text-slate-200"} ${collapsed ? "" : "mr-3"}`}>
                  {icon}
                </span>
                {!collapsed && <span className="flex-1">{item.label}</span>}
                {!collapsed && item.href === "/atendimento" && <ContadorEscalacoes />}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className={`${isOpen ? "block" : "hidden"} md:block px-4 pb-4 ${collapsed ? "md:px-2" : "md:px-5"} md:pb-5`}>
        <div className="space-y-2">
          {!collapsed && <ThemeToggle />}
          {!collapsed && userEmail && (
            <p className="truncate text-xs text-slate-400" title={userEmail}>
              {userEmail}
            </p>
          )}
          {!collapsed ? (
            <form action={logoutAction}>
              <button
                type="submit"
                className="flex w-full items-center rounded-2xl px-4 py-3 text-sm font-medium text-slate-300 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
              >
                <LogOut className="mr-3 size-5" />
                Sair
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={toggleCollapsed}
              className="flex w-full items-center justify-center rounded-2xl px-3 py-3 text-slate-300 transition-colors hover:bg-white/5 hover:text-white md:hidden"
              aria-label="Expandir sidebar"
            >
              <ChevronRight className="size-5" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
