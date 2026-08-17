import "server-only";

import { CHAVES, getSetting, getSettings } from "@/lib/data/settings";
import { env } from "@/lib/env";

/**
 * Client da UazAPI. Duas formas de autenticar, conforme o endpoint:
 * - header `admintoken`: gerenciar instâncias (listar, criar, apagar)
 * - header `token`: agir dentro de uma instância (chats, mensagens, conexão)
 *
 * Endpoints e formatos verificados contra https://evolinkbr.uazapi.com.
 */

export type UazInstance = {
  id: string;
  token: string;
  name: string;
  status: string;
  qrcode: string;
  paircode: string;
  profileName: string;
  profilePicUrl: string;
  owner: string;
  systemName: string;
};

/** Instância sem o token — é isto que pode descer para o browser. */
export type InstanciaPublica = Omit<UazInstance, "token"> & { conectada: boolean };

export function semToken(i: UazInstance): InstanciaPublica {
  const { token: _token, ...resto } = i;
  return { ...resto, conectada: i.status === "connected" };
}

class UazapiError extends Error {}

/**
 * Servidor UazAPI em uso: o gravado na aba Conexão vence; sem ele, cai no
 * valor do ambiente. Existir os dois permite subir o painel já apontando para
 * algum lugar, sem impedir que você troque de provedor pela interface.
 *
 * A leitura é barata: `getSetting` tem cache de 30s.
 */
export async function baseUrlAtiva(): Promise<string> {
  const salvo = (await getSetting(CHAVES.uazapiBaseUrl))?.trim();
  const base = salvo ? salvo.replace(/\/+$/, "") : env.UAZAPI_BASE_URL;

  if (!base) {
    throw new UazapiError(
      "Nenhum servidor UazAPI configurado. Informe a URL na aba Conexão.",
    );
  }
  return base;
}

/** Admin token do servidor em uso. Mesma precedência da URL. */
export async function adminTokenAtivo(): Promise<string | null> {
  const salvo = (await getSetting(CHAVES.uazapiAdminToken))?.trim();
  return salvo || env.UAZAPI_ADMIN_TOKEN;
}

