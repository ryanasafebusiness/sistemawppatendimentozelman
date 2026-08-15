import "server-only";

import { NextResponse, type NextRequest } from "next/server";

/**
 * Rate limit em MEMÓRIA DE PROCESSO — leia isto antes de confiar nele.
 *
 * O estado vive num Map do processo Node que atende a requisição. Na Vercel
 * cada instância serverless tem o seu próprio, e elas sobem e descem sozinhas.
 * Consequências práticas:
 *
 *  - Com N instâncias quentes, o teto real é ~N x o limite configurado aqui.
 *  - Um cold start zera o contador de quem estava sendo barrado.
 *  - Nada disso é auditável: não dá para ver "quem levou 429" de fora.
 *
 * Ou seja: isto é MITIGAÇÃO, não garantia. Segura um loop acidental no n8n
 * (que é o caso comum: o mesmo workflow martelando a mesma rota) e reduz o
 * estrago de um `N8N_API_SECRET` vazado, mas não é defesa contra um atacante
 * decidido e distribuído.
 *
 * Para virar garantia seria preciso um contador COMPARTILHADO fora do
 * processo — Upstash Redis (`@upstash/ratelimit`, que já implementa sliding
 * window e é a opção com menos atrito na Vercel), Vercel KV, ou o próprio
 * Postgres do Supabase com uma função `INCR`-like sobre uma tabela de
 * janelas. O trade-off é o custo: uma ida de rede a mais em toda requisição
 * das rotas /api/n8n, que hoje respondem em ~1 query.
 */

type Bucket = {
  /** Tokens restantes, em ponto flutuante (o refill é contínuo). */
  tokens: number;
  /** Última vez que os tokens foram recalculados (epoch ms). */
  em: number;
};

export type LimiteConfig = {
  /** Rajada máxima: quantas requisições seguidas passam com o balde cheio. */
  capacidade: number;
  /** Ritmo sustentado de reposição, em requisições por minuto. */
  porMinuto: number;
};

export type ResultadoLimite = {
  ok: boolean;
  /** Segundos até haver um token de novo. Só faz sentido quando `ok` é false. */
  retryAfter: number;
  restantes: number;
};

const buckets = new Map<string, Bucket>();

/**
 * Sem isto o Map cresce para sempre: a chave inclui o `sender`, então cada
 * número novo do WhatsApp deixa um resíduo. A limpeza é oportunista (roda no
 * caminho da requisição) porque `setInterval` em serverless não é confiável —
 * o processo é congelado entre invocações.
 */
const LIMPEZA_INTERVALO_MS = 60_000;
const OCIOSO_MS = 10 * 60_000;
let ultimaLimpeza = Date.now();

function limpar(agora: number) {
  if (agora - ultimaLimpeza < LIMPEZA_INTERVALO_MS) return;
  ultimaLimpeza = agora;
  for (const [chave, bucket] of buckets) {
    if (agora - bucket.em > OCIOSO_MS) buckets.delete(chave);
  }
}

/**
 * Token bucket. Escolhido em vez de janela fixa porque o tráfego da Layla é
 * naturalmente em rajada (uma mensagem recebida dispara 2-3 chamadas quase
 * simultâneas) e a janela fixa puniria isso na virada do minuto.
 */
export function limitar(chave: string, config: LimiteConfig): ResultadoLimite {
  const agora = Date.now();
  limpar(agora);

  const porMs = config.porMinuto / 60_000;
  const atual = buckets.get(chave);

  const tokens = atual
    ? Math.min(config.capacidade, atual.tokens + (agora - atual.em) * porMs)
    : config.capacidade;

  if (tokens < 1) {
    buckets.set(chave, { tokens, em: agora });
    return {
      ok: false,
      // Arredonda para cima: devolver 0 convida o cliente a repetir na hora.
      retryAfter: Math.max(1, Math.ceil((1 - tokens) / porMs / 1000)),
      restantes: 0,
    };
  }

  buckets.set(chave, { tokens: tokens - 1, em: agora });
  return { ok: true, retryAfter: 0, restantes: Math.floor(tokens - 1) };
}

/**
 * Limites das rotas /api/n8n.
 *
 * Referência do tráfego legítimo: a Layla chama estas rotas POR MENSAGEM
 * RECEBIDA de um contato. Uma mensagem gera, no pior caso, ~4 chamadas
 * (config + pausa GET + comprovante quando vem imagem + atendente quando ela
 * decide escalar). Uma pessoa muito falante manda ~10 mensagens/minuto, e o
 * WhatsApp já fragmenta bastante — logo ~40 req/min por contato é o teto do
 * uso real, e isso é raro.
 */
export const LIMITE_POR_SENDER: LimiteConfig = {
  // 60/min por contato = 1,5x o pior caso medido acima. Rajada de 30 cobre a
  // "enxurrada" de quem manda 10 mensagens de uma vez ao abrir a conversa.
  capacidade: 30,
  porMinuto: 60,
};

/**
 * Segunda camada, por origem (IP). O limite por sender não pega o caso de um
 * loop no n8n varrendo MUITOS senders — cada chave teria balde próprio. Este
 * teto é alto de propósito: todo o tráfego legítimo do painel sai do mesmo IP
 * do n8n, então ele só pode barrar o que é claramente anômalo.
 */
export const LIMITE_POR_ORIGEM: LimiteConfig = {
  // 600/min = 10 req/s sustentadas vindas do n8n. Com ~4 chamadas por
  // mensagem, isso equivale a 150 mensagens por minuto atendidas em paralelo —
  // muito acima do volume da operação, e ainda assim ~100x menor do que um
  // loop sem trava consegue disparar.
  capacidade: 200,
  porMinuto: 600,
};

/**
 * IP de origem. Em serverless não existe socket direto: o que vale é o header
 * que o proxy da plataforma injeta. `x-forwarded-for` pode vir com a cadeia
 * inteira — o primeiro item é o cliente.
 */
export function origemDaRequisicao(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const primeiro = forwarded.split(",")[0]?.trim();
    if (primeiro) return primeiro;
  }
  return request.headers.get("x-real-ip")?.trim() || "desconhecido";
}

export function resposta429(retryAfter: number) {
  return NextResponse.json(
    { error: "Muitas requisições. Tente de novo em instantes." },
    { status: 429, headers: { "retry-after": String(retryAfter) } },
  );
}

/**
 * Checagem padrão das rotas /api/n8n: primeiro a origem (barra o loop amplo),
 * depois o sender quando conhecido (barra o loop numa conversa só). Devolve a
 * resposta 429 pronta, ou null quando pode seguir.
 *
 * O `sender` costuma vir no corpo, então esta função é chamada DEPOIS do parse
 * do JSON. Isso é aceitável porque a autenticação (`x-api-key`) já rodou
 * antes: quem chega aqui tem o segredo, o custo do parse é limitado.
 */
export function checarLimite(
  request: NextRequest,
  rota: string,
  sender?: string | null,
): NextResponse | null {
  const origem = limitar(`origem:${rota}:${origemDaRequisicao(request)}`, LIMITE_POR_ORIGEM);
  if (!origem.ok) {
    console.warn(`[rate-limit] 429 por origem em ${rota}`);
    return resposta429(origem.retryAfter);
  }

  if (sender) {
    const porSender = limitar(`sender:${rota}:${sender}`, LIMITE_POR_SENDER);
    if (!porSender.ok) {
      console.warn(`[rate-limit] 429 por sender em ${rota}`);
      return resposta429(porSender.retryAfter);
    }
  }

  return null;
}
