create extension if not exists pgcrypto;
create table if not exists public.products (
 id uuid primary key default gen_random_uuid(),
 name text not null,
 description text,
 price numeric(12,2) not null default 0 check(price >= 0),
 stock_quantity integer not null default 0 check(stock_quantity >= 0),
 image_url text,
 category text,
 active boolean not null default true,
 created_at timestamptz not null default now()
);
create table if not exists public.orders (
 id uuid primary key default gen_random_uuid(),
 customer_name text not null,
 phone text not null,
 address text not null,
 status text not null default 'pending' check(status in ('pending','confirmed','shipped','delivered','cancelled')),
 total_amount numeric(12,2) not null default 0 check(total_amount >= 0),
 payment_method text not null default 'COD',
 items jsonb not null default '[]'::jsonb,
 created_at timestamptz not null default now()
);
alter table public.products enable row level security;
alter table public.orders enable row level security;
create policy "Admins manage products" on public.products for all to authenticated using (true) with check (true);
create policy "Admins manage orders" on public.orders for all to authenticated using (true) with check (true);
create policy "Public read active products" on public.products for select to anon using (active = true);
