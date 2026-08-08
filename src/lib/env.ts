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
  get UAZAPI_BASE_URL() {
    return required("UAZAPI_BASE_URL").replace(/\/+$/, "");
  },
  /**
   * Token da instância — apenas o VALOR INICIAL. O que vale é o gravado em
   * Configurações (tabela `app_settings`), que pode ser trocado pela interface
   * sem redeploy. Esta variável serve para o primeiro boot.
   */
  get UAZAPI_TOKEN() {
    return required("UAZAPI_TOKEN");
  },
  /**
   * Token de administrador. OPCIONAL e usado só para criar uma instância nova
   * pelo painel — nenhuma operação do dia a dia depende dele. Sem ele
   * configurado, o botão "Nova instância" simplesmente não aparece.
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
