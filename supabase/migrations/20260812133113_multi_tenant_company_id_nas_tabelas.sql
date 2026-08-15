-- company_id em tudo, com backfill para a empresa que já existe.
do $$
declare
  zelman uuid;
  t text;
begin
  select id into zelman from public.companies where slug = 'zelman';

  foreach t in array array[
    'products', 'orders', 'knowledge_rules', 'knowledge_documents',
    'conversations', 'app_settings', 'product_embeddings', 'knowledge_embeddings'
  ] loop
    execute format('alter table public.%I add column if not exists company_id uuid', t);
    execute format('update public.%I set company_id = $1 where company_id is null', t) using zelman;
    execute format('alter table public.%I alter column company_id set not null', t);
    execute format(
      'alter table public.%I drop constraint if exists %I, '
      'add constraint %I foreign key (company_id) references public.companies(id) on delete cascade',
      t, t || '_company_id_fkey', t || '_company_id_fkey'
    );
  end loop;
end $$;

-- O mesmo número pode falar com duas empresas: o sender sozinho deixa de
-- identificar uma conversa.
alter table public.conversations drop constraint if exists conversations_pkey;
alter table public.conversations add primary key (company_id, sender);

-- Mesma coisa para as configurações: 'pix_key' é por empresa.
alter table public.app_settings drop constraint if exists app_settings_pkey;
alter table public.app_settings add primary key (company_id, key);

create index if not exists products_company_name_idx
  on public.products (company_id, name);
create index if not exists orders_company_created_idx
  on public.orders (company_id, created_at desc);
create index if not exists conversations_company_last_message_idx
  on public.conversations (company_id, last_message_at desc nulls last);
create index if not exists knowledge_rules_company_idx
  on public.knowledge_rules (company_id);
create index if not exists knowledge_documents_company_idx
  on public.knowledge_documents (company_id);
create index if not exists product_embeddings_company_idx
  on public.product_embeddings (company_id);
create index if not exists knowledge_embeddings_company_idx
  on public.knowledge_embeddings (company_id);
