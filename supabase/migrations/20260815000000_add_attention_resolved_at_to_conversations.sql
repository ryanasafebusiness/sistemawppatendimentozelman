alter table public.conversations
  add column if not exists attention_resolved_at timestamptz;
