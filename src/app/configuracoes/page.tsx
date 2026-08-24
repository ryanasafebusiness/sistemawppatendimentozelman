import { carregarConfigAction } from "./actions";
import { ConfiguracoesClient } from "./configuracoes-client";

export const dynamic = "force-dynamic";

export default async function ConfiguracoesPage() {
  const resultado = await carregarConfigAction();

  return (
    <div className="mx-auto max-w-5xl">
      <ConfiguracoesClient
        estadoInicial={resultado.ok ? resultado.estado : { pixKey: null, shopeeFreteUrl: null }}
        erroInicial={resultado.ok ? null : resultado.error}
      />
    </div>
  );
}
