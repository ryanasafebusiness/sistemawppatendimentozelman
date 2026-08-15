import { NextResponse, type NextRequest } from "next/server";

import { setNeedsAttention } from "@/lib/data/conversations";
import { autorizado } from "@/lib/n8n-auth";
import { checarLimite } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * A Layla chama isso quando decide que a conversa precisa de um atendente
 * humano (reembolso, problema no pedido, dúvida que ela não pode responder
 * com certeza). Marca a conversa em `needs_attention` — o painel mostra um
 * badge — e pausa o bot junto, pra ela não continuar respondendo depois de
 * dizer que vai chamar alguém.
 */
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

  const { sender, motivo } = (corpo ?? {}) as { sender?: unknown; motivo?: unknown };
  if (typeof sender !== "string" || !sender.trim()) {
    return NextResponse.json({ error: "Informe { sender: string }." }, { status: 400 });
  }

  const excedeu = checarLimite(request, "atendente", sender);
  if (excedeu) return excedeu;

  try {
    const linha = await setNeedsAttention(sender, true);
    if (typeof motivo === "string" && motivo.trim()) {
      console.log(`[api/n8n/atendente] ${sender}: ${motivo.trim()}`);
    }
    return NextResponse.json({ ok: true, needsAttention: linha.needs_attention });
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error("[api/n8n/atendente] POST", error);
    return NextResponse.json({ error }, { status: 500 });
  }
}
