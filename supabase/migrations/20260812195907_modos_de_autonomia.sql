-- Três modos de autonomia por agente.
--
-- Antes existiam dois estados implícitos: bot ligado ou pausado. Quem está
-- começando quer um meio-termo — "responda, mas me mostre antes de enviar" —
-- e não tinha como pedir.
--
-- O padrão é 'automatico' porque é o comportamento atual: nenhum agente que
-- já existe muda de conduta por causa desta migração.
alter table public.agents
  add column if not exists autonomia text not null default 'automatico'
    check (autonomia in ('sugerir', 'copiloto', 'automatico'));

comment on column public.agents.autonomia is
  'sugerir = redige e espera o humano enviar; copiloto = envia o rotineiro e pede aprovação no resto; automatico = envia tudo.';

-- Onde o rascunho do modo "sugerir" espera o humano. Um por conversa: o agente
-- responde uma vez por rajada de mensagens, então um segundo rascunho
-- substitui o primeiro em vez de enfileirar.
alter table public.conversations
  add column if not exists rascunho text,
  add column if not exists rascunho_em timestamptz;
