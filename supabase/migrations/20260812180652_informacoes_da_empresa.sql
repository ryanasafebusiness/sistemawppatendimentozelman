-- Configurações deixam de ser dois campos fixos ("chave PIX" e "link de frete
-- da Shopee") e viram uma lista de informações que a empresa define. Os campos
-- comuns continuam existindo como chaves reservadas, mas nenhum é obrigatório.
create table if not exists public.company_infos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  -- Slug estável. Os campos comuns usam chaves reservadas ('pix', 'horario',
  -- 'site', 'endereco'); as livres derivam do rótulo. É por aqui que a rota
  -- legada continua achando o PIX e o frete.
  chave text not null,
  -- O nome que o AGENTE lê. É o que faz a informação ser usável sem código:
  -- a persona diz "mande o link de frete" e o agente acha pelo rótulo.
  rotulo text not null,
  valor text not null default '',
  ordem integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists company_infos_chave_unica
  on public.company_infos (company_id, chave);
create index if not exists company_infos_ordem_idx
  on public.company_infos (company_id, ordem);
alter table public.company_infos enable row level security;

-- Migra o que já estava em app_settings, sem perder valor.
insert into public.company_infos (company_id, chave, rotulo, valor, ordem)
select company_id, 'pix', 'Chave PIX', value, 0
from public.app_settings
where key = 'pix_key' and coalesce(value, '') <> ''
on conflict (company_id, chave) do nothing;

insert into public.company_infos (company_id, chave, rotulo, valor, ordem)
select company_id, 'frete', 'Link de frete (Shopee)', value, 10
from public.app_settings
where key = 'shopee_frete_url' and coalesce(value, '') <> ''
on conflict (company_id, chave) do nothing;

select chave, rotulo, left(valor, 12) || '…' as valor from public.company_infos order by ordem;
