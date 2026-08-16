import "server-only";

import { listConversations } from "@/lib/data/conversations";
import { buscarChats, instanciaAtiva, type UazChat } from "@/lib/uazapi/client";

/** Uma conversa do WhatsApp somada ao estado de atendimento guardado no banco. */
export type ConversaMesclada = {
  /** `wa_chatid` — é também a chave usada na tabela `conversations`. */
  chatid: string;
  telefone: string;
  nome: string;
  avatar: string | null;
  ultimaMensagemEm: string | null;
  updatedAt: string;
  naoLidas: number;
  grupo: boolean;
  /** Estado vindo do Supabase; false/null quando ainda não existe linha. */
  paused: boolean;
  assumedBy: string | null;
  /** true = a Layla decidiu que essa conversa precisa de um humano. */
  precisaAtendente: boolean;
  /** Quando o chamado foi encerrado. `null` enquanto estiver aberto. */
  resolvedAt: string | null;
};

/**
 * A tabela `conversations` guarda o sender no formato JID. O `sender` que a
 * Zelman System recebe pelo webhook nem sempre casa byte a byte com o `wa_chatid`
 * (um pode vir como @lid e o outro como @s.whatsapp.net), então o cruzamento
 * é feito pelos dígitos do número.
 */
function digitos(jid: string): string {
  return jid.replace(/\D/g, "");
}

function nomeDoChat(c: UazChat): string {
  return (
    c.wa_contactName?.trim() ||
    c.lead_name?.trim() ||
    c.wa_name?.trim() ||
    c.name?.trim() ||
    c.phone ||
    c.wa_chatid
  );
}

export type ListaAtendimento = {
  conversas: ConversaMesclada[];
  /** Instância desconectada, Supabase fora do ar, etc. */
  aviso: string | null;
  /** A UazAPI devolveu o limite cheio — provavelmente há mais para carregar. */
  temMais: boolean;
};

/**
 * Cache curto da lista de chats.
 *
 * `/chat/find` custa ~1s na instância real, independente do limite (medido:
 * 1202ms com limit=50, 956ms com limit=100). Esse segundo aparecia inteiro a
 * cada abertura da aba e a cada troca de página. O TTL é menor que o intervalo
 * do polling (15s), então a lista nunca fica visivelmente velha — o ganho é em
 * navegação, abas repetidas e no primeiro paint.
 */
const CHATS_TTL_MS = 8_000;
const chatsCache = new Map<string, { em: number; chats: UazChat[] }>();

/**
 * Descarta o cache. Obrigatório depois de marcar um chat como lido: sem isso,
 * a próxima leitura devolveria o contador de não lidas antigo por até 8s e o
 * badge verde voltaria sozinho.
 */
export function invalidarCacheChats() {
  chatsCache.clear();
}

async function chatsComCache(token: string, limit: number): Promise<UazChat[]> {
  const chave = `${token.slice(-8)}:${limit}`;
  const hit = chatsCache.get(chave);
  if (hit && Date.now() - hit.em < CHATS_TTL_MS) return hit.chats;

  const { chats } = await buscarChats(token, limit);
  chatsCache.set(chave, { em: Date.now(), chats: chats ?? [] });
  return chats ?? [];
}

export async function listarAtendimento(
  limit = 50,
  incluirGrupos = false,
): Promise<ListaAtendimento> {
  const instancia = await instanciaAtiva();

  if (!instancia) {
    return {
      conversas: [],
      temMais: false,
      aviso:
        "Nenhuma instância do WhatsApp selecionada. Crie ou escolha uma na aba Conexão.",
    };
  }

  if (instancia.status !== "connected") {
    return {
      conversas: [],
      temMais: false,
      aviso: `A instância "${instancia.name}" está ${instancia.status}. Conecte-a na aba Conexão para ver as conversas.`,
    };
  }

  // allSettled, não all: a lista precisa aparecer mesmo que um dos dois lados
  // falhe. Sem a UazAPI não há conversas para mostrar (isso vira erro), mas
  // sem o Supabase dá para listar tudo como "não pausado" e seguir.
  const [chatsRes, linhasRes] = await Promise.allSettled([
    chatsComCache(instancia.token, limit),
    listConversations(),
  ]);

  if (chatsRes.status === "rejected") {
    throw chatsRes.reason instanceof Error
      ? chatsRes.reason
      : new Error(String(chatsRes.reason));
  }

  const linhas = linhasRes.status === "fulfilled" ? linhasRes.value : [];
  const avisoEstado =
    linhasRes.status === "rejected"
      ? "Não foi possível ler o estado de pausa no Supabase; as conversas aparecem como ativas."
      : null;

  const porDigitos = new Map(linhas.map((l) => [digitos(l.sender), l]));

  const conversas = chatsRes.value
    .filter((c) => incluirGrupos || !c.wa_isGroup)
    .map((c): ConversaMesclada => {
      const estado = porDigitos.get(digitos(c.wa_chatid));
      return {
        chatid: c.wa_chatid,
        telefone: c.phone || digitos(c.wa_chatid),
        nome: nomeDoChat(c),
        avatar: c.image || null,
        ultimaMensagemEm: c.wa_lastMsgTimestamp
          ? new Date(c.wa_lastMsgTimestamp).toISOString()
          : null,
        updatedAt: new Date(estado?.updated_at ?? Date.now()).toISOString(),
        naoLidas: c.wa_unreadCount ?? 0,
        grupo: c.wa_isGroup,
        paused: estado?.paused ?? false,
        assumedBy: estado?.assumed_by ?? null,
        precisaAtendente: estado?.needs_attention ?? false,
        resolvedAt: estado?.attention_resolved_at ?? null,
      };
    })
    // A UazAPI aceita `sort: -wa_lastMsgTimestamp` mas não respeita: veio
    // fora de ordem no teste contra a instância real. Ordenamos aqui.
    .sort((a, b) => (b.ultimaMensagemEm ?? "").localeCompare(a.ultimaMensagemEm ?? ""));

  return {
    conversas,
    aviso: avisoEstado,
    temMais: chatsRes.value.length >= limit,
  };
}
