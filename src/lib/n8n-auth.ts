import "server-only";

import { timingSafeEqual } from "crypto";

import type { NextRequest } from "next/server";

import { env } from "@/lib/env";

/**
 * Chamada de máquina (workflows do n8n), não de usuário logado — por isso não
 * usa `currentUser()`, e sim um segredo fixo no header `x-api-key`. As rotas
 * que usam isso precisam estar fora do `PUBLICAS` do proxy só pra não serem
 * barradas pelo redirect de sessão; a autenticação de verdade é esta função.
 */
export function autorizado(request: NextRequest): boolean {
  const recebido = request.headers.get("x-api-key") ?? "";
  const esperado = env.N8N_API_SECRET;

  const a = Buffer.from(recebido);
  const b = Buffer.from(esperado);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
