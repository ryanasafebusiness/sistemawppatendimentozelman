# Banco — Painel Zelman System

Projeto Supabase: `vvdypgoarnsrevgmeume` (região `ca-central-1`, Postgres 17).

Todo acesso do painel passa pela **service role**, sempre server-side
(`src/lib/supabase.ts`, marcado com `server-only`). Por isso **todas as tabelas
têm RLS ligado e nenhuma policy**: isso é intencional — a chave publishable
(usada só pelo fluxo de login) não enxerga nada. O linter do Supabase reporta
isso como `rls_enabled_no_policy` nível INFO; é o comportamento desejado, não um
alerta a corrigir.

## Recriar o banco do zero

```bash
supabase link --project-ref <ref>
supabase db push
```

As migrations em `migrations/` aplicam em ordem de nome de arquivo, e o nome de
cada arquivo é `<version>_<name>.sql` casando exatamente com a linha
correspondente em `supabase_migrations.schema_migrations` do projeto remoto.
Isso é o que faz `db push` ser no-op contra produção.

> **Se você renomear ou reordenar um arquivo, `db push` volta a tentar
> aplicá-lo.** A version no nome do arquivo é a chave, não a data em que você
> escreveu a migration.

## O baseline

`20260806000000_baseline_schema_inicial.sql` não é uma migration histórica: é
reconstrução.

As tabelas `conversations`, `knowledge_rules`, `knowledge_documents`,
`product_embeddings` e `knowledge_embeddings` nunca passaram pelo sistema de
migrations — nasceram pelo SQL editor do dashboard. A primeira migration
registrada (`20260806202656`) já faz `alter table conversations` assumindo que
ela existe, então aplicar o histórico num banco vazio falhava na quarta
migration.

O baseline foi derivado do schema vivo em 2026-08-15, removendo as colunas que
migrations posteriores adicionam (`conversations.last_receipt_url` e
`conversations.needs_attention`), e foi inserido em
`supabase_migrations.schema_migrations` do projeto de produção como já aplicado.

## A reversão do multi-tenant

Entre 12 e 14 de agosto de 2026, o banco recebeu um sistema multi-tenant e
multi-agente completo: `companies`, `profiles`, `agents`, `agent_steps`,
`agent_handoffs`, `company_infos`, `company_id` em todas as tabelas, RAG
filtrado por empresa e modos de autonomia por agente.

`20260814203010_voltar_ao_sistema_original.sql` desfaz tudo isso e devolve o
banco ao formato single-tenant do commit `5d48dcc`. **A reversão foi
deliberada** — o código correspondente está preservado no branch
`multi-tenant`.

As migrations de ida continuam no histórico de propósito: elas precisam existir
para que a de volta consiga rodar num replay do zero (ela dropa tabelas que só
as de ida criam). Se um dia o multi-tenant voltar, o caminho é uma migration
nova, não editar as antigas.

## Schema atual

### `conversations` — estado de atendimento por conversa
A lista de conversas em si vem da UazAPI. Aqui fica só o que é do painel.

| coluna | notas |
| --- | --- |
| `sender` | PK. JID do WhatsApp. |
| `sender_digits` | **Coluna gerada** (`regexp_replace(sender, '\D', '', 'g')`), indexada. O mesmo contato chega como `@lid` de um lado e `@s.whatsapp.net` do outro; é por aqui que `encontrarConversa()` cruza os dois. |
| `paused` | Bot pausado nesta conversa. |
| `assumed_by` | Nome do atendente humano que assumiu. |
| `needs_attention` | A Layla escalou para um humano. |
| `last_receipt_url` | Última imagem recebida; `POST /api/n8n/pedidos` lê daqui. |
| `customer_name` | **Nunca preenchido** pelo painel. |
| `last_message_at` | **Vestigial.** Sempre NULL — a data da última mensagem vem do `wa_lastMsgTimestamp` da UazAPI, não do banco. Ver o `comment on column` na migration `20260815194340`. |

### `products` — catálogo
`price numeric(10,2)` (o PostgREST devolve como string; `src/lib/data/products.ts`
normaliza). `stock` é decrementado atomicamente pela RPC `decrementar_estoque`.

### `orders` — pedidos
`shopee_order_id` tem índice único parcial (`orders_shopee_order_id_unico`,
`where shopee_order_id is not null`) — é o que torna `POST /api/n8n/pedidos`
idempotente contra reexecução do n8n. `product_id` liga ao catálogo e
`unit_price` congela o preço no momento da venda. `stock_shortfall` guarda
quantas unidades faltaram quando a venda estourou o estoque.

### `knowledge_rules` / `knowledge_documents` — fontes do RAG
Regras curtas com título, e documentos `.txt`/`.md` com o conteúdo como texto
puro. Toda alteração dispara reindexação via webhook do n8n.

### `product_embeddings` / `knowledge_embeddings` — destino do RAG
`embedding vector(1536)` (text-embedding-3-small / ada-002), índice `ivfflat`
com `vector_cosine_ops` e `lists = 100`. Escritos pelos workflows de
reindexação do n8n, não pelo painel.

### `app_settings` — configuração em runtime
`key`/`value`. Guarda o token da instância UazAPI, a chave PIX e o link de
frete — trocáveis pela interface sem redeploy. Contém segredo, então nunca deve
ganhar policy de RLS.

## Funções

| função | o que faz |
| --- | --- |
| `match_documents` | Busca semântica em `product_embeddings`. Nome legado — o workflow do n8n chama por este nome. |
| `match_product_embeddings` | Idêntica à anterior. Existe porque o nome legado foi mantido em paralelo. |
| `match_knowledge_embeddings` | Busca semântica em `knowledge_embeddings`. |
| `decrementar_estoque` | Baixa de estoque atômica (`select ... for update`), nunca deixa negativo, devolve o faltante. |
| `set_updated_at` | Trigger `before update` em `conversations` e `knowledge_rules`. |

As três funções `match_*` estão com `search_path` mutável — o linter reporta
como WARN (`function_search_path_mutable`). Não foi corrigido.

## Extensões

`vector` está instalada no schema `public`. O linter recomenda movê-la para um
schema próprio (`extension_in_public`, WARN); mover exigiria acertar o
`search_path` dos workflows do n8n junto, então ficou como está.
