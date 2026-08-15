create or replace function public.match_documents (
  query_embedding vector(1536),
  match_count int default null,
  filter jsonb default '{}'
) returns table (
  id uuid,
  content text,
  metadata jsonb,
  similarity float
)
language plpgsql
as $$
#variable_conflict use_column
begin
  return query
  select
    id,
    content,
    metadata,
    1 - (product_embeddings.embedding <=> query_embedding) as similarity
  from product_embeddings
  where metadata @> filter
  order by product_embeddings.embedding <=> query_embedding
  limit match_count;
end;
$$;

create or replace function public.match_knowledge_embeddings (
  query_embedding vector(1536),
  match_count int default null,
  filter jsonb default '{}'
) returns table (
  id uuid,
  content text,
  metadata jsonb,
  similarity float
)
language plpgsql
as $$
#variable_conflict use_column
begin
  return query
  select
    id,
    content,
    metadata,
    1 - (knowledge_embeddings.embedding <=> query_embedding) as similarity
  from knowledge_embeddings
  where metadata @> filter
  order by knowledge_embeddings.embedding <=> query_embedding
  limit match_count;
end;
$$;
