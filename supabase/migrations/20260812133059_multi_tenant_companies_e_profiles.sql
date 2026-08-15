-- Multi-tenant: cada linha do painel passa a pertencer a uma empresa.
-- A empresa "Zelman System" recebe tudo que já existe.

create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  active boolean not null default true,
  -- sha256 da chave que os workflows do n8n mandam no header x-api-key.
  -- A credencial É a identidade da empresa: não existe caminho para uma
  -- empresa gravar dado de outra.
  n8n_key_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.companies enable row level security;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  company_id uuid references public.companies(id) on delete cascade,
  email text,
  -- super_admin também tem company_id: ele opera um painel normal E enxerga /admin.
  role text not null default 'member' check (role in ('owner', 'member', 'super_admin')),
  created_at timestamptz not null default now()
);
create index if not exists profiles_company_id_idx on public.profiles (company_id);
alter table public.profiles enable row level security;

-- Empresa inicial + vínculo de quem já tem login.
insert into public.companies (name, slug)
values ('Zelman System', 'zelman')
on conflict (slug) do nothing;

insert into public.profiles (user_id, company_id, email, role)
select u.id, c.id, u.email, 'super_admin'
from auth.users u
cross join public.companies c
where c.slug = 'zelman'
on conflict (user_id) do nothing;
