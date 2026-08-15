-- BASELINE — reconstruído a partir do banco vivo em 2026-08-15.
--
-- Por que este arquivo existe: as tabelas abaixo nunca passaram pelo sistema
-- de migrations. Elas nasceram pelo SQL editor do dashboard, e a primeira
-- migration registrada (20260806202656) já faz `alter table conversations`
-- assumindo que ela existe. Sem este baseline, aplicar o histórico num banco
-- vazio falha na quarta migration.
--
-- O conteúdo foi derivado do schema atual, removendo as colunas que as
-- migrations posteriores adicionam (`conversations.last_receipt_url` em
-- 20260807212327 e `conversations.needs_attention` em 20260807224705) — elas
-- entram no lugar certo do histórico, não aqui.
--
-- Ele já está marcado como aplicado em `supabase_migrations.schema_migrations`
-- do projeto de produção, então `supabase db push` não tenta rodá-lo lá.

create extension if not exists vector;

-- Toca `updated_at` em todo UPDATE. As tabelas que não têm essa coluna
-- (knowledge_documents, orders, product/knowledge_embeddings) não usam.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $function$
begin
  new.updated_at = now();
  return new;
end;
$function$;

/* ------------------------------- conversas ------------------------------- */

-- Estado de atendimento por conversa do WhatsApp. A lista de conversas em si
-- vem da UazAPI; aqui fica só o que é do painel (pausa, quem assumiu).
-- `sender` é o JID do WhatsApp e serve de chave primária.
create table if not exists public.conversations (
  sender text primary key,
  customer_name text,
  paused boolean not null default false,
  assumed_by text,
  last_message_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.conversations enable row level security;

drop trigger if exists trg_conversations_updated_at on public.conversations;
create trigger trg_conversations_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

/* ------------------------------ conhecimento ----------------------------- */

-- Regras de negócio curtas com título (política de troca, horário, etc).
create table if not exists public.knowledge_rules (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  content text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.knowledge_rules enable row level security;

drop trigger if exists trg_knowledge_rules_updated_at on public.knowledge_rules;
create trigger trg_knowledge_rules_updated_at
  before update on public.knowledge_rules
  for each row execute function public.set_updated_at();

-- Documentos .txt/.md com o conteúdo extraído como texto puro.
create table if not exists public.knowledge_documents (
  id uuid primary key default gen_random_uuid(),
  filename text not null,
  content text not null,
  active boolean not null default true,
  uploaded_at timestamptz not null default now()
);
alter table public.knowledge_documents enable row level security;

/* --------------------------------- RAG ---------------------------------- */

-- Destino da reindexação disparada pelo painel (src/lib/reindex.ts → n8n).
-- 1536 dimensões = text-embedding-3-small / ada-002.
create table if not exists public.product_embeddings (
  id uuid primary key default gen_random_uuid(),
  content text,
  metadata jsonb,
  embedding vector(1536)
);
alter table public.product_embeddings enable row level security;

create index if not exists product_embeddings_embedding_idx
  on public.product_embeddings using ivfflat (embedding vector_cosine_ops) with (lists = '100');

create table if not exists public.knowledge_embeddings (
  id uuid primary key default gen_random_uuid(),
  content text,
  metadata jsonb,
  embedding vector(1536)
);
alter table public.knowledge_embeddings enable row level security;

create index if not exists knowledge_embeddings_idx
  on public.knowledge_embeddings using ivfflat (embedding vector_cosine_ops) with (lists = '100');
