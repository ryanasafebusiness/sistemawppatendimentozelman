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
      {/* Primeiro tabbable da página: sem ele, chegar ao conteúdo pelo teclado
          custa passar por toda a navegação em cada troca de rota. */}
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[60] focus:rounded-xl focus:bg-emerald-400 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-slate-950"
      >
        Pular para o conteúdo
      </a>
      <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-transparent md:flex-row">
        <Sidebar userEmail={userEmail} />
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <BannerEscalacoes />
          {/*
            Padding em quatro degraus, e não `p-4 md:p-8 lg:p-10`.
            A conta do que sobra para o conteúdo (viewport - sidebar - padding):
              768px  ->  768 - 76(trilho)  - 48 = 644
              1023px -> 1023 - 76          - 48 = 899
              1024px -> 1024 - 320         - 64 = 640  (e ganha 2 colunas)
              1280px -> 1280 - 320         - 80 = 880
            O degrau em 1024 é o preço da sidebar completa, mas o conteúdo não
            fica mais estreito do que já era em 768.
          */}
          <main
            id="conteudo"
            className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto bg-transparent p-4 md:p-6 lg:p-8 xl:p-10"
          >
            {children}
          </main>
        </div>
      </div>
    </EscalacoesProvider>
  );
}
