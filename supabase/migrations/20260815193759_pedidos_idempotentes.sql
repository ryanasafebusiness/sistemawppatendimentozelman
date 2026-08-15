-- Idempotência de pedidos vindos do n8n/Layla.
--
-- O n8n reexecuta nós em caso de falha de rede, e o LLM às vezes chama a
-- mesma tool duas vezes na mesma conversa. Sem chave única no banco, cada
-- retentativa virava um pedido duplicado — e a corrida entre duas execuções
-- simultâneas não é resolvível só no JS (SELECT-antes-de-INSERT não é atômico).
--
-- Índice PARCIAL: `shopee_order_id` é nullable e vários NULLs são legítimos
-- (o cliente ainda não mandou o ID da compra do frete). Um índice único comum
-- toleraria os NULLs no Postgres, mas o parcial deixa a intenção explícita e
-- é menor.
create unique index if not exists orders_shopee_order_id_unico
  on public.orders (shopee_order_id)
  where shopee_order_id is not null;

-- Suporta a janela de deduplicação de ~60s usada quando o pedido chega sem
-- `shopee_order_id` (não há chave para deduplicar, então o critério é
-- "mesmo sender, agora há pouco").
create index if not exists orders_sender_created_at_idx
  on public.orders (sender, created_at desc);
