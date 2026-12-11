-- Run once in Supabase SQL Editor for the Homepage Banner feature.
create table if not exists public.store_settings (
  id text primary key check (id = 'homepage'),
  banner_url text,
  banner_path text,
  banner_width integer,
  banner_height integer,
  updated_at timestamptz not null default now()
);

insert into public.store_settings (id) values ('homepage')
on conflict (id) do nothing;

alter table public.store_settings enable row level security;

drop policy if exists "Public can view store settings" on public.store_settings;
create policy "Public can view store settings"
on public.store_settings for select to anon, authenticated using (true);

drop policy if exists "Admins manage store settings" on public.store_settings;
create policy "Admins manage store settings"
on public.store_settings for all to authenticated using (true) with check (true);

insert into storage.buckets (id, name, public)
values ('banner-images', 'banner-images', true)
on conflict (id) do update set public = true;

drop policy if exists "Public can view banner images" on storage.objects;
create policy "Public can view banner images"
on storage.objects for select to anon, authenticated
using (bucket_id = 'banner-images');

drop policy if exists "Admins upload banner images" on storage.objects;
create policy "Admins upload banner images"
on storage.objects for insert to authenticated
with check (bucket_id = 'banner-images');

drop policy if exists "Admins update banner images" on storage.objects;
create policy "Admins update banner images"
on storage.objects for update to authenticated
using (bucket_id = 'banner-images') with check (bucket_id = 'banner-images');

drop policy if exists "Admins delete banner images" on storage.objects;
create policy "Admins delete banner images"
on storage.objects for delete to authenticated
using (bucket_id = 'banner-images');
