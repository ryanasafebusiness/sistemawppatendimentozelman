import type { MetadataRoute } from "next";

/**
 * Manifest do PWA — convenção de arquivo do Next (`app/manifest.ts`), que já
 * injeta a `<link rel="manifest">` no HTML. Sem plugin: `next-pwa` e parentes
 * existiam para o Pages Router e hoje só somam dependência.
 *
 * O objetivo aqui é o painel instalável no celular do atendente, com ícone na
 * tela de início e sem a barra do navegador comendo altura de tela — o
 * atendimento é lido no telefone, e cada faixa a menos é uma conversa a mais
 * visível.
 *
 * Não há service worker de propósito. Este painel é dado ao vivo: conversa,
 * pedido, estoque. Cachear resposta aqui significaria mostrar conversa velha
 * como se fosse atual — pior que a tela de sem-conexão do navegador. PWA sem
 * offline instala e abre em standalone do mesmo jeito.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Painel Zelman System",
    // Nome curto é o que aparece embaixo do ícone na tela de início, onde o
    // iOS trunca por volta de 12 caracteres.
    short_name: "Zelman",
    description: "Painel administrativo da Zelman System",
    start_url: "/",
    // `standalone`: abre sem barra de endereço, como app. O proxy manda quem
    // não tem sessão para /login, então abrir na raiz é seguro.
    display: "standalone",
    orientation: "portrait",
    // Ambos são --color-frost de globals.css, e `theme_color` repete de
    // propósito o `themeColor` do viewport em layout.tsx — divergir os dois
    // faz a barra do sistema trocar de cor entre o navegador e o app
    // instalado. Trocar aqui sem trocar lá produz flash de cor na abertura.
    background_color: "#f5f5f7",
    theme_color: "#f5f5f7",
    lang: "pt-BR",
    dir: "ltr",
    categories: ["business", "productivity"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      // O Android recorta o ícone na forma do sistema. Sem uma variante
      // `maskable`, ele encolhe o ícone `any` dentro de um quadrado branco —
      // o resultado é o selo cinza que denuncia web app.
      {
        src: "/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
