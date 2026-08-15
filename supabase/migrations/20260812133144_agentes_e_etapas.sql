-- Agentes: a persona sai do workflow do n8n e passa a ser dado da empresa.
create table if not exists public.agents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  description text,
  persona text not null default '',
  model text not null default 'claude-sonnet-5',
  -- Flags das ferramentas que o agente pode usar. Chaves conhecidas em
  -- src/lib/agent-tools.ts — jsonb para não precisar de migração a cada
  -- ferramenta nova.
  tools jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  -- O agente que atende o WhatsApp da empresa. Só um por empresa.
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists agents_company_idx on public.agents (company_id, name);
create unique index if not exists agents_um_principal_por_empresa
  on public.agents (company_id) where is_primary;
alter table public.agents enable row level security;

-- Etapas do fluxo: lista ordenada de "quando <gatilho>, faça <acao>".
create table if not exists public.agent_steps (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  ordem integer not null default 0,
  titulo text not null,
  gatilho text not null default '',
  condicao text,
  acao text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists agent_steps_agente_ordem_idx
  on public.agent_steps (agent_id, ordem);
alter table public.agent_steps enable row level security;

-- Qual agente está tocando a conversa. Hoje sempre o principal; a coluna
-- deixa a porta aberta para roteamento sem outra migração.
alter table public.conversations
  add column if not exists agent_id uuid references public.agents(id) on delete set null;
