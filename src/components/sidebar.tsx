"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { MessageSquare, Package, BookOpen, LogOut, Smartphone, Menu, X } from "lucide-react";

import { logoutAction } from "@/app/login/actions";
import { ContadorEscalacoes } from "@/components/escalacoes";
import { NAV } from "@/lib/nav";
import { ThemeToggle } from "@/components/theme-toggle";

const iconMap: Record<string, React.ReactNode> = {
  "/atendimento": <MessageSquare className="mr-3 size-5" />,
  "/produtos": <Package className="mr-3 size-5" />,
  "/conhecimento": <BookOpen className="mr-3 size-5" />,
  "/conexao": <Smartphone className="mr-3 size-5" />,
};

export function Sidebar({ userEmail }: { userEmail: string | null }) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <aside className="shrink-0 flex flex-col bg-white dark:bg-slate-950 border-b border-neutral-200/60 dark:border-slate-800 md:w-64 md:h-[100dvh] md:border-r md:border-b-0 md:justify-between">
      {/* Mobile Header / Desktop Logo Area */}
      <div className="flex items-center justify-between p-4 md:px-8 md:pt-8 md:pb-6">
        <Link href="/" className="flex items-center gap-2 text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          <span className="flex size-8 items-center justify-center rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 shadow-sm">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2L2 22h20L12 2z"/></svg>
          </span>
          <span className="hidden md:inline">Zelman System</span>
          <span className="md:hidden">Zelman</span>
        </Link>
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="md:hidden rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-900"
        >
          {isOpen ? <X className="size-6" /> : <Menu className="size-6" />}
        </button>
      </div>
      
      {/* Navigation Links */}
      <div className={`${isOpen ? "block" : "hidden"} md:block flex-1 overflow-y-auto`}>
        <div className="px-4 pb-2 md:px-6">
          <p className="mb-3 px-2 text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Menu Principal
          </p>
          <nav className="flex flex-col gap-1.5">
            {NAV.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              const icon = iconMap[item.href];
              
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center rounded-2xl px-4 py-3 text-sm font-medium transition-all duration-200 ${
                    active
                      ? "bg-slate-100/80 dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm ring-1 ring-slate-200/50 dark:ring-slate-800"
                      : "text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-slate-200"
                  }`}
                  onClick={() => setIsOpen(false)}
                >
                  {icon}
                  {item.label}
                  {item.href === "/atendimento" && <ContadorEscalacoes />}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>
      
      {/* Bottom Area (Theme, User, Logout) */}
      <div className={`${isOpen ? "block" : "hidden"} md:block p-4 md:p-6 md:pt-0`}>
        <div className="border-t border-slate-100 dark:border-slate-800/60 pt-4 md:pt-6 pb-4">
          <ThemeToggle />
        </div>
        <div>
          {userEmail && (
            <p className="truncate px-4 pb-2 text-xs text-slate-400 dark:text-slate-500" title={userEmail}>
              {userEmail}
            </p>
          )}
          <form action={logoutAction}>
            <button
              type="submit"
              className="flex w-full items-center rounded-2xl px-4 py-3 text-sm font-medium text-slate-500 dark:text-slate-400 transition-colors hover:bg-slate-50 dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-slate-200"
            >
              <LogOut className="mr-3 size-5" />
              Sair
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}
