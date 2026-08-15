import { NextResponse } from "next/server";

import { currentUser } from "@/lib/auth/server";
import { listarEscalacoes } from "@/lib/data/conversations";

export const dynamic = "force-dynamic";

/**
 * Conversas que a Layla escalou para um humano.
 *
 * Rota própria, e não um pedaço de `/api/conversations`, porque o banner e o
 * contador da sidebar existem em toda página do painel: precisam de algo
 * barato. Esta consulta é um índice no Postgres; `/api/conversations` chama a
 * UazAPI e leva ~1s.
 */
export async function GET() {
  // Mesma segunda tranca de `/api/conversations`: o proxy já barra quem não
  // está logado, isto cobre a rota escapar do matcher.
  if (!(await currentUser())) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  try {
    const senders = await listarEscalacoes();
    return NextResponse.json({ total: senders.length, senders });
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error("[api/escalacoes]", error);
    return NextResponse.json({ error }, { status: 500 });
  }
}
