-- O RAG passa a filtrar pela COLUNA company_id, não pelo metadata.
--
-- O nó vectorStoreSupabase do n8n só sabe mandar um filtro de metadata, e o
-- `company_id` que a migração multi-tenant criou é uma coluna — então o filtro
-- não achava nada. Em vez de depender de o workflow de indexação lembrar de
-- copiar o id para dentro do jsonb (o que dá silenciosamente errado quando
-- alguém esquece), as funções passam a traduzir: tiram `company_id` do filtro
-- e comparam com a coluna, que é NOT NULL e tem FK.
--
-- FALHA FECHADA de propósito: sem `company_id` no filtro, a busca devolve
-- ZERO linhas em vez de tudo. Uma configuração errada vira "o agente não achou
-- o produto", que é chato; a alternativa seria o agente responder com o
-- catálogo de outra empresa, que é inaceitável.
--
-- O resto do filtro continua valendo sobre o metadata, como antes.

create or replace function public.match_documents(
  query_embedding vector,
  match_count integer default null,
  filter jsonb default '{}'::jsonb
)
returns table(id uuid, content text, metadata jsonb, similarity double precision)
language plpgsql
as $function$
#variable_conflict use_column
declare
  empresa uuid := nullif(filter->>'company_id', '')::uuid;
  resto jsonb := filter - 'company_id';
begin
  if empresa is null then
    return;
  end if;

  return query
  select id, content, metadata,
         1 - (product_embeddings.embedding <=> query_embedding) as similarity
  from product_embeddings
  where product_embeddings.company_id = empresa
    and metadata @> resto
  order by product_embeddings.embedding <=> query_embedding
  limit match_count;
end;
$function$;

create or replace function public.match_product_embeddings(
  query_embedding vector,
  match_count integer default null,
  filter jsonb default '{}'::jsonb
)
returns table(id uuid, content text, metadata jsonb, similarity double precision)
language plpgsql
as $function$
#variable_conflict use_column
declare
  empresa uuid := nullif(filter->>'company_id', '')::uuid;
  resto jsonb := filter - 'company_id';
begin
  if empresa is null then
    return;
  end if;

  return query
  select id, content, metadata,
         1 - (product_embeddings.embedding <=> query_embedding) as similarity
  from product_embeddings
  where product_embeddings.company_id = empresa
    and metadata @> resto
  order by product_embeddings.embedding <=> query_embedding
  limit match_count;
end;
$function$;

create or replace function public.match_knowledge_embeddings(
  query_embedding vector,
  match_count integer default null,
  filter jsonb default '{}'::jsonb
)
returns table(id uuid, content text, metadata jsonb, similarity double precision)
language plpgsql
as $function$
#variable_conflict use_column
declare
  empresa uuid := nullif(filter->>'company_id', '')::uuid;
  resto jsonb := filter - 'company_id';
begin
  if empresa is null then
    return;
  end if;

  return query
  select id, content, metadata,
         1 - (knowledge_embeddings.embedding <=> query_embedding) as similarity
  from knowledge_embeddings
  where knowledge_embeddings.company_id = empresa
    and metadata @> resto
  order by knowledge_embeddings.embedding <=> query_embedding
  limit match_count;
end;
$function$;

-- Segunda tranca, do lado da ESCRITA: o metadata sempre carrega o company_id,
-- espelhado da coluna. Assim o workflow de indexação não precisa lembrar, e o
-- dado fica auto-descritivo para quem olhar a tabela direto.
create or replace function public.espelhar_empresa_no_metadata()
returns trigger
language plpgsql
as $$
begin
  new.metadata := coalesce(new.metadata, '{}'::jsonb)
    || jsonb_build_object('company_id', new.company_id::text);
  return new;
end;
$$;

drop trigger if exists espelhar_empresa on public.product_embeddings;
create trigger espelhar_empresa before insert or update on public.product_embeddings
  for each row execute function public.espelhar_empresa_no_metadata();

drop trigger if exists espelhar_empresa on public.knowledge_embeddings;
create trigger espelhar_empresa before insert or update on public.knowledge_embeddings
  for each row execute function public.espelhar_empresa_no_metadata();
