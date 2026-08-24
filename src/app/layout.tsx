import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Shell } from "@/components/shell";
import { ToastProvider } from "@/components/toast";
import { ThemeProvider } from "@/components/theme-provider";
import { currentUser } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Painel Zelman System",
  description: "Painel administrativo da Zelman System",
  applicationName: "Zelman",
  /**
   * O iOS ignora o manifest: instalar pela tela de início lê estas metatags,
   * não o `display: standalone` de `manifest.ts`. Sem `capable`, o atalho abre
   * dentro do Safari, com barra de endereço e tudo — que é justamente o que o
   * PWA existe para tirar do caminho.
   *
   * `statusBarStyle` fica em `default` (barra clara, conteúdo abaixo dela).
   * `black-translucent` jogaria o layout por baixo do relógio, e o painel
   * ainda não trata `env(safe-area-inset-*)` no CSS — o topo do Atendimento
   * ficaria escondido no notch.
   */
  appleWebApp: {
    capable: true,
    title: "Zelman",
    statusBarStyle: "default",
  },
};

/**
 * O Next já injeta `width=device-width, initial-scale=1`; o que falta é o
 * `themeColor` — sem ele a barra do navegador no celular não acompanha o tema
 * e destoa do topo escuro do painel. `maximumScale` fica de fora de propósito:
 * travar o zoom quebraria o critério 1.4.4 do WCAG.
 */
export const viewport: Viewport = {
  themeColor: "#f5f5f7",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await currentUser();

  return (
    <html
      lang="pt-BR"
      suppressHydrationWarning
    >
      {/* `min-h-full` resolvia contra um <html> de altura automática, ou seja,
          não fazia nada. `100dvh` é o que se queria dizer. */}
      <body className="min-h-[100dvh]">
          <ThemeProvider
            attribute="class"
            defaultTheme="light"
            forcedTheme="light"
            enableSystem={false}
          disableTransitionOnChange
        >
          <ToastProvider>
            {/* Shell, não Sidebar direto: a tela de login é full screen e não
                pode ter a sidebar do painel em volta. */}
            <Shell userEmail={user?.email ?? null}>{children}</Shell>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
