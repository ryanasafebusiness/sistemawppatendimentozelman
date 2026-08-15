import "server-only";

import { getSetting, setSetting } from "./data/settings";
import { env } from "./env";

export type ReindexTipo = "produtos" | "conhecimento";

/**
 * Estes são os paths REGISTRADOS no n8n hoje — conferidos contra a instância.
 * O projeto foi renomeado para "Zelman System", mas os webhooks continuam com
 * o nome antigo; renomear aqui sem renomear lá quebra a reindexação em
 * silêncio. Se um dia os workflows virarem `zelman-reindex-*`, troque aqui.
 *
 * Dá para sobrescrever por ambiente (`N8N_REINDEX_PRODUTOS_PATH` /
 * `N8N_REINDEX_CONHECIMENTO_PATH`) justamente porque esse acoplamento a um
 * nome de workflow já quebrou uma vez: com a env var, renomear o workflow lá
 * vira uma variável na Vercel em vez de um deploy.
 */
const WEBHOOKS: Record<ReindexTipo, string> = {
  produtos: "/webhook/layla-reindex-produtos",
  conhecimento: "/webhook/layla-reindex-conhecimento",
};

const ENV_PATHS: Record<ReindexTipo, string> = {
  produtos: "N8N_REINDEX_PRODUTOS_PATH",
  conhecimento: "N8N_REINDEX_CONHECIMENTO_PATH",
};

function pathDo(tipo: ReindexTipo): string {
  const custom = process.env[ENV_PATHS[tipo]]?.trim();
  if (!custom) return WEBHOOKS[tipo];
  return custom.startsWith("/") ? custom : `/${custom}`;
}

export type ReindexResult = { ok: boolean; error?: string };

/**
 * Última reindexação conhecida de um tipo. É o que a UI mostra para o usuário
 * perceber que o RAG está desatualizado — sem isso, uma falha só existia no
 * log do servidor e a busca semântica seguia respondendo com catálogo velho.
 */
export type ReindexStatus = {
  ok: boolean;
  /** ISO 8601 de quando a tentativa terminou. */
  em: string;
  error?: string;
  /** Quantas tentativas foram gastas até esse resultado. */
  tentativas: number;
};

/** Chave em `app_settings`. Guardar JSON aqui evita uma tabela/migration só para isso. */
function chaveStatus(tipo: ReindexTipo): string {
  return `reindex_status_${tipo}`;
}

/**
 * Retry porque o n8n cai e volta (reboot de container, redeploy do workflow):
 * uma tentativa só transformava um soluço de 3 segundos em RAG desatualizado
 * até a próxima edição de produto.
 *
 * O orçamento total é deliberadamente curto (~20s no pior caso): quem chama é
 * uma Server Action disparada pela UI, e uma função serverless que estoura o
 * `maxDuration` é pior do que desistir e registrar a falha.
 */
const TENTATIVAS = 3;
const TIMEOUT_MS = 6_000;
/** Backoff entre as tentativas, em ms. Tem `TENTATIVAS - 1` esperas. */
const BACKOFF_MS = [500, 2_000];

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function tentar(tipo: ReindexTipo, url: string): Promise<ReindexResult> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tipo, triggered_at: new Date().toISOString() }),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!res.ok) {
      // 404 aqui quase sempre significa "renomearam o webhook no n8n" — vale
      // dizer isso na mensagem, senão o usuário só vê um número.
      const dica = res.status === 404 ? " (webhook não registrado no n8n?)" : "";
      return { ok: false, error: `webhook respondeu ${res.status}${dica}` };
    }

    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Grava o resultado. Falha de gravação NÃO pode derrubar a reindexação nem
 * mascarar o resultado real — no máximo perdemos a visibilidade do status.
 */
async function registrarStatus(tipo: ReindexTipo, status: ReindexStatus): Promise<void> {
  try {
    await setSetting(chaveStatus(tipo), JSON.stringify(status));
  } catch (err) {
    console.error(`[reindex:${tipo}] não consegui gravar o status:`, err);
  }
}

/**
 * Dispara a reindexação do RAG no n8n, com retry, e registra o resultado em
 * `app_settings` para a UI mostrar. Best-effort: nunca lança — a operação de
 * CRUD que já rodou no Supabase continua valendo.
 */
export async function reindex(tipo: ReindexTipo): Promise<ReindexResult> {
  let url: string;
  try {
    url = `${env.N8N_BASE_URL}${pathDo(tipo)}`;
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error(`[reindex:${tipo}] config inválida:`, error);
    await registrarStatus(tipo, {
      ok: false,
      em: new Date().toISOString(),
      error,
      tentativas: 0,
    });
    return { ok: false, error };
  }

  let ultimo: ReindexResult = { ok: false, error: "nenhuma tentativa executada" };

  for (let tentativa = 1; tentativa <= TENTATIVAS; tentativa++) {
    ultimo = await tentar(tipo, url);

    if (ultimo.ok) {
      await registrarStatus(tipo, { ok: true, em: new Date().toISOString(), tentativas: tentativa });
      return ultimo;
    }

    console.error(
      `[reindex:${tipo}] tentativa ${tentativa}/${TENTATIVAS} falhou: ${ultimo.error}`,
    );

    const espera = BACKOFF_MS[tentativa - 1];
    if (tentativa < TENTATIVAS && espera !== undefined) await dormir(espera);
  }

  await registrarStatus(tipo, {
    ok: false,
    em: new Date().toISOString(),
    error: ultimo.error,
    tentativas: TENTATIVAS,
  });

  return ultimo;
}

/**
 * Lê o último status gravado. Devolve null quando nunca rodou (ou quando o
 * registro está corrompido — nesse caso "não sei" é melhor que um falso "OK").
 *
 * Passa pelo cache de `getSetting` (30s), então o valor pode estar até meio
 * minuto atrasado se quem reindexou foi outra aba/instância. Depois de uma
 * reindexação local o cache é invalidado por `setSetting`, que é o caso que
 * importa para o feedback imediato na tela.
 */
export async function lerStatusReindex(tipo: ReindexTipo): Promise<ReindexStatus | null> {
  const bruto = await getSetting(chaveStatus(tipo));
  if (!bruto) return null;

  try {
    const dados = JSON.parse(bruto) as Partial<ReindexStatus>;
    if (typeof dados.ok !== "boolean" || typeof dados.em !== "string") return null;
    return {
      ok: dados.ok,
      em: dados.em,
      error: typeof dados.error === "string" ? dados.error : undefined,
      tentativas: typeof dados.tentativas === "number" ? dados.tentativas : 1,
    };
  } catch {
    console.error(`[reindex:${tipo}] status gravado não é JSON válido.`);
    return null;
  }
}
