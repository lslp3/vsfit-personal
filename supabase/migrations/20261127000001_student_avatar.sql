-- ============================================================
-- Foto de perfil do aluno · VSFIT Personal
-- Executar no SQL Editor do Supabase (idempotente).
-- ============================================================

-- URL publica da foto, gravada no proprio profile do usuario.
alter table public.profiles
  add column if not exists avatar_url text;

-- Bucket publico: a imagem e exibida pelo avatar sem assinatura.
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do update set public = true;

-- Leitura publica do avatar.
drop policy if exists "avatars leitura publica" on storage.objects;
create policy "avatars leitura publica" on storage.objects
  for select using (bucket_id = 'avatars');

-- Somente o dono da pasta (auth.uid) pode enviar/substituir/excluir.
drop policy if exists "avatars dono envia" on storage.objects;
create policy "avatars dono envia" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars dono atualiza" on storage.objects;
create policy "avatars dono atualiza" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars dono remove" on storage.objects;
create policy "avatars dono remove" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- O aluno precisa ler nome/cref/foto do personal e o personal dos alunos.
drop policy if exists "aluno ve perfil do personal" on profiles;
create policy "aluno ve perfil do personal" on profiles
  for select to authenticated
  using (exists (
    select 1 from public.students s
    where s.coach_id = profiles.id and s.profile_id = auth.uid()
  ));

drop policy if exists "personal ve perfil dos alunos" on profiles;
create policy "personal ve perfil dos alunos" on profiles
  for select to authenticated
  using (exists (
    select 1 from public.students s
    where s.profile_id = profiles.id and s.coach_id = auth.uid()
  ));

-- RPCSECURITY DEFINER: o aluno le nome/foto do seu personal mesmo que o RLS
-- de profiles seja restritivo. so devolve o vinculado ao usuario autenticado.
create or replace function public.get_coach_profile_for_student()
returns table (id uuid, name text, email text, cref text, avatar_url text)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.email, p.cref, p.avatar_url
  from public.profiles p
  join public.students s on s.coach_id = p.id
  where s.profile_id = auth.uid()
  limit 1;
$$;

grant execute on function public.get_coach_profile_for_student() to authenticated;

-- Atualiza o cache do PostgREST para a RPC recem-criada ser visivel no app.
notify pgrst, 'reload schema';
