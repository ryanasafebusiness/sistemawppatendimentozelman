"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LogOut, Menu, X } from "lucide-react";

import { logoutAction } from "@/app/login/actions";
import { ContadorEscalacoes } from "@/components/escalacoes";
import { NAV } from "@/lib/nav";

/** Navegação global plana: produto à esquerda, rotas ao centro e conta à direita. */
export function Sidebar({ userEmail }: { userEmail: string | null }) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [previousPathname, setPreviousPathname] = useState(pathname);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  if (previousPathname !== pathname) {
    setPreviousPathname(pathname);
    setIsOpen(false);
  }

  useEffect(() => {
    if (!isOpen) return;
    closeRef.current?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen]);

  return (
    <header className="relative z-50 shrink-0 border-b border-hairline bg-white">
      <div className="mx-auto flex h-12 w-full max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex min-h-11 shrink-0 items-center gap-2 text-sm font-semibold tracking-[-0.016em] text-carbon"
          aria-label="Zelman System — início"
        >
          <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2L2 22h20L12 2z" />
          </svg>
          <span className="hidden sm:inline">Zelman</span>
        </Link>

        <nav aria-label="Navegação principal" className="hidden min-w-0 items-center justify-center gap-1 lg:flex">
          {NAV.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative inline-flex min-h-9 items-center rounded-full px-3 text-xs font-normal tracking-[-0.022em] transition-colors ${
                  active ? "bg-apple-blue text-white" : "text-graphite hover:bg-frost hover:text-carbon"
                }`}
              >
                {item.label}
                {item.href === "/atendimento" && <ContadorEscalacoes variante="ponto" />}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          {userEmail && (
            <span className="hidden max-w-40 truncate text-xs text-ash xl:block" title={userEmail}>
              {userEmail}
            </span>
          )}
          <form action={logoutAction} className="hidden lg:block">
            <button
              type="submit"
              aria-label="Sair"
              title="Sair"
              className="inline-flex size-9 items-center justify-center text-ash transition-colors hover:bg-frost hover:text-carbon"
            >
              <LogOut className="size-4" />
            </button>
          </form>
          <button
            ref={triggerRef}
            type="button"
            onClick={() => setIsOpen(true)}
            aria-label="Abrir menu"
            aria-expanded={isOpen}
            aria-controls="menu-mobile"
            className="inline-flex size-11 items-center justify-center text-carbon hover:bg-frost lg:hidden"
          >
            <Menu className="size-5" />
          </button>
        </div>
      </div>

      {isOpen && (
        <>
          <button
            type="button"
            aria-label="Fechar menu"
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 z-40 h-auto w-auto rounded-none bg-black/25 lg:hidden"
          />
          <div
            id="menu-mobile"
            className="fixed inset-x-0 top-0 z-50 border-b border-hairline bg-white px-4 pb-6 pt-3 lg:hidden"
          >
            <div className="flex items-center justify-between border-b border-hairline pb-3">
              <span className="text-[21px] font-semibold tracking-[-0.005em] text-carbon">Zelman</span>
              <button
                ref={closeRef}
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Fechar menu"
                className="inline-flex size-11 items-center justify-center text-carbon hover:bg-frost"
              >
                <X className="size-5" />
              </button>
            </div>
            <nav aria-label="Navegação mobile" className="mt-3 grid gap-1">
              {NAV.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-11 items-center justify-between rounded-full px-4 text-sm ${
                      active ? "bg-apple-blue text-white" : "text-graphite hover:bg-frost"
                    }`}
                  >
                    {item.label}
                    {item.href === "/atendimento" && <ContadorEscalacoes variante="inline" />}
                  </Link>
                );
              })}
            </nav>
            <div className="mt-4 flex items-center justify-between border-t border-hairline pt-4">
              <span className="min-w-0 truncate text-xs text-ash">{userEmail}</span>
              <form action={logoutAction}>
                <button type="submit" className="inline-flex min-h-11 items-center gap-2 px-4 text-sm text-graphite hover:bg-frost">
                  <LogOut className="size-4" /> Sair
                </button>
              </form>
            </div>
          </div>
        </>
      )}
    </header>
  );
}
