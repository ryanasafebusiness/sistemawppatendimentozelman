import Link from "next/link";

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

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-semibold tracking-tight">Painel Zelman System</h1>
      <p className="mt-1 text-sm text-neutral-600">
        Gerenciamento da atendente de vendas do WhatsApp.
      </p>

      <div
        className={`mt-6 rounded-lg border p-4 text-sm ${
          broken.length === 0
            ? "border-emerald-200 bg-emerald-50 text-emerald-900"
            : "border-red-200 bg-red-50 text-red-900"
        }`}
      >
        <span className="font-medium">
          {broken.length === 0
            ? "Supabase conectado."
            : `Supabase respondeu, mas ${broken.length} tabela(s) com problema:`}
        </span>
        <ul className="mt-2 space-y-1">
          {checks.map((c) => (
            <li key={c.table} className="flex flex-wrap gap-x-2">
              <code className="font-mono text-xs">{c.table}</code>
              <span className={c.error ? "text-red-800" : "text-emerald-800/80"}>
                {c.error ?? `${c.count ?? 0} registro(s)`}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="rounded-lg border border-neutral-200 bg-white dark:bg-slate-950 p-5 transition-shadow hover:shadow-sm"
          >
            <div className="font-medium">{item.label}</div>
            <div className="mt-1 text-sm text-neutral-600">{item.hint}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
