import { NextResponse, type NextRequest } from "next/server";

import { encontrarConversa, setPaused } from "@/lib/data/conversations";
import { autorizado } from "@/lib/n8n-auth";
import { checarLimite } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!autorizado(request)) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const sender = request.nextUrl.searchParams.get("sender")?.trim();
  if (!sender) {
    return NextResponse.json({ error: "Informe ?sender=" }, { status: 400 });
  }

  // Depois da autenticação e da validação: 401 e 400 são baratos e não devem
  // consumir a cota de quem está só mandando request malformada.
  const excedeu = checarLimite(request, "pausa", sender);
  if (excedeu) return excedeu;

  try {
    const conversa = await encontrarConversa(sender);
    return NextResponse.json({ paused: conversa?.paused ?? false });
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error("[api/n8n/pausa] GET", error);
    return NextResponse.json({ error }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!autorizado(request)) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  let corpo: unknown;
  try {
    corpo = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });
  }

  const { sender, paused } = (corpo ?? {}) as { sender?: unknown; paused?: unknown };
  if (typeof sender !== "string" || !sender.trim() || typeof paused !== "boolean") {
    return NextResponse.json(
      { error: "Espera { sender: string, paused: boolean }." },
      { status: 400 },
    );
  }

  const excedeu = checarLimite(request, "pausa", sender);
  if (excedeu) return excedeu;

  try {
    // Reaproveita o `sender` já gravado (se achar por dígitos) para não criar
    // uma segunda linha da mesma conversa com um JID em formato diferente.
    const existente = await encontrarConversa(sender);
    const chave = existente?.sender ?? sender;
    const linha = await setPaused(chave, paused);
    return NextResponse.json({ paused: linha.paused });
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error("[api/n8n/pausa] POST", error);
    return NextResponse.json({ error }, { status: 500 });
  }
}
