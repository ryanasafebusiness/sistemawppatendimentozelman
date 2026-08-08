import { carregarConfigAction } from "./actions";
import { ConfiguracoesClient } from "./configuracoes-client";

export const dynamic = "force-dynamic";

export default async function ConfiguracoesPage() {
  const resultado = await carregarConfigAction();

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
        Configurações
      </h1>
      <p className="mt-1 mb-6 text-sm text-slate-500 dark:text-slate-400">
        Chave PIX e link de frete que a Layla usa na conversa com o cliente.
      </p>

      <ConfiguracoesClient
        estadoInicial={resultado.ok ? resultado.estado : { pixKey: null, shopeeFreteUrl: null }}
        erroInicial={resultado.ok ? null : resultado.error}
      />
    </div>
  );
}
