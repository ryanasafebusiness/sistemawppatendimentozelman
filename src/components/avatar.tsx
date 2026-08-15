"use client";

import Image from "next/image";
import { useState } from "react";

/**
 * Foto de perfil com queda para a inicial do nome.
 *
 * As URLs vêm do `pps.whatsapp.net` e expiram: no teste, 1 de 5 já devolvia
 * erro. Sem o `onError` isso viraria ícone de imagem quebrada na lista.
 */
export function Avatar({
  nome,
  url,
  className = "size-10",
}: {
  nome: string;
  url?: string | null;
  className?: string;
}) {
  // Guarda a URL que falhou, não um booleano: troca de conversa reaproveita o
  // componente, e com um booleano um erro anterior esconderia a foto do
  // contato seguinte. Comparando a URL, o reset sai de graça no próprio
  // render — sem effect e sem depender de `key` no componente pai.
  const [urlQuebrada, setUrlQuebrada] = useState<string | null>(null);

  if (url && urlQuebrada !== url) {
    return (
      <Image
        src={url}
        alt={nome}
        width={128}
        height={128}
        // Sem otimizar: a foto vem do WhatsApp ou do servidor UazAPI, que é
        // configurável na aba Conexão. `remotePatterns` é fixado em build, e um
        // host novo quebraria em runtime sem aparecer no build.
        unoptimized
        onError={() => setUrlQuebrada(url)}
        className={`${className} shrink-0 rounded-full bg-slate-100 object-cover ring-1 ring-black/5 dark:ring-white/10`}
      />
    );
  }

  return (
    <div
      className={`${className} flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 via-emerald-500 to-teal-600 font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.24),0_8px_20px_rgba(16,185,129,0.18)]`}
    >
      {nome.charAt(0).toUpperCase()}
    </div>
  );
}
