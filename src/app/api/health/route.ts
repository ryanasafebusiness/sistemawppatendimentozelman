import { NextResponse } from "next/server";

import { env } from "@/lib/env";
import { supabase } from "@/lib/supabase";
import { instanciaAtiva } from "@/lib/uazapi/client";

export const dynamic = "force-dynamic";

/**
 * Healthcheck para monitor externo (UptimeRobot, Better Stack, o que for).
 *
 * A home (`/`) já checava tabelas, mas é página logada — o proxy redireciona
 * para /login quem chega sem cookie, então um monitor só via 307 e concluía
 * "está de pé" mesmo com o Supabase fora. Por isso `/api/health` entra na
 * lista PUBLICAS do proxy.
 *
 * Aqui checamos as três dependências que, faltando, deixam o negócio parado:
 * Supabase (dados), UazAPI (o WhatsApp em si) e n8n (o cérebro da Layla).
 */

/** Teto por dependência. Um healthcheck que pendura é pior que um que falha. */
const TIMEOUT_MS = 4_000;
/** Teto do handler inteiro, para o caso de duas checagens lentas somarem. */
const TIMEOUT_TOTAL_MS = 6_000;

type Dependencia = {
  ok: boolean;
  /** Latência da checagem em ms. */
  ms: number;
  erro?: string;
  /** Campos extras específicos da dependência. */
  detalhe?: Record<string, unknown>;
};

/**
 * A resposta é pública: qualquer um na internet lê. Então nada de URL (que
 * entrega o host da UazAPI e do n8n), nada de token, nada de mensagem crua do
 * Postgres (que às vezes ecoa a connection string). Deixamos só o suficiente
 * para o plantonista saber por onde começar.
 */
function sanitizar(err: unknown): string {
  const bruto = err instanceof Error ? err.message : String(err);
  const limpo = bruto
    // URLs inteiras (o host já é segredo operacional; querystring pode ter token).
    .replace(/https?:\/\/\S+/gi, "[url]")
    // Cadeias longas de base64/hex — formato de JWT, service role key e token da UazAPI.
    .replace(/[A-Za-z0-9_-]{24,}/g, "[oculto]");
  return limpo.length > 160 ? `${limpo.slice(0, 160)}…` : limpo;
}

async function medir(
  fn: () => Promise<{ ok: boolean; erro?: string; detalhe?: Record<string, unknown> }>,
): Promise<Dependencia> {
  const inicio = Date.now();
  try {
    const r = await fn();
    return { ...r, ms: Date.now() - inicio };
  } catch (err) {
    return { ok: false, ms: Date.now() - inicio, erro: sanitizar(err) };
  }
}

/**
 * `AbortSignal.timeout()` só corta quem aceita signal. `instanciaAtiva()` tem
 * timeout próprio de 30s lá dentro, longe demais para um healthcheck — daí
 * esta corrida por fora.
 */
function comTeto<T>(p: Promise<T>, ms: number, oQue: string): Promise<T> {
  return Promise.race([
    p,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`${oQue}: timeout de ${ms}ms`)), ms),
    ),
  ]);
}

/** Query trivial: confirma conexão, credencial e PostgREST de pé de uma vez. */
async function checarSupabase() {
  const { error } = await supabase()
    .from("app_settings")
    .select("key")
    .limit(1)
    .abortSignal(AbortSignal.timeout(TIMEOUT_MS));

  if (error) return { ok: false, erro: sanitizar(error.message) };
  return { ok: true };
}

/**
 * Instância desconectada é o modo de falha mais traiçoeiro do sistema: o
 * painel responde 200 em tudo, o n8n está de pé, e mesmo assim nenhuma
 * mensagem chega ou sai. Por isso `conectada` entra no veredito, não só a
 * alcançabilidade da API.
 */
async function checarUazapi() {
  const instancia = await comTeto(instanciaAtiva(), TIMEOUT_MS, "uazapi");

  if (!instancia) {
    return {
      ok: false,
      erro: "Nenhuma instância ativa (token ausente ou API não respondeu).",
      detalhe: { conectada: false },
    };
  }

  const conectada = instancia.status === "connected";
  return {
    ok: conectada,
    erro: conectada ? undefined : `Instância no status "${instancia.status}".`,
    // `status` e `conectada` não são segredo; o token e a URL, sim, e não saem daqui.
    detalhe: { conectada, status: instancia.status },
  };
}

/**
 * Só alcançabilidade: a base do n8n não expõe endpoint de saúde sem
 * autenticação, então QUALQUER resposta HTTP (inclusive 401/404) prova que o
 * processo está no ar. O que reprova é erro de rede ou timeout.
 */
async function checarN8n() {
  const res = await fetch(env.N8N_BASE_URL, {
    method: "GET",
    redirect: "manual",
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  return { ok: true, detalhe: { http: res.status } };
}

/**
 * Cache curto do veredito.
 *
 * A rota é pública (está em PUBLICAS no proxy) e cada chamada bate no
 * Supabase, na UazAPI e no n8n. Sem isto, qualquer um na internet transforma
 * `/api/health` em alavanca de carga nos três — a UazAPI tem cache próprio de
 * 60s em `instanciaAtiva()`, mas o `fetch` no n8n saía a cada request.
 *
 * 5s fica bem abaixo do intervalo de qualquer monitor (30-60s), então na
 * prática o monitor sempre vê medição fresca; quem ganha cache é o abuso.
 */
const CACHE_MS = 5_000;
let ultimo: { em: number; corpo: Record<string, unknown>; status: number } | null = null;

export async function GET() {
  const inicio = Date.now();

  if (ultimo && inicio - ultimo.em < CACHE_MS) {
    return NextResponse.json(
      { ...ultimo.corpo, cache: true },
      { status: ultimo.status, headers: { "cache-control": "no-store, max-age=0" } },
    );
  }

  const [supabaseDep, uazapiDep, n8nDep] = await comTeto(
    Promise.all([medir(checarSupabase), medir(checarUazapi), medir(checarN8n)]),
    TIMEOUT_TOTAL_MS,
    "health",
  ).catch(
    (err): [Dependencia, Dependencia, Dependencia] => {
      const falha: Dependencia = { ok: false, ms: Date.now() - inicio, erro: sanitizar(err) };
      return [falha, falha, falha];
    },
  );

  const dependencias = { supabase: supabaseDep, uazapi: uazapiDep, n8n: n8nDep };
  const tudoOk = Object.values(dependencias).every((d) => d.ok);

  const corpo = {
    status: tudoOk ? "ok" : "fora",
    em: new Date().toISOString(),
    ms: Date.now() - inicio,
    dependencias,
  };
  // 503 e não 200 quando a instância está apenas desconectada: para o monitor,
  // "bot mudo" é indisponibilidade de verdade, ainda que o painel abra.
  const status = tudoOk ? 200 : 503;

  ultimo = { em: inicio, corpo, status };

  return NextResponse.json(corpo, {
    status,
    headers: { "cache-control": "no-store, max-age=0" },
  });
}
