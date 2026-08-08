/**
 * Chaves públicas do Supabase — usadas pelo fluxo de login, tanto no browser
 * quanto no servidor. São seguras de expor: dão acesso apenas ao que a RLS
 * permitir, e nenhuma das tabelas do painel tem policy liberando isso.
 *
 * Nada aqui é `server-only`: este módulo roda nos dois lados de propósito.
 */
export const publicEnv = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL!,
  supabaseKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
};
