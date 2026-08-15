"use client";

import { usePathname } from "next/navigation";

import { BannerEscalacoes, EscalacoesProvider } from "@/components/escalacoes";
import { Sidebar } from "@/components/sidebar";

/** O login é tela cheia, sem sidebar; o resto do painel usa o shell normal. */
export function Shell({
  children,
  userEmail,
}: {
  children: React.ReactNode;
  userEmail: string | null;
}) {
  const pathname = usePathname();

  if (pathname === "/login" || pathname.startsWith("/login/")) {
    return <>{children}</>;
  }

  // O provider envolve sidebar e conteúdo: os dois leem a mesma contagem, de
  // um polling só. O banner fica dentro da coluna do conteúdo, acima do
  // `main`, para não empurrar a sidebar para baixo.
  return (
    <EscalacoesProvider>
      <div className="flex h-[100dvh] w-full flex-col md:flex-row bg-white dark:bg-slate-950">
        <Sidebar userEmail={userEmail} />
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <BannerEscalacoes />
          <main className="min-w-0 flex-1 overflow-y-auto bg-slate-50 p-4 md:p-10 dark:bg-slate-900">
            {children}
          </main>
        </div>
      </div>
    </EscalacoesProvider>
  );
}
