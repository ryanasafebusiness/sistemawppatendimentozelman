"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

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
  const [quebrou, setQuebrou] = useState(false);

  // Troca de conversa reaproveita o componente; sem isso, um erro anterior
  // esconderia a foto do contato seguinte.
  useEffect(() => setQuebrou(false), [url]);

  if (url && !quebrou) {
    return (
      <Image
        src={url}
        alt={nome}
        width={128}
        height={128}
        unoptimized={url.startsWith("blob:")} // Blobs não podem ser otimizados pelo Next
        onError={() => setQuebrou(true)}
        className={`${className} shrink-0 rounded-full bg-slate-100 object-cover`}
      />
    );
  }

  return (
    <div
      className={`${className} flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-slate-100 to-slate-200 font-semibold text-slate-600 shadow-inner`}
    >
      {nome.charAt(0).toUpperCase()}
    </div>
  );
}
