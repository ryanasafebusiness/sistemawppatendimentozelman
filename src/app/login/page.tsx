import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ proximo?: string }>;
}) {
  const { proximo } = await searchParams;

  return (
    <main className="grid min-h-dvh bg-frost lg:grid-cols-[1.2fr_0.8fr]">
      <section className="flex min-h-[48vh] items-center justify-center border-b border-hairline bg-white px-6 py-16 text-center lg:min-h-dvh lg:border-r lg:border-b-0 lg:px-12">
        <div className="max-w-3xl">
          <div className="mx-auto mb-8 flex size-16 items-center justify-center rounded-lg border border-hairline bg-frost text-carbon">
            <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2L2 22h20L12 2z" />
            </svg>
          </div>
          <p className="mb-4 text-sm tracking-[-0.016em] text-ash">Zelman System</p>
          <h1 className="text-[40px] leading-[1.1] font-semibold tracking-[0.011em] text-balance text-carbon sm:text-[56px] sm:leading-[1.07]">
            Clareza para a operação inteira.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-[21px] leading-[1.24] font-light tracking-[-0.005em] text-graphite text-pretty">
            Atendimento, pedidos e conhecimento, organizados para a próxima decisão.
          </p>
        </div>
      </section>

      <section className="flex items-center justify-center px-6 py-14 sm:px-10 lg:px-14">
        <div className="w-full max-w-sm">
          <h2 className="text-[28px] leading-[1.18] font-semibold tracking-[0.007em] text-carbon">Acesse o painel</h2>
          <p className="mt-2 mb-8 text-[17px] leading-[1.47] tracking-[-0.016em] text-ash">
            Use sua conta da equipe Zelman.
          </p>
          <LoginForm proximo={proximo ?? "/"} />
        </div>
      </section>
    </main>
  );
}
