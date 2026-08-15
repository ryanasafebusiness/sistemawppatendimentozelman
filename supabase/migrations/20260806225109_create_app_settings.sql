-- Configurações do painel que precisam ser trocadas em runtime, sem redeploy.
-- Guarda segredos (token da instância UazAPI), então fica restrita à service
-- role: RLS ligado e sem nenhuma policy, igual às outras tabelas do projeto.
create table if not exists public.app_settings (
  key text primary key,
  value text,
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;
