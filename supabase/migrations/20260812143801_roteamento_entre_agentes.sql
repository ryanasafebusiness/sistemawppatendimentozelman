-- Roteamento: vários agentes atendendo, cada um com a sua especialidade.
alter table public.agents
  -- Quando esta conversa é para ele. É o texto que o roteador classifica.
  add column if not exists especialidade text not null default '',
  -- Janela de atendimento. Ambas nulas = 24h. A comparação acontece no
  -- servidor, em America/Sao_Paulo: uma janela 22:00–06:00 cruza a meia-noite
  -- e a lógica de virada fica num lugar só, em TypeScript.
  add column if not exists disponivel_de time,
  add column if not exists disponivel_ate time;

comment on column public.agents.is_primary is
  'Agente PADRÃO: recebe a conversa quando nenhuma especialidade casa, e atende sozinho as empresas com um agente só.';

-- Toda troca de dono de uma conversa deixa rastro. Sem isto, uma conversa que
-- mudou de persona três vezes é impossível de explicar depois.
create table if not exists public.agent_handoffs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  sender text not null,
  -- null quando é a entrada da conversa (ninguém atendia antes).
  de_agent_id uuid references public.agents(id) on delete set null,
  para_agent_id uuid references public.agents(id) on delete set null,
  motivo text,
  -- true = roteador/ferramenta do agente; false = atendente humano no painel.
  automatico boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists agent_handoffs_conversa_idx
  on public.agent_handoffs (company_id, sender, created_at desc);
alter table public.agent_handoffs enable row level security;
