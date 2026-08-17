-- Reconciliacao do historico: esta migration replica a mesma alteracao de
-- `20260815000000_add_attention_resolved_at_to_conversations`, mas com a
-- versao que ja aparece registrada no Supabase remoto.
--
-- A coluna ja existe; `if not exists` torna esta etapa idempotente e segura.
alter table public.conversations
  add column if not exists attention_resolved_at timestamptz;
