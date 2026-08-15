create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  sender text not null,
  customer_name text,
  shopee_order_id text,
  receipt_image_url text,
  created_at timestamptz not null default now()
);

alter table public.orders enable row level security;
