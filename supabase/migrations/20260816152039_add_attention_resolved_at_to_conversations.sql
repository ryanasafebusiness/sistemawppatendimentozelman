-- Guarda QUANDO a escalação foi resolvida, em vez de só apagar o
-- `needs_attention`. Sem isso, "resolvido agora" era indistinguível de "nunca
-- precisou", e a tela não tinha como confirmar a ação ao operador.
alter table public.conversations
  add column if not exists attention_resolved_at timestamptz;
