import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ proximo?: string }>;
}) {
  const { proximo } = await searchParams;

  return (
    // `min-h-dvh` e não `min-h-screen`: no Safari/Chrome do celular a barra de
    // endereço faz `100vh` ser maior que a área visível, e o cartão nascia
    // deslocado para baixo. O shell do painel já usa `100dvh`.
    <div className="flex min-h-dvh items-center justify-center px-4 py-8 sm:px-6">
      <div className="grid w-full max-w-6xl overflow-hidden rounded-[2rem] border border-white/40 bg-white/70 shadow-[0_30px_100px_rgba(15,23,42,0.12)] backdrop-blur-xl lg:grid-cols-[1.05fr_0.95fr] dark:border-white/10 dark:bg-slate-950/70">
        <div className="relative overflow-hidden bg-slate-950 px-6 py-8 text-white sm:px-8 lg:px-10 lg:py-10">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.28),transparent_32%),radial-gradient(circle_at_bottom_left,rgba(245,158,11,0.14),transparent_28%)]" />
          <div className="relative flex h-full flex-col justify-between gap-10">
            <div className="space-y-5">
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-200">
                Zelman System
              </span>
              <div className="space-y-4">
                <h1 className="max-w-[12ch] text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
                  Operação de vendas com mais clareza.
                </h1>
                <p className="max-w-xl text-sm leading-6 text-slate-300 text-pretty sm:text-base">
                  O painel reúne atendimento, pedidos, conexão e conhecimento em uma única
                  superfície de trabalho para a equipe agir sem perder contexto.
                </p>
              </div>
            </div>

            {/* auto-fit em vez de `sm:grid-cols-3`: o painel esquerdo mede
                441px em 1024px de viewport (992 de grade × 1.05/2, menos o
                lg:px-10), o que dá tiles de 139px — apertado mas suficiente.
                Medindo o container o número de colunas acompanha a coluna
                real, e em 280px (celular) caem duas por linha em vez de três
                de 85px. */}
            <div className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-3">
              {[
                ["Atendimento", "Fila viva e ações rápidas"],
                ["Pedidos", "Conferência humana, sem ruído"],
                ["Conexão", "WhatsApp pronto para operar"],
              ].map(([title, desc]) => (
                <div
                  key={title}
                  className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur"
                >
                  <div className="text-sm font-semibold text-white">{title}</div>
                  <div className="mt-1 text-xs leading-5 text-slate-300">{desc}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="bg-white/80 px-6 py-8 sm:px-8 lg:px-10 lg:py-10 dark:bg-slate-950/80">
          <div className="mb-8 flex items-center gap-3">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-emerald-500 text-white shadow-[0_18px_40px_rgba(16,185,129,0.22)]">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 2L2 22h20L12 2z" />
              </svg>
            </span>
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                Painel Zelman System
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Entre para gerenciar o atendimento.
              </p>
            </div>
          </div>

          <LoginForm proximo={proximo ?? "/"} />
        </div>
      </div>
    </div>
  );
}
