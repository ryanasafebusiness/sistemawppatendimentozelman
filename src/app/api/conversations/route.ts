import { NextResponse, type NextRequest } from "next/server";

import { currentUser } from "@/lib/auth/server";
import { listarAtendimento } from "@/lib/data/atendimento";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  // O middleware já barra quem não está logado; esta é a segunda tranca, para
  // o caso de a rota ser chamada por um caminho que escape do matcher.
  if (!(await currentUser())) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const params = request.nextUrl.searchParams;
  const limit = Math.min(Number(params.get("limit")) || 50, 300);
  const grupos = params.get("grupos") === "1";

  try {
    return NextResponse.json(await listarAtendimento(limit, grupos));
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error("[api/conversations]", error);
    return NextResponse.json({ error }, { status: 500 });
  }
}
