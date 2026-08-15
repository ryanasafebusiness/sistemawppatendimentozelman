create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  price numeric(10,2) not null,
  stock integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Mesmo padrão das outras tabelas do projeto: RLS ligado e sem policies,
-- então só a service role (usada pelo painel e pelo n8n) enxerga os dados.
alter table public.products enable row level security;
