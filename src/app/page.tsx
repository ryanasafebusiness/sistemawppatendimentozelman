import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { NAV } from "@/lib/nav";
import { supabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";

type Check = { table: string; count: number | null; error: string | null };

const TABLES = ["conversations", "products", "knowledge_rules", "knowledge_documents"];

async function checkTables(): Promise<Check[]> {
  return Promise.all(
    TABLES.map(async (table) => {
      try {
        const { count, error } = await supabase()
          .from(table)
          .select("*", { count: "exact" })
          .limit(1);
        return { table, count, error: error?.message ?? null };
      } catch (error) {
        return {
          table,
          count: null,
          error: error instanceof Error ? error.message : String(error),
        };
      }
    }),
  );
}

export default async function Home() {
  const checks = await checkTables();
  const broken = checks.filter((check) => check.error);
  const healthy = checks.length - broken.length;

  return (
    <div className="mx-auto w-full max-w-[1440px]">
      <section className="flex min-h-[52vh] flex-col items-center justify-center px-2 py-16 text-center sm:py-24">
        <p className="mb-4 text-sm font-normal tracking-[-0.016em] text-ash">Zelman System</p>
        <h1 className="max-w-4xl text-[40px] leading-[1.1] font-semibold tracking-[0.011em] text-balance text-carbon sm:text-[56px] sm:leading-[1.07]">
          Toda a operação, em foco.
        </h1>
        <p className="mt-5 max-w-2xl text-[21px] leading-[1.24] font-light tracking-[-0.005em] text-graphite text-pretty">
          Atendimento, pedidos e catálogo reunidos em uma superfície clara para decidir e seguir.
        </p>
      </section>

      <section className="border-y border-hairline bg-white px-4 py-14 sm:px-8 sm:py-16">
        <div className="mx-auto grid max-w-5xl gap-10 text-center sm:grid-cols-3">
          <div>
            <div className="text-[44px] leading-[1.18] font-semibold tracking-[-0.01em] text-carbon">{healthy}/{checks.length}</div>
            <p className="mt-2 text-sm text-ash">fontes operando</p>
          </div>
          <div>
            <div className="text-[44px] leading-[1.18] font-semibold tracking-[-0.01em] text-carbon">
              {checks.reduce((total, check) => total + (check.count ?? 0), 0)}
            </div>
            <p className="mt-2 text-sm text-ash">registros conferidos</p>
          </div>
          <div>
            <div className={`text-[44px] leading-[1.18] font-semibold tracking-[-0.01em] ${broken.length ? "text-rose-700" : "text-carbon"}`}>
              {broken.length}
            </div>
            <p className="mt-2 text-sm text-ash">alertas ativos</p>
          </div>
        </div>

        <div className="mx-auto mt-14 max-w-5xl border-t border-hairline">
          {checks.map((check) => (
            <div key={check.table} className="flex items-start justify-between gap-6 border-b border-hairline py-4">
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold text-carbon">{check.table}</p>
                <p className="mt-1 text-xs leading-[1.33] text-ash">{check.error ?? `${check.count ?? 0} registro(s)`}</p>
              </div>
              <span className={`shrink-0 text-xs ${check.error ? "text-rose-700" : "text-ash"}`}>
                {check.error ? "Requer atenção" : "Disponível"}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="px-4 py-16 sm:px-8 sm:py-24">
        <div className="mx-auto max-w-5xl">
          <div className="mb-10 text-center">
            <h2 className="text-[40px] leading-[1.14] font-semibold tracking-[0.011em] text-carbon">Escolha onde continuar.</h2>
            <p className="mt-3 text-[17px] text-ash">Cada área abre o trabalho real, sem camadas intermediárias.</p>
          </div>
          <div className="grid border-t border-hairline sm:grid-cols-2">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group flex min-h-32 items-start justify-between gap-4 border-b border-hairline px-1 py-7 text-carbon transition-colors hover:bg-white sm:odd:pr-8 sm:even:border-l sm:even:pl-8"
              >
                <div>
                  <h3 className="text-[21px] leading-[1.24] font-semibold tracking-[-0.005em]">{item.label}</h3>
                  <p className="mt-2 max-w-sm text-sm leading-[1.5] text-ash">{item.hint}</p>
                </div>
                <ArrowUpRight className="mt-1 size-5 shrink-0 text-link-blue transition-transform group-hover:translate-x-0.5 group-" />
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
