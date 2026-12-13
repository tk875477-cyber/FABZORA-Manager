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
alter table public.products add column if not exists stock_quantity integer not null default 0;
alter table public.products add column if not exists active boolean not null default true;
alter table public.products add column if not exists image_url text;
alter table public.products add column if not exists category text;
alter table public.products add column if not exists description text;
alter table public.orders add column if not exists items jsonb not null default '[]'::jsonb;
alter table public.orders add column if not exists total_amount numeric(12,2) not null default 0;

alter table public.orders add column if not exists order_no text;
alter table public.orders add column if not exists district text;
alter table public.orders add column if not exists payment_method text not null default 'COD';
alter table public.orders enable row level security;
alter table public.products enable row level security;
drop policy if exists "Admins manage products" on public.products;
create policy "Admins manage products" on public.products for all to authenticated using (true) with check (true);
drop policy if exists "Admins manage orders" on public.orders;
create policy "Admins manage orders" on public.orders for all to authenticated using (true) with check (true);
drop policy if exists "Public read active products" on public.products;
create policy "Public read active products" on public.products for select to anon using (active = true);
drop policy if exists "Public can place COD orders" on public.orders;
create policy "Public can place COD orders" on public.orders for insert to anon with check (status = 'pending' and payment_method = 'COD');
insert into storage.buckets (id, name, public) values ('product-images','product-images',true)
on conflict (id) do update set public = true;
drop policy if exists "Public can view product images" on storage.objects;
create policy "Public can view product images" on storage.objects for select to anon, authenticated using (bucket_id = 'product-images');
drop policy if exists "Admins upload product images" on storage.objects;
create policy "Admins upload product images" on storage.objects for insert to authenticated with check (bucket_id = 'product-images');

-- Extended manager tables and order tracking
create table if not exists public.categories (id uuid primary key default gen_random_uuid(), name text not null unique, image_url text, created_at timestamptz not null default now());
create table if not exists public.courier_accounts (id uuid primary key default gen_random_uuid(), provider text not null unique check(provider in ('Pathao','Carrybee')), merchant_id text, note text, enabled boolean not null default true, created_at timestamptz not null default now());
create table if not exists public.website_connections (id uuid primary key default gen_random_uuid(), name text not null, url text not null, created_at timestamptz not null default now());
alter table public.orders add column if not exists courier text;
alter table public.orders add column if not exists tracking_id text;
alter table public.orders add column if not exists tracking_url text;
alter table public.categories enable row level security;
alter table public.courier_accounts enable row level security;
alter table public.website_connections enable row level security;
drop policy if exists "Admins manage categories" on public.categories;
create policy "Admins manage categories" on public.categories for all to authenticated using (true) with check (true);
drop policy if exists "Admins manage courier accounts" on public.courier_accounts;
create policy "Admins manage courier accounts" on public.courier_accounts for all to authenticated using (true) with check (true);
drop policy if exists "Admins manage website connections" on public.website_connections;
create policy "Admins manage website connections" on public.website_connections for all to authenticated using (true) with check (true);

-- Optional homepage cover image managed from the FABZORA Manager app
create table if not exists public.storefront_settings (
  key text primary key,
  value text,
  updated_at timestamptz not null default now()
);
alter table public.storefront_settings enable row level security;
drop policy if exists "Public can read storefront settings" on public.storefront_settings;
create policy "Public can read storefront settings" on public.storefront_settings for select to anon, authenticated using (true);
drop policy if exists "Admins manage storefront settings" on public.storefront_settings;
create policy "Admins manage storefront settings" on public.storefront_settings for all to authenticated using (true) with check (true);


-- Encrypted courier API credentials are only accessed by the courier-api Edge Function
-- using the Supabase service role. Do not add client-side SELECT/INSERT policies.
create table if not exists public.courier_api_credentials (
  provider text primary key check (provider in ('Pathao','Carrybee')),
  encrypted_payload text not null,
  iv text not null,
  connected boolean not null default false,
  verified boolean not null default false,
  last_test_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.courier_api_credentials enable row level security;

-- Explicit SQL privileges for the authenticated Manager app.
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.categories to authenticated;
drop policy if exists "Admins manage categories" on public.categories;
create policy "Admins manage categories"
  on public.categories
  for all
  to authenticated
  using (true)
  with check (true);

-- Explicit privileges required for public COD checkout and Manager order handling.
grant usage on schema public to anon, authenticated;
grant insert on table public.orders to anon;
grant select, insert, update, delete on table public.orders to authenticated;
grant select on table public.products to anon;
grant select, insert, update, delete on table public.products to authenticated;
grant select on table public.storefront_settings to anon;
grant select, insert, update, delete on table public.storefront_settings to authenticated;

-- Keep legacy orders.total in sync with the current checkout total_amount field.
alter table public.orders add column if not exists total numeric(12,2);
create or replace function public.sync_order_total_columns()
returns trigger
language plpgsql
as $$
begin
  if new.total_amount is null and new.total is not null then
    new.total_amount := new.total;
  elsif new.total is null and new.total_amount is not null then
    new.total := new.total_amount;
  elsif new.total is distinct from new.total_amount then
    new.total := new.total_amount;
  end if;
  return new;
end;
$$;
drop trigger if exists sync_order_total_columns on public.orders;
create trigger sync_order_total_columns
before insert or update on public.orders
for each row execute function public.sync_order_total_columns();
