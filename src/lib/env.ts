import "server-only";

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Variável de ambiente ausente: ${name}. Preencha o .env.local (veja .env.example).`,
    );
  }
  return value;
}

export const env = {
  get SUPABASE_URL() {
    return required("SUPABASE_URL");
  },
  get SUPABASE_SERVICE_ROLE_KEY() {
    return required("SUPABASE_SERVICE_ROLE_KEY");
  },
  /**
   * Base do n8n — hospeda o workflow "layla" (agente de WhatsApp) e os
   * webhooks de reindexação do RAG (layla-reindex-produtos/conhecimento).
   * Até 2026-08-07 isso estava dividido em dois n8n diferentes; unificado
   * num só depois de achar que a reindexação estava quebrada por causa
   * disso.
   */
  get N8N_BASE_URL() {
    return required("N8N_BASE_URL").replace(/\/+$/, "");
  },
  /**
   * Servidor UazAPI padrão. OPCIONAL: serve de valor inicial para quem sobe o
   * painel do zero. O que vale é o gravado na aba Conexão (`app_settings`),
   * trocável pela interface sem redeploy — inclusive para apontar para outro
   * provedor.
   */
  get UAZAPI_BASE_URL() {
    const v = process.env.UAZAPI_BASE_URL?.trim();
    return v ? v.replace(/\/+$/, "") : null;
  },
  /**
   * Token de administrador da conta UazAPI. É ele que permite LISTAR as
   * instâncias para você escolher qual conectar na aba Conexão.
   *
   * Opcional: sem ele a lista não aparece e a tela cai no modo manual (colar
   * o token da instância). Nenhuma operação do dia a dia depende dele — as
   * chamadas de conversa usam o token da instância escolhida.
   *
   * Não existe mais `UAZAPI_TOKEN`: o painel não sobe com instância nenhuma
   * pré-selecionada. Quem escolhe é o operador, pela interface.
   */
  get UAZAPI_ADMIN_TOKEN() {
    return process.env.UAZAPI_ADMIN_TOKEN?.trim() || null;
  },
  /**
   * Segredo que a Layla (n8n) manda no header `x-api-key` para ler/gravar o
   * pause de uma conversa. Não é sessão de usuário — é chamada de máquina.
   */
  get N8N_API_SECRET() {
    return required("N8N_API_SECRET");
  },
};
