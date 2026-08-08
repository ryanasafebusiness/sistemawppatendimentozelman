import "server-only";

import { supabase } from "@/lib/supabase";
import type { Conversation } from "@/lib/types";

const COLUMNS =
  "sender, customer_name, paused, assumed_by, last_receipt_url, needs_attention, last_message_at, updated_at";

export async function listConversations(): Promise<Conversation[]> {
  const { data, error } = await supabase()
    .from("conversations")
    .select(COLUMNS)
    .order("last_message_at", { ascending: false, nullsFirst: false });

  if (error) throw new Error(`Erro ao listar conversas: ${error.message}`);
  return (data ?? []) as Conversation[];
}

function digitos(jid: string): string {
  return jid.replace(/\D/g, "");
}

/**
 * Acha a conversa pelo `sender` exato e, se não achar, pelos dígitos do
 * número — o mesmo `sender` pode chegar como `@lid` de um lado e
 * `@s.whatsapp.net` do outro (ver `src/lib/data/atendimento.ts`).
 */
export async function encontrarConversa(sender: string): Promise<Conversation | null> {
  const { data, error } = await supabase()
    .from("conversations")
    .select(COLUMNS)
    .eq("sender", sender)
    .maybeSingle();

  if (error) throw new Error(`Erro ao buscar a conversa: ${error.message}`);
  if (data) return data as Conversation;

  const alvo = digitos(sender);
  if (!alvo) return null;

  const todas = await listConversations();
  return todas.find((c) => digitos(c.sender) === alvo) ?? null;
}

/**
 * Grava paused/assumed_by. Usa upsert porque a Zelman System só cria a linha da
 * conversa quando precisa — o painel pode pausar um sender que ainda não
 * tem linha. Em conflito, o Postgres atualiza apenas as colunas enviadas.
 */
async function upsertConversation(
  sender: string,
  patch: Partial<
    Pick<Conversation, "paused" | "assumed_by" | "last_receipt_url" | "needs_attention">
  >,
): Promise<Conversation> {
  const { data, error } = await supabase()
    .from("conversations")
    .upsert(
      { sender, ...patch, updated_at: new Date().toISOString() },
      { onConflict: "sender" },
    )
    .select(COLUMNS)
    .single();

  if (error) throw new Error(`Erro ao atualizar a conversa: ${error.message}`);
  return data as Conversation;
}

export function setPaused(sender: string, paused: boolean) {
  return upsertConversation(sender, { paused });
}

export function setAssumedBy(sender: string, assumedBy: string | null) {
  return upsertConversation(sender, { assumed_by: assumedBy });
}

/**
 * Pausa e assume em UMA chamada só — usado antes de mandar mensagem manual,
 * onde cada milissegundo de atraso é o bot correndo o risco de responder
 * junto. Sobrescreve o `assumed_by` direto: quem está mandando mensagem
 * agora é quem está com a conversa, não precisa checar quem tinha antes.
 */
export function pausarParaEnviar(sender: string, assumedBy: string | null) {
  return upsertConversation(sender, assumedBy ? { paused: true, assumed_by: assumedBy } : { paused: true });
}

/** Guarda a última imagem recebida como possível comprovante — lido depois por `createOrder`. */
export function setLastReceiptUrl(sender: string, url: string) {
  return upsertConversation(sender, { last_receipt_url: url });
}

/**
 * Marca/desmarca que a conversa precisa de um atendente humano. A Layla
 * marca via tool quando decide escalar; pausa o bot junto, porque não faz
 * sentido ela continuar respondendo depois de dizer que vai chamar alguém.
 */
export function setNeedsAttention(sender: string, needsAttention: boolean) {
  return upsertConversation(
    sender,
    needsAttention ? { needs_attention: true, paused: true } : { needs_attention: false },
  );
}
