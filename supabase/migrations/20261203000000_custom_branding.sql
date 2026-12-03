alter table public.profiles
  add column if not exists brand_name text,
  add column if not exists brand_logo_url text,
  add column if not exists brand_primary_color text,
  add column if not exists brand_secondary_color text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brand-logos', 'brand-logos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "logos de marca leitura publica" on storage.objects;
create policy "logos de marca leitura publica" on storage.objects
  for select to public using (bucket_id = 'brand-logos');

drop policy if exists "coach premium envia logo" on storage.objects;
create policy "coach premium envia logo" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'brand-logos'
    and (storage.foldername(name))[1] = auth.uid()::text
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'coach' and p.subscription_tier = 'premium'
    )
  );

drop policy if exists "coach premium atualiza logo" on storage.objects;
create policy "coach premium atualiza logo" on storage.objects
  for update to authenticated using (
    bucket_id = 'brand-logos'
    and (storage.foldername(name))[1] = auth.uid()::text
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'coach' and p.subscription_tier = 'premium'
    )
  ) with check (
    bucket_id = 'brand-logos'
    and (storage.foldername(name))[1] = auth.uid()::text
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'coach' and p.subscription_tier = 'premium'
    )
  );

drop function if exists public.get_coach_profile_for_student();
create function public.get_coach_profile_for_student()
returns table (
  id uuid, name text, email text, cref text, avatar_url text,
  brand_name text, brand_logo_url text, brand_primary_color text, brand_secondary_color text,
  subscription_tier text, subscription_expires_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.email, p.cref, p.avatar_url,
         p.brand_name, p.brand_logo_url, p.brand_primary_color, p.brand_secondary_color,
         p.subscription_tier, p.subscription_expires_at
  from public.profiles p
  join public.students s on s.coach_id = p.id
  where s.profile_id = auth.uid()
  limit 1;
$$;
grant execute on function public.get_coach_profile_for_student() to authenticated;

notify pgrst, 'reload schema';