async function chamar<T>(
  path: string,
  { method = "POST", auth, body }: { method?: string; auth: Record<string, string>; body?: unknown },
): Promise<T> {
  const res = await fetch(`${await baseUrlAtiva()}${path}`, {
    method,
    headers: { ...auth, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });

  const texto = await res.text();
  let dados: unknown;
  try {
    dados = texto ? JSON.parse(texto) : null;
  } catch {
    dados = texto;
  }

  if (!res.ok) {
    const msg =
      dados && typeof dados === "object" && "message" in dados
        ? String((dados as { message: unknown }).message)
        : `HTTP ${res.status}`;
    throw new UazapiError(`UazAPI ${path}: ${msg}`);
  }

  return dados as T;
}

const instancia = (token: string) => ({ token });

/* ------------------------------- instâncias ------------------------------- */

/**
 * Todas as instâncias da conta, para o painel montar a lista de escolha.
 *
 * Exige o admin token. A resposta traz o token de CADA instância — por isso
 * nada daqui pode descer para o browser sem passar por `semToken()`. A tela
 * escolhe por `id`; quem resolve id -> token é sempre o servidor.
 */
export async function listarInstancias(): Promise<UazInstance[]> {
  const admin = await adminTokenAtivo();
  if (!admin) return [];

  const lista = await chamar<UazInstance[]>("/instance/all", {
    method: "GET",
    auth: { admintoken: admin },
  });

  return Array.isArray(lista) ? lista : [];
}

/** Resolve o id escolhido na tela para a instância completa (com token). */
export async function instanciaPorId(id: string): Promise<UazInstance | null> {
  const lista = await listarInstancias();
  return lista.find((i) => i.id === id) ?? null;
}


/** Inicia o pareamento. Sem telefone devolve QR code; com telefone, um paircode. */
export function conectarInstancia(token: string, telefone?: string) {
  return chamar<UazInstance>("/instance/connect", {
    auth: instancia(token),
    body: telefone ? { phone: telefone } : {},
  });
}

export type StatusResposta = {
  instance?: UazInstance;
  status?: { connected?: boolean; loggedIn?: boolean; jid?: string };
};

export function statusInstancia(token: string) {
  return chamar<StatusResposta>("/instance/status", {
    method: "GET",
    auth: instancia(token),
  });
}

export function desconectarInstancia(token: string) {
  return chamar<unknown>("/instance/disconnect", { auth: instancia(token) });
}

/**
 * Cache da instância ativa.
 *
 * `/instance/status` leva ~670ms. Sem cache, cada poll de mensagem (10s) e de
 * lista (15s) pagaria isso antes da chamada útil. A instância muda raramente,
 * então 60s de TTL basta.
 */
const TTL_MS = 60_000;
let cache: { em: number; instancia: UazInstance | null } | null = null;

/** Chame depois de criar, conectar ou desconectar — o cache fica velho na hora. */
export function invalidarCacheInstancia() {
  cache = null;
  emVoo = null;
}

/**
 * A instância que o painel opera — a escolhida na aba Conexão, nada mais.
 *
 * A leitura do estado passa pelo token da própria instância, não pelo admin
 * token: só a LISTAGEM (`listarInstancias`) usa a credencial ampla, e o que
 * ela devolve nunca chega ao browser sem passar por `semToken()`.
 */
/**
 * Token da instância em uso — APENAS o que foi escolhido no painel.
 *
 * Não existe mais fallback para a variável de ambiente. Uma instância vinda do
 * ambiente era uma instância "pré-salva": o painel subia já operando um número
 * que ninguém escolheu, e pior, mantinha o webhook dela ligado na Layla em
 * paralelo com a escolhida de verdade — foi assim que duas instâncias
 * passaram a alimentar o mesmo workflow ao mesmo tempo.
 *
 * `null` aqui significa "nenhuma instância conectada", e o painel mostra o
 * convite para escolher uma na aba Conexão.
 */
export async function tokenAtivo(): Promise<string | null> {
  return (await getSetting(CHAVES.uazapiToken)) || null;
}

/** Consulta uma instância pelo token sem tocar no cache nem no que está em uso. */
export async function inspecionarToken(token: string): Promise<UazInstance | null> {
  const resposta = await statusInstancia(token);
  if (!resposta.instance) return null;
  return {
    ...resposta.instance,
    status: resposta.status?.connected
      ? "connected"
      : (resposta.instance.status ?? "disconnected"),
    token,
  };
}

/**
 * Deixa token e base URL no cache de settings numa consulta só.
 *
 * Antes eram DUAS idas ao Postgres em série no caminho frio: `tokenAtivo()`
 * lia `uazapi_token` e, logo depois, o `baseUrlAtiva()` de dentro do primeiro
 * `chamar()` lia `uazapi_base_url`. Como as duas chaves moram na mesma tabela
 * de 6 linhas, ler as duas de uma vez custa o mesmo que ler uma (medido: 0,10ms
 * de execução no Postgres contra ~165ms de round-trip) e economiza um
 * round-trip inteiro antes da primeira chamada útil.
 *
 * Continua exportada porque `listarAtendimento` poderia usá-la para pegar o
 * token ANTES de o status responder e disparar o `/chat/find` em paralelo —
 * mas isso NÃO está feito: hoje o único consumidor é `resolverInstanciaAtiva`
 * logo abaixo. Se ninguém for aproveitar, vale voltar a ser função privada.
 */
export async function precarregarCredenciais(): Promise<{ token: string | null }> {
  const s = await getSettings([CHAVES.uazapiToken, CHAVES.uazapiBaseUrl]);
  return { token: s[CHAVES.uazapiToken] || null };
}

/**
 * Consulta em voo, compartilhada.
 *
 * O cache é lookup, não semáforo: dois pedidos que chegam dentro dos ~400ms do
 * `/instance/status` disparavam dois status, porque nenhum tinha terminado
 * para popular o cache do outro. Com dois operadores no painel isso é a regra,
 * não a exceção.
 */
let emVoo: Promise<UazInstance | null> | null = null;

export function instanciaAtiva(): Promise<UazInstance | null> {
  if (cache && Date.now() - cache.em < TTL_MS) return Promise.resolve(cache.instancia);
  if (emVoo) return emVoo;

  emVoo = resolverInstanciaAtiva().finally(() => {
    emVoo = null;
  });
  return emVoo;
}

async function resolverInstanciaAtiva(): Promise<UazInstance | null> {
  const { token } = await precarregarCredenciais();
  if (!token) {
    cache = { em: Date.now(), instancia: null };
    return null;
  }

  let encontrada: UazInstance | null = null;

  try {
    const resposta = await statusInstancia(token);
    if (resposta.instance) {
      encontrada = {
        ...resposta.instance,
        // O corpo devolve `status` como string na instância e como objeto no
        // envelope; normalizamos para o que o resto do painel espera.
        status: resposta.status?.connected
          ? "connected"
          : (resposta.instance.status ?? "disconnected"),
        token,
      };
    }
  } catch (err) {
    console.error("[uazapi] status da instância:", err);
    encontrada = null;
  }

  cache = { em: Date.now(), instancia: encontrada };
  return encontrada;
}

/* --------------------------------- conversas -------------------------------- */

export type UazChat = {
  id: string;
  wa_chatid: string;
  phone: string;
  wa_name: string;
  wa_contactName: string;
  lead_name: string;
  name: string;
  image: string;
  wa_lastMsgTimestamp: number;
  wa_unreadCount: number;
  wa_isGroup: boolean;
  wa_lastMessageType: string;
  wa_archived: boolean;
};

export function buscarChats(token: string, limit = 50, offset = 0) {
  return chamar<{ chats: UazChat[]; pagination?: unknown }>("/chat/find", {
    auth: instancia(token),
    body: { operator: "AND", sort: "-wa_lastMsgTimestamp", limit, offset },
  });
}

export type UazMessage = {
  id: string;
  messageid: string;
  chatid: string;
  sender: string;
  senderName: string;
  fromMe: boolean;
  /** Epoch em milissegundos. */
  messageTimestamp: number;
  messageType: string;
  text: string;
  fileURL: string;
  isGroup: boolean;
};

export function buscarMensagens(token: string, chatid: string, limit = 60) {
  return chamar<{ messages: UazMessage[]; hasMore: boolean }>("/message/find", {
    auth: instancia(token),
    body: { chatid, limit },
  });
}

/**
 * Detalhes de um contato — é o único lugar que traz a foto de perfil.
 * O `/chat/find` deixa `image` vazio sempre, com ou sem flags de preview.
 */
export function detalhesDoChat(token: string, numero: string) {
  return chamar<{ image?: string; imagePreview?: string; wa_chatid?: string }>(
    "/chat/details",
    { auth: instancia(token), body: { number: numero, preview: true } },
  );
}

/**
 * Resolve a mídia de uma mensagem. O `/message/find` NÃO traz `fileURL`
 * preenchido (conferido: 0 de 200 mensagens), então imagem e áudio só existem
 * depois desta chamada. Pedimos sem base64: a URL devolvida é servida pelo
 * próprio host da UazAPI e abre no browser sem token.
 */
export function resolverMidia(token: string, messageId: string) {
  return chamar<{ fileURL: string; mimetype: string; cached?: boolean }>(
    "/message/download",
    { auth: instancia(token), body: { id: messageId, return_base64: false } },
  );
}

/** Zera o contador de não lidas do chat. */
export function marcarComoLido(token: string, chatid: string) {
  return chamar<unknown>("/chat/read", {
    auth: instancia(token),
    body: { number: chatid, read: true },
  });
}

export function enviarTexto(token: string, numero: string, texto: string) {
  return chamar<unknown>("/send/text", {
    auth: instancia(token),
    body: { number: numero, text: texto },
  });
}

/* --------------------------------- webhook --------------------------------- */

export type UazWebhook = {
  id: string;
  url: string;
  enabled: boolean;
  events: string[];
  excludeMessages: string[];
  addUrlEvents: boolean;
  addUrlTypesMessages: boolean;
};

/** Webhook configurado na instância. `GET /webhook`, confirmado contra a instância real. */
export function webhookAtual(token: string) {
  return chamar<UazWebhook[]>("/webhook", { method: "GET", auth: instancia(token) });
}

/**
 * Liga o webhook da instância na automação (Layla). Toda vez que o painel
 * troca de instância, a instância nova precisa disso — o webhook é por
 * instância, não segue o número automaticamente.
 *
 * `excludeMessages` evita loop: sem isso, a própria resposta da Layla
 * (enviada via `/send/text`) disparava o webhook de novo.
 */
export function configurarWebhook(token: string, url: string) {
  return chamar<UazWebhook[]>("/webhook", {
    auth: instancia(token),
    body: {
      url,
      enabled: true,
      events: ["messages"],
      excludeMessages: ["wasSentByApi", "isGroupYes"],
    },
  });
}

/**
 * Desliga o webhook de uma instância.
 *
 * Sem isto, trocar de instância no painel só LIGAVA a nova — a antiga
 * continuava mandando mensagem para a Layla para sempre. Duas instâncias
 * ficaram assim, e o agente respondia clientes de um número que o painel nem
 * listava.
 */
export function desligarWebhook(token: string, url: string) {
  return chamar<UazWebhook[]>("/webhook", {
    auth: instancia(token),
    body: { url, enabled: false, events: [] },
  });
}
