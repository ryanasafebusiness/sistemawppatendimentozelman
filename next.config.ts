import type { NextConfig } from "next";

/**
 * `remotePatterns` é resolvido em tempo de BUILD, e o servidor UazAPI passou a
 * ser configurável em runtime (aba Conexão). Não dá para listar aqui um host
 * que só será conhecido depois do deploy.
 *
 * Por isso as imagens externas do painel — mídia das conversas e fotos de
 * perfil — são renderizadas com `unoptimized`, servidas direto do `src` sem
 * passar pelo otimizador. Ver `src/components/avatar.tsx` e
 * `src/app/atendimento/conversa-painel.tsx`.
 *
 * Os padrões abaixo ficam para o caso de alguém voltar a otimizar alguma
 * imagem destes hosts; hoje nenhuma depende deles.
 */
const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "pps.whatsapp.net" },
      { protocol: "https", hostname: "**.uazapi.com" },
    ],
  },
};

export default nextConfig;
