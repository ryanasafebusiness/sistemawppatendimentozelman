-- Baixa de estoque na venda.
--
-- Quantas unidades do pedido NÃO puderam sair do estoque. A venda já aconteceu
-- no WhatsApp, então o pedido é criado de qualquer jeito; o furo fica registrado
-- aqui para a conferência humana na aba Pedidos.
alter table public.orders
  add column if not exists stock_shortfall integer not null default 0;

-- Decremento atômico. Read-modify-write no JS deixaria duas vendas simultâneas
-- do último item baixarem o mesmo estoque duas vezes (estoque negativo ou
-- venda fantasma). Aqui o `for update` serializa as transações concorrentes na
-- linha do produto, e o `greatest(..., 0)` garante que o estoque chega a 0 mas
-- nunca abaixo.
create or replace function public.decrementar_estoque(
  p_product_id uuid,
  p_quantidade integer
)
returns table (
  estoque_anterior integer,
  estoque_atual integer,
  faltante integer
)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_anterior integer;
  v_novo integer;
begin
  if p_product_id is null or p_quantidade is null or p_quantidade <= 0 then
    return;
  end if;

  select stock into v_anterior
    from public.products
   where id = p_product_id
     for update;

  if not found then
    return;
  end if;

  v_novo := greatest(v_anterior - p_quantidade, 0);

  update public.products
     set stock = v_novo,
         updated_at = now()
   where id = p_product_id;

  return query select v_anterior, v_novo, greatest(p_quantidade - v_anterior, 0);
end;
$$;
