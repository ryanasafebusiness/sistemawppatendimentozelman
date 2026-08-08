import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ proximo?: string }>;
}) {
  const { proximo } = await searchParams;

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-sm">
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
          <div className="text-center">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Painel Zelman System
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 dark:text-slate-500">Entre para gerenciar o atendimento.</p>
          </div>
        </div>

        <div className="rounded-[1.5rem] bg-white dark:bg-slate-950 p-6 shadow-sm ring-1 ring-slate-900/5 dark:ring-slate-100/10">
          <LoginForm proximo={proximo ?? "/"} />
        </div>
      </div>
    </div>
  );
}
