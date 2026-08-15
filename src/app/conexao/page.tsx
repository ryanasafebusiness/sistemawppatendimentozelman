import { carregarEstadoAction } from "./actions";
import { ConexaoClient } from "./conexao-client";

export const dynamic = "force-dynamic";

export default async function ConexaoPage() {
  const resultado = await carregarEstadoAction();

  return (
    <div className="mx-auto max-w-3xl">
      <ConexaoClient
        estadoInicial={resultado.ok ? resultado.estado : null}
        erroInicial={resultado.ok ? null : resultado.error}
      />
    </div>
  );
}
