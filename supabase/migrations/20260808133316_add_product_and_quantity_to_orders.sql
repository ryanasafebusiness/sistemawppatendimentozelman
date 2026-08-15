alter table public.orders
  add column if not exists product_name text,
  add column if not exists quantity integer;
