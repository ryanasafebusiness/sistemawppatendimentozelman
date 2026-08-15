-- Reverte o banco para o formato single-tenant do commit 5d48dcc.
-- O trabalho multi-tenant fica preservado no branch `multi-tenant`.

-- 1. Antes de apagar: se a tela nova tiver editado a chave PIX ou o link de
-- frete, o valor volta para onde o código original os lê. (Conferido: hoje já
-- são iguais, então isto é rede de segurança, não correção.)
update public.app_settings a
set value = i.valor, updated_at = now()
from public.company_infos i
where i.company_id = a.company_id
  and a.key = case i.chave when 'pix' then 'pix_key' when 'frete' then 'shopee_frete_url' end
  and coalesce(i.valor, '') <> ''
  and coalesce(a.value, '') is distinct from i.valor;

-- 2. Sai o escopo de empresa. Dropar a coluna derruba junto a PK composta e a
-- FK para companies — por isso vem antes de apagar a tabela.
alter table public.products drop column if exists company_id;
alter table public.orders drop column if exists company_id;
alter table public.knowledge_rules drop column if exists company_id;
alter table public.knowledge_documents drop column if exists company_id;
alter table public.product_embeddings drop column if exists company_id;
alter table public.knowledge_embeddings drop column if exists company_id;

drop index if exists public.app_settings_uazapi_token_unico;
alter table public.app_settings drop column if exists company_id;
alter table public.app_settings add primary key (key);

alter table public.conversations
  drop column if exists company_id,
  drop column if exists agent_id,
  drop column if exists rascunho,
  drop column if exists rascunho_em;
alter table public.conversations add primary key (sender);

-- 3. O trigger que espelhava a empresa no metadata dos embeddings.
drop trigger if exists espelhar_empresa on public.product_embeddings;
drop trigger if exists espelhar_empresa on public.knowledge_embeddings;
drop function if exists public.espelhar_empresa_no_metadata();

-- 4. As buscas do RAG voltam a filtrar só pelo metadata, sem porta de empresa.
create or replace function public.match_documents(
  query_embedding vector, match_count integer default null, filter jsonb default '{}'::jsonb
)
returns table(id uuid, content text, metadata jsonb, similarity double precision)
language plpgsql as $function$
#variable_conflict use_column
begin
  return query
  select id, content, metadata,
         1 - (product_embeddings.embedding <=> query_embedding) as similarity
  from product_embeddings
  where metadata @> filter
  order by product_embeddings.embedding <=> query_embedding
  limit match_count;
end;
$function$;

create or replace function public.match_product_embeddings(
  query_embedding vector, match_count integer default null, filter jsonb default '{}'::jsonb
)
returns table(id uuid, content text, metadata jsonb, similarity double precision)
language plpgsql as $function$
#variable_conflict use_column
begin
  return query
  select id, content, metadata,
         1 - (product_embeddings.embedding <=> query_embedding) as similarity
  from product_embeddings
  where metadata @> filter
  order by product_embeddings.embedding <=> query_embedding
  limit match_count;
end;
$function$;

create or replace function public.match_knowledge_embeddings(
  query_embedding vector, match_count integer default null, filter jsonb default '{}'::jsonb
)
returns table(id uuid, content text, metadata jsonb, similarity double precision)
language plpgsql as $function$
#variable_conflict use_column
begin
  return query
  select id, content, metadata,
         1 - (knowledge_embeddings.embedding <=> query_embedding) as similarity
  from knowledge_embeddings
  where metadata @> filter
  order by knowledge_embeddings.embedding <=> query_embedding
  limit match_count;
end;
$function$;

-- 5. As tabelas que só existiam no multi-tenant. `profiles` some, mas o
-- usuário em auth.users continua — o login do painel segue funcionando.
drop table if exists public.agent_handoffs;
drop table if exists public.agent_steps;
drop table if exists public.agents;
drop table if exists public.company_infos;
drop table if exists public.profiles;
drop table if exists public.companies;
