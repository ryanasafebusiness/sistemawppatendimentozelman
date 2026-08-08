import type { NextConfig } from "next";

/**
 * O painel exibe imagens de duas origens externas, ambas obrigatórias:
 *
 * - `**.uazapi.com` — mídia das conversas. O host é o da instância
 *   (hoje `evolinkbr.uazapi.com`), então o curinga evita ter que mexer aqui
 *   toda vez que o UAZAPI_BASE_URL mudar.
 * - `pps.whatsapp.net` — fotos de perfil dos contatos.
 *
 * Sem isso o `next/image` lança "hostname is not configured" em runtime, que
 * não aparece no build — só quando a conversa tem uma imagem.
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
