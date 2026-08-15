-- `encontrarConversa()` precisa achar a conversa pelos DÍGITOS do telefone: o
-- mesmo contato chega como `@lid` de um lado e `@s.whatsapp.net` do outro, e
-- os dois formatos convivem na mesma tabela.
--
-- Até agora esse cruzamento era feito em JavaScript, carregando a tabela
-- inteira a cada mensagem que o agente processa (rotas /api/n8n/*). Coluna
-- gerada + índice trocam isso por um lookup.
--
-- GENERATED ... STORED em vez de trigger: não existe caminho para
-- dessincronizar do `sender`, nem em INSERT nem em UPDATE.
alter table public.conversations
  add column if not exists sender_digits text
  generated always as (regexp_replace(sender, '\D', '', 'g')) stored;

-- Não é único de propósito: `@lid` e `@s.whatsapp.net` do mesmo número são
-- duas linhas legítimas com os mesmos dígitos.
create index if not exists conversations_sender_digits_idx
  on public.conversations (sender_digits);

comment on column public.conversations.last_message_at is
  'VESTIGIAL: o painel nunca escreve aqui — a data da última mensagem vem da UazAPI (wa_lastMsgTimestamp), não do banco. Está sempre NULL. Ver src/lib/data/atendimento.ts.';
