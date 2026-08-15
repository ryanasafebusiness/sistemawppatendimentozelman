alter table public.orders
  add column if not exists product_id uuid references public.products(id) on delete set null,
  add column if not exists unit_price numeric(10,2);
