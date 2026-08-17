import Link from "next/link";
import { ArrowRight, CheckCircle2, MessageSquare, Package, Smartphone } from "lucide-react";

import { NAV } from "@/lib/nav";
import { supabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";

type Check = { table: string; count: number | null; error: string | null };

const TABLES = ["conversations", "products", "knowledge_rules", "knowledge_documents"];

/**
 * Não use `head: true` aqui: nessa combinação o PostgREST devolve 204 sem corpo
 * e o supabase-js entrega `{ count: null, error: null }` mesmo quando a tabela
 * não existe — ou seja, uma tabela faltando apareceria como "0 registros".
 */
async function checkTables(): Promise<Check[]> {
  return Promise.all(
    TABLES.map(async (table) => {
      try {
        const { count, error } = await supabase()
          .from(table)
          .select("*", { count: "exact" })
          .limit(1);
        return { table, count, error: error?.message ?? null };
      } catch (err) {
        return {
          table,
          count: null,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }),
  );
}

export default async function Home() {
  const checks = await checkTables();
  const broken = checks.filter((c) => c.error);
  const healthy = checks.length - broken.length;

  return (
    // `@container` em vez de `lg:`: com a sidebar aberta, a viewport de 1024px
    // deixa só 624px aqui (1024 − 320 − 80 de padding do main). Dividir isso em
    // 1.15/0.85 dava uma coluna de 345px, estreita demais para o hero. Medindo
    // o container, a divisão só entra quando existem 768px de verdade — e
    // continua certa se a sidebar for recolhida para 76px.
    <div className="@container mx-auto flex max-w-6xl flex-col gap-6">
      <section className="grid gap-6 @3xl:grid-cols-[1.15fr_0.85fr]">
        <div className="relative overflow-hidden rounded-[2rem] border border-white/40 bg-slate-950 px-6 py-7 text-white shadow-[0_26px_90px_rgba(15,23,42,0.18)] backdrop-blur-xl lg:px-8 lg:py-8 dark:border-white/10">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.24),transparent_30%),radial-gradient(circle_at_bottom_left,rgba(245,158,11,0.14),transparent_28%)]" />
          <div className="relative flex h-full flex-col justify-between gap-8">
            <div className="space-y-4">
              <span className="inline-flex items-center rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-200">
                Painel Zelman System
              </span>
              <div className="space-y-3">
                <h1 className="max-w-[12ch] text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
                  Controle a operação sem perder o ritmo.
                </h1>
                <p className="max-w-2xl text-sm leading-6 text-slate-300 text-pretty sm:text-base">
                  Atendimento, pedidos, produtos, conhecimento e conexão reunidos em uma
                  única superfície. Menos troca de contexto, mais decisão.
                </p>
              </div>
            </div>

            {/* auto-fit: cada tile precisa de ~128px para caber "Atendimento"
                (83px em text-sm semibold) dentro do p-4. O número de colunas
                sai da largura real do card, não da viewport. */}
            <div className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-3">
              {[
                { label: "Atendimento", value: "fila e resposta", icon: MessageSquare },
                { label: "Produtos", value: "catálogo e estoque", icon: Package },
                { label: "Conexão", value: "WhatsApp ativo", icon: Smartphone },
              ].map(({ label, value, icon: Icon }) => (
                <div key={label} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                  <Icon className="size-4 text-emerald-300" />
                  <div className="mt-3 text-sm font-semibold text-white">{label}</div>
                  <div className="mt-1 text-xs leading-5 text-slate-300">{value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-[2rem] border border-slate-200/80 bg-white/85 p-6 shadow-sm backdrop-blur dark:border-slate-800 dark:bg-slate-950/80">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-400">
                Saúde do sistema
              </div>
              <div className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                {healthy}/{checks.length} tabelas íntegras
              </div>
            </div>
            <span
              className={`inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${
                broken.length === 0
                  ? "bg-emerald-50 text-emerald-700 ring-emerald-200/70"
                  : "bg-rose-50 text-rose-700 ring-rose-200/70"
              }`}
            >
              <CheckCircle2 className="size-3.5" />
              {broken.length === 0 ? "Operando" : `${broken.length} alerta(s)`}
            </span>
          </div>

          <div className="mt-6 space-y-3">
            {checks.map((c) => (
              <div
                key={c.table}
                className="flex items-start justify-between gap-4 rounded-2xl border border-slate-200/70 bg-white/80 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/50"
              >
                <div className="min-w-0">
                  {/* `break-words`: nome de tabela é uma palavra só e o CSS não
                      quebra em "_" — "knowledge_documents" estouraria a coluna
                      quando o card fica estreito. */}
                  <div className="break-words font-medium text-slate-900 dark:text-slate-100">
                    {c.table}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 text-pretty">
                    {c.error ?? `${c.count ?? 0} registro(s) conferidos`}
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                    c.error
                      ? "bg-rose-50 text-rose-700 ring-rose-200/70"
                      : "bg-emerald-50 text-emerald-700 ring-emerald-200/70"
                  }`}
                >
                  {c.error ? "Erro" : "OK"}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 17rem por card: o título ("Configurações", 124px em text-lg) mais o
          selo da seta (36px) e o p-5 pedem ~200px de mínimo; 272px dá folga
          para o parágrafo. Colunas por largura disponível: 1 até 559px,
          2 a partir de 560, 3 a partir de 848, 4 a partir de 1136. */}
      <section className="grid grid-cols-[repeat(auto-fit,minmax(17rem,1fr))] gap-4">
        {NAV.map((item, index) => (
          <Link
            key={item.href}
            href={item.href}
            className="group rounded-[1.75rem] border border-white/50 bg-white/80 p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-[0_16px_50px_rgba(15,23,42,0.12)] dark:border-slate-800 dark:bg-slate-950/80"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-400">
                  {String(index + 1).padStart(2, "0")}
                </div>
                <div className="mt-2 text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                  {item.label}
                </div>
              </div>
              <span className="shrink-0 rounded-full border border-emerald-400/20 bg-emerald-400/10 p-2 text-emerald-600 transition-transform group-hover:translate-x-0.5 dark:text-emerald-300">
                <ArrowRight className="size-4" />
              </span>
            </div>
            <p className="mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400 text-pretty">
              {item.hint}
            </p>
          </Link>
        ))}
      </section>
    </div>
  );
}
