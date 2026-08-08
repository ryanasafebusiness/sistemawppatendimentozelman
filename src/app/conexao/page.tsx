import { carregarEstadoAction } from "./actions";
import { ConexaoClient } from "./conexao-client";

export const dynamic = "force-dynamic";

export default async function ConexaoPage() {
  const resultado = await carregarEstadoAction();

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">Conexão</h1>
      <p className="mt-1 mb-6 text-sm text-slate-500 dark:text-slate-400 dark:text-slate-500">
        Instância do WhatsApp que a Zelman System usa para conversar com os clientes.
      </p>

      <ConexaoClient
        estadoInicial={resultado.ok ? resultado.estado : null}
        erroInicial={resultado.ok ? null : resultado.error}
      />
    </div>
  );
}
