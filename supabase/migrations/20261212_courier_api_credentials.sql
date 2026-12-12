-- Encrypted courier API credentials. Only the Edge Function service role may read/write this table.
create table if not exists public.courier_api_credentials (
  provider text primary key check (provider in ('Pathao','Carrybee')),
  encrypted_payload text not null,
  iv text not null,
  connected boolean not null default true,
  verified boolean not null default false,
  last_test_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.courier_api_credentials enable row level security;
revoke all on public.courier_api_credentials from anon, authenticated;
