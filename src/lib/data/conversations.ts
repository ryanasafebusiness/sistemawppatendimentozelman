import "server-only";

import { supabase } from "@/lib/supabase";
import type { Conversation } from "@/lib/types";

const COLUMNS =
  "sender, customer_name, paused, assumed_by, last_receipt_url, needs_attention, last_message_at, updated_at";

/**
 * Sem ORDER BY de propósito. O único consumidor é `atendimento.ts`, que usa o
 * resultado para montar um Map por dígitos — a ordem não importa. A ordenação
 * que existia aqui era por `last_message_at`, coluna que o painel nunca
 * escreve (está NULL nas 4 linhas de produção): a data da última mensagem vem
 * da UazAPI (`wa_lastMsgTimestamp`), não do banco.
 */
export async function listConversations(): Promise<Conversation[]> {
  const { data, error } = await supabase().from("conversations").select(COLUMNS);

  if (error) throw new Error(`Erro ao listar conversas: ${error.message}`);
  return (data ?? []) as Conversation[];
}

/**
 * Só quem está esperando atendente humano.
 *
 * Existe separado de `listConversations()` porque isto é consultado de
 * QUALQUER página do painel, a cada 15s, para alimentar o banner e o contador
 * da sidebar. Vai direto no índice do Supabase e não toca a UazAPI — a lista
 * completa de conversas custa ~1s por causa do `/chat/find`, e pagar isso em
 * Produtos ou Configurações não faria sentido.
 */
export async function listarEscalacoes(): Promise<string[]> {
  const { data, error } = await supabase()
    .from("conversations")
    .select("sender")
    .eq("needs_attention", true);

  if (error) throw new Error(`Erro ao listar escalações: ${error.message}`);
  return (data ?? []).map((l) => (l as { sender: string }).sender);
}

function digitos(jid: string): string {
  return jid.replace(/\D/g, "");
}

/**
 * Acha a conversa pelo `sender` exato e, se não achar, pelos dígitos do
 * número — o mesmo `sender` pode chegar como `@lid` de um lado e
 * `@s.whatsapp.net` do outro (ver `src/lib/data/atendimento.ts`).
 *
 * O fallback vai por `sender_digits`, coluna gerada e indexada. Antes ele
 * carregava a tabela inteira e filtrava em JS — e isto roda em TODA mensagem
 * que a Layla processa (`/api/n8n/pausa`, `/pedidos`, `/comprovante`,
 * `/atendente`), ou seja, era uma varredura completa por mensagem.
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

  // Pode haver mais de uma linha com os mesmos dígitos — é exatamente o caso
  // `@lid` vs `@s.whatsapp.net`. Fica com a mais recente: é a que o WhatsApp
  // está usando agora para falar com este contato.
  const { data: porDigitos, error: erroDigitos } = await supabase()
    .from("conversations")
    .select(COLUMNS)
    .eq("sender_digits", alvo)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (erroDigitos) {
    throw new Error(`Erro ao buscar a conversa pelo número: ${erroDigitos.message}`);
  }

  return (porDigitos as Conversation | null) ?? null;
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
