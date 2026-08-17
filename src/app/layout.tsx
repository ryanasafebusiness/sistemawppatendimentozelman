import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Shell } from "@/components/shell";
import { ToastProvider } from "@/components/toast";
import { ThemeProvider } from "@/components/theme-provider";
import { currentUser } from "@/lib/auth/server";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Painel Zelman System",
  description: "Painel administrativo da Zelman System",
};

/**
 * O Next já injeta `width=device-width, initial-scale=1`; o que falta é o
 * `themeColor` — sem ele a barra do navegador no celular não acompanha o tema
 * e destoa do topo escuro do painel. `maximumScale` fica de fora de propósito:
 * travar o zoom quebraria o critério 1.4.4 do WCAG.
 */
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8f4ec" },
    { media: "(prefers-color-scheme: dark)", color: "#020617" },
  ],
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
      className={`${geistSans.variable} ${geistMono.variable}`}
      suppressHydrationWarning
    >
      {/* `min-h-full` resolvia contra um <html> de altura automática, ou seja,
          não fazia nada. `100dvh` é o que se queria dizer. */}
      <body className="min-h-[100dvh]">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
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
