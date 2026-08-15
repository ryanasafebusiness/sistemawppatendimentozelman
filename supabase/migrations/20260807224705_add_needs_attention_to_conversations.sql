alter table public.conversations add column if not exists needs_attention boolean not null default false;
