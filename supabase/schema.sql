-- ============================================================
-- FORJA v2 · esquema Supabase completo
-- Cole no SQL Editor do seu projeto e execute.
-- ============================================================
create extension if not exists "pgcrypto";

-- PERFIS -----------------------------------------------------
create table if not exists profiles (
  id uuid primary key references auth.users on delete cascade,
  role text not null default 'coach' check (role in ('coach','student')),
  name text not null default 'Personal',
  email text,
  cref text,
  avatar_url text,
  brand_name text,
  brand_logo_url text,
  brand_primary_color text,
  brand_secondary_color text,
  -- Sem DEFAULT 'free': NULL identifica o personal que ainda não escolheu plano.
  subscription_tier text check (subscription_tier in ('free','pro','premium')),
  subscription_expires_at timestamptz,
  subscription_last_payment_id text,
  settings jsonb not null default '{"sound":true,"haptics":true,"autoflow":true,"keepAwake":true}',
  created_at timestamptz default now()
);

-- Escolha obrigatória do plano no onboarding do personal.
create or replace function public.select_subscription_plan(
  p_tier text,
  p_cycle text default 'monthly'
)
returns table (subscription_tier text, subscription_expires_at timestamptz)
language plpgsql
security definer
set search_path = public as $$
declare
  v_expires timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Entre na sua conta para escolher um plano.';
  end if;
  if p_tier not in ('free','pro','premium') then
    raise exception 'Plano inválido.';
  end if;
  if p_cycle not in ('monthly','yearly') then
    raise exception 'Ciclo de cobrança inválido.';
  end if;

  if p_tier = 'free' then
    v_expires := null;
  else
    v_expires := now() + case
      when p_cycle = 'yearly' then interval '1 year'
      else interval '1 month'
    end;
  end if;

  update public.profiles
  set subscription_tier = p_tier,
      subscription_expires_at = v_expires
  where id = auth.uid();

  return query select p_tier, v_expires;
end $$;
revoke all on function public.select_subscription_plan(text, text) from public;
grant execute on function public.select_subscription_plan(text, text) to authenticated;

-- Cria o perfil automaticamente no signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  provided_invite_code text := upper(trim(coalesce(new.raw_user_meta_data->>'invite_code', '')));
  linked_student_id uuid;
begin
  insert into public.profiles (id, role, name, email)
  values (new.id, case when provided_invite_code <> '' then 'student' else coalesce(new.raw_user_meta_data->>'role','coach') end,
          coalesce(new.raw_user_meta_data->>'name','Personal'), new.email)
  on conflict (id) do nothing;

  if provided_invite_code <> '' then
    update public.students as st
    set profile_id = new.id, status = 'ativo', email = new.email
    where upper(st.invite_code) = provided_invite_code
      and st.guardian_consent_at is not null
      and (st.profile_id is null or st.profile_id = new.id)
    returning id into linked_student_id;

    if linked_student_id is null then
      raise exception 'Código de convite inválido, já utilizado ou sem confirmação de idade/autorização do responsável.';
    end if;

    update public.profiles set role = 'student' where id = new.id;
  end if;
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Permite que uma conta de aluno já criada seja vinculada uma única vez.
create or replace function public.link_student_with_invite(p_invite_code text)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  current_user_id uuid := auth.uid();
  linked_student_id uuid;
  account_email text;
begin
  if current_user_id is null then
    raise exception 'Entre na sua conta antes de vincular o convite.';
  end if;

  select email into account_email from auth.users where id = current_user_id;

  update public.students as st
  set profile_id = current_user_id, status = 'ativo', email = account_email
  where upper(st.invite_code) = upper(trim(coalesce(p_invite_code, '')))
    and st.guardian_consent_at is not null
    and (st.profile_id is null or st.profile_id = current_user_id)
  returning id into linked_student_id;

  if linked_student_id is null then
    raise exception 'Código de convite inválido, já utilizado ou sem confirmação de idade/autorização do responsável.';
  end if;

  update public.profiles set role = 'student' where id = current_user_id;
end;
$$;

revoke all on function public.link_student_with_invite(text) from public;
grant execute on function public.link_student_with_invite(text) to authenticated;

-- ALUNOS -----------------------------------------------------
create table if not exists students (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references profiles(id) on delete cascade,
  profile_id uuid references profiles(id) on delete set null,
  name text not null,
  email text,
  goal text default 'Hipertrofia',
  status text not null default 'pendente' check (status in ('ativo','pendente','pausado')),
  invite_code text unique default upper(substr(md5(random()::text),1,8)),
  adherence int,
  notes text default '',
  guardian_consent_at timestamptz,
  guardian_consent_by uuid references profiles(id) on delete set null,
  created_at timestamptz default now()
);
alter table students add column if not exists guardian_consent_at timestamptz;
alter table students add column if not exists guardian_consent_by uuid references profiles(id) on delete set null;
create or replace function public.protect_student_guardian_consent()
returns trigger language plpgsql as $$
begin
  if auth.uid() = old.profile_id then
    new.guardian_consent_at := old.guardian_consent_at;
    new.guardian_consent_by := old.guardian_consent_by;
  end if;
  return new;
end; $$;
drop trigger if exists protect_student_guardian_consent on students;
create trigger protect_student_guardian_consent before update on students
  for each row execute function public.protect_student_guardian_consent();
create index if not exists students_coach_idx on students(coach_id);
create index if not exists students_profile_idx on students(profile_id);

-- EXERCÍCIOS (biblioteca pública) ----------------------------
create table if not exists exercises (
  id text primary key,
  name text not null,
  muscle_group text,
  equipment text,
  rig text,
  cue text
);

-- TREINOS ----------------------------------------------------
create table if not exists workouts (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references profiles(id) on delete cascade,
  student_id uuid references students(id) on delete set null,
  title text not null,
  focus text,
  day_of_week text not null default 'monday',
  description text default '',
  updated_at timestamptz default now()
);
alter table workouts add column if not exists day_of_week text not null default 'monday';
alter table workouts drop constraint if exists workouts_day_of_week_check;
alter table workouts add constraint workouts_day_of_week_check
  check (day_of_week in ('monday','tuesday','wednesday','thursday','friday','saturday','sunday'));
create index if not exists workouts_coach_idx on workouts(coach_id);
create index if not exists workouts_student_idx on workouts(student_id);

create table if not exists workout_items (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid not null references workouts(id) on delete cascade,
  position int not null default 0,
  exercise_id text references exercises(id),
  technique text not null check (technique in ('normal','drop','rp','bi','iso','amrap')),
  -- params: sets, repsMin, repsMax, load, rest, drops, dropPct, swap,
  --         pauses, pauseSec, miniMin, miniMax, partnerId, repsB, loadB,
  --         hold, dur, video (URL mp4), tempo [E,P,C,R]
  params jsonb not null default '{}'
);
create index if not exists items_workout_idx on workout_items(workout_id, position);

-- SESSÕES ----------------------------------------------------
create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references students(id) on delete cascade,
  workout_id uuid references workouts(id) on delete set null,
  title text,
  started_at timestamptz default now(),
  duration_s int default 0,
  volume_kg numeric default 0,
  rpe_avg numeric,
  partial boolean default false
);
create index if not exists sessions_student_idx on sessions(student_id, started_at desc);

-- AVALIACOES CORPORAIS ---------------------------------------
create table if not exists progress_measurements (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  measured_on date not null default current_date,
  weight_kg numeric check (weight_kg is null or weight_kg > 0),
  waist_cm numeric check (waist_cm is null or waist_cm > 0),
  hip_cm numeric check (hip_cm is null or hip_cm > 0),
  target_weight_kg numeric check (target_weight_kg is null or target_weight_kg > 0),
  recorded_by uuid not null default auth.uid() references profiles(id),
  created_at timestamptz not null default now(),
  check (weight_kg is not null or waist_cm is not null or hip_cm is not null)
);
create index if not exists progress_measurements_student_date_idx
  on progress_measurements(student_id, measured_on desc);

create table if not exists progress_photos (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  measured_on date not null default current_date,
  storage_path text not null unique,
  recorded_by uuid not null default auth.uid() references profiles(id),
  created_at timestamptz not null default now()
);
create index if not exists progress_photos_student_date_idx
  on progress_photos(student_id, measured_on desc);

create or replace function public.can_access_progress_student(p_student_id text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.students st
    where st.id::text = p_student_id
      and (st.coach_id = auth.uid() or st.profile_id = auth.uid())
  );
$$;
revoke all on function public.can_access_progress_student(text) from public;
grant execute on function public.can_access_progress_student(text) to authenticated;

create table if not exists set_logs (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  ei int default 0,
  exercise_id text,
  ex_name text,
  label text,
  reps int default 0,
  load_kg numeric default 0,
  rpe int,
  hold_s int default 0,
  technique text
);
create index if not exists logs_session_idx on set_logs(session_id);

-- MENSAGENS --------------------------------------------------
create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references students(id) on delete cascade,
  sender_role text not null default 'student' check (sender_role in ('coach','student')),
  body text not null,
  delivered_at timestamptz,
  read_at timestamptz,
  attachment_path text,
  attachment_name text,
  attachment_mime_type text,
  attachment_size bigint,
  attachment_kind text check (attachment_kind in ('image','video','audio','document')),
  created_at timestamptz default now()
);
alter table messages add column if not exists sender_role text not null default 'student';
alter table messages add column if not exists delivered_at timestamptz;
alter table messages add column if not exists read_at timestamptz;
alter table messages add column if not exists attachment_path text;
alter table messages add column if not exists attachment_name text;
alter table messages add column if not exists attachment_mime_type text;
alter table messages add column if not exists attachment_size bigint;
alter table messages add column if not exists attachment_kind text;
alter table messages drop constraint if exists messages_sender_role_check;
alter table messages add constraint messages_sender_role_check check (sender_role in ('coach','student'));
alter table messages drop constraint if exists messages_attachment_path_student_check;
alter table messages add constraint messages_attachment_path_student_check check (
  attachment_path is null or (student_id is not null and attachment_path like student_id::text || '/%')
);
alter table messages drop constraint if exists messages_attachment_kind_check;
alter table messages add constraint messages_attachment_kind_check check (
  attachment_kind is null or attachment_kind in ('image','video','audio','document')
);

create or replace function public.mark_my_messages_delivered()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text;
begin
  select role into v_role from public.profiles where id = auth.uid();
  if v_role = 'student' then
    update public.messages
    set delivered_at = now()
    where sender_role = 'coach'
      and student_id in (select id from public.students where profile_id = auth.uid())
      and delivered_at is null;
  elsif v_role = 'coach' then
    update public.messages
    set delivered_at = now()
    where sender_role = 'student'
      and student_id in (select id from public.students where coach_id = auth.uid())
      and delivered_at is null;
  else
    raise exception 'Perfil não autorizado para receber mensagens.';
  end if;
end;
$$;
revoke all on function public.mark_my_messages_delivered() from public;
grant execute on function public.mark_my_messages_delivered() to authenticated;

create or replace function public.mark_student_messages_delivered(p_student_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  incoming_role text;
begin
  if exists (select 1 from public.students where id = p_student_id and coach_id = auth.uid()) then
    incoming_role := 'student';
  elsif exists (select 1 from public.students where id = p_student_id and profile_id = auth.uid()) then
    incoming_role := 'coach';
  else
    raise exception 'Você não tem acesso a esta conversa.';
  end if;

  update public.messages
  set delivered_at = now()
  where student_id = p_student_id
    and sender_role = incoming_role
    and delivered_at is null;
end;
$$;
revoke all on function public.mark_student_messages_delivered(uuid) from public;
grant execute on function public.mark_student_messages_delivered(uuid) to authenticated;

create or replace function public.mark_student_messages_read(p_student_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  incoming_role text;
begin
  if exists (select 1 from public.students where id = p_student_id and coach_id = auth.uid()) then
    incoming_role := 'student';
  elsif exists (select 1 from public.students where id = p_student_id and profile_id = auth.uid()) then
    incoming_role := 'coach';
  else
    raise exception 'Você não tem acesso a esta conversa.';
  end if;

  update public.messages
  set delivered_at = coalesce(delivered_at, now()),
      read_at = coalesce(read_at, now())
  where student_id = p_student_id
    and sender_role = incoming_role
    and read_at is null;
end;
$$;
revoke all on function public.mark_student_messages_read(uuid) from public;
grant execute on function public.mark_student_messages_read(uuid) to authenticated;

create or replace function public.can_access_coach_presence(p_coach_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_coach_id and p.id = auth.uid() and p.role = 'coach'
  ) or exists (
    select 1 from public.students s
    where s.coach_id = p_coach_id and s.profile_id = auth.uid()
  );
$$;
revoke all on function public.can_access_coach_presence(uuid) from public;
grant execute on function public.can_access_coach_presence(uuid) to authenticated;

create or replace function public.can_access_presence_topic()
returns boolean
language plpgsql
stable
security definer
set search_path = public, realtime
as $$
declare
  topic_name text := realtime.topic();
begin
  if topic_name !~ '^coach-presence:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    return false;
  end if;
  return public.can_access_coach_presence(split_part(topic_name, ':', 2)::uuid);
end;
$$;
revoke all on function public.can_access_presence_topic() from public;
grant execute on function public.can_access_presence_topic() to authenticated;

-- ============================================================
-- RLS
-- ============================================================
alter table profiles      enable row level security;
alter table students      enable row level security;
alter table exercises     enable row level security;
alter table workouts      enable row level security;
alter table workout_items enable row level security;
alter table sessions      enable row level security;
alter table set_logs      enable row level security;
alter table messages      enable row level security;
alter table progress_measurements enable row level security;
alter table progress_photos enable row level security;

drop policy if exists "perfil proprio" on profiles;
create policy "perfil proprio" on profiles for all using (id = auth.uid()) with check (id = auth.uid());
drop policy if exists "aluno ve perfil do personal" on profiles;
create policy "aluno ve perfil do personal" on profiles for select to authenticated
  using (exists (select 1 from public.students s where s.coach_id = profiles.id and s.profile_id = auth.uid()));
drop policy if exists "personal ve perfil dos alunos" on profiles;
create policy "personal ve perfil dos alunos" on profiles for select to authenticated
  using (exists (select 1 from public.students s where s.profile_id = profiles.id and s.coach_id = auth.uid()));

drop function if exists public.get_coach_profile_for_student();
create or replace function public.get_coach_profile_for_student()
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

drop policy if exists "biblioteca publica" on exercises;
create policy "biblioteca publica" on exercises for select using (true);

drop policy if exists "coach gerencia alunos" on students;
create policy "coach gerencia alunos" on students for all using (coach_id = auth.uid()) with check (coach_id = auth.uid());
drop policy if exists "aluno ve a si" on students;
create policy "aluno ve a si" on students for select using (profile_id = auth.uid());
drop policy if exists "aluno atualiza a si" on students;
create policy "aluno atualiza a si" on students for update using (profile_id = auth.uid());

drop policy if exists "coach gerencia treinos" on workouts;
create policy "coach gerencia treinos" on workouts for all using (coach_id = auth.uid()) with check (coach_id = auth.uid());
drop policy if exists "aluno ve treinos" on workouts;
create policy "aluno ve treinos" on workouts for select using (
  student_id in (select id from students where profile_id = auth.uid()));

drop policy if exists "coach gerencia itens" on workout_items;
create policy "coach gerencia itens" on workout_items for all
  using (workout_id in (select id from workouts where coach_id = auth.uid()))
  with check (workout_id in (select id from workouts where coach_id = auth.uid()));
drop policy if exists "aluno ve itens" on workout_items;
create policy "aluno ve itens" on workout_items for select using (
  workout_id in (select w.id from workouts w join students s on s.id = w.student_id where s.profile_id = auth.uid()));

drop policy if exists "coach ve sessoes" on sessions;
create policy "coach ve sessoes" on sessions for select using (
  student_id in (select id from students where coach_id = auth.uid()));
drop policy if exists "coach atualiza sessoes" on sessions;
create policy "coach atualiza sessoes" on sessions for all using (
  student_id in (select id from students where coach_id = auth.uid()))
  with check (student_id in (select id from students where coach_id = auth.uid()));
drop policy if exists "aluno ve sessoes" on sessions;
create policy "aluno ve sessoes" on sessions for select using (
  student_id in (select id from students where profile_id = auth.uid()));
drop policy if exists "aluno registra sessoes" on sessions;
create policy "aluno registra sessoes" on sessions for insert with check (
  student_id in (select id from students where profile_id = auth.uid()));

drop policy if exists "coach ve series" on set_logs;
create policy "coach ve series" on set_logs for select using (
  session_id in (select se.id from sessions se join students st on st.id = se.student_id where st.coach_id = auth.uid()));
drop policy if exists "coach escreve series" on set_logs;
create policy "coach escreve series" on set_logs for insert with check (
  session_id in (select se.id from sessions se join students st on st.id = se.student_id where st.coach_id = auth.uid()));
drop policy if exists "aluno escreve series" on set_logs;
create policy "aluno escreve series" on set_logs for insert with check (
  session_id in (select se.id from sessions se join students st on st.id = se.student_id where st.profile_id = auth.uid()));
drop policy if exists "aluno ve series" on set_logs;
create policy "aluno ve series" on set_logs for select using (
  session_id in (select se.id from sessions se join students st on st.id = se.student_id where st.profile_id = auth.uid()));

drop policy if exists "coach le mensagens" on messages;
create policy "coach le mensagens" on messages for select using (
  student_id in (select id from students where coach_id = auth.uid()));
drop policy if exists "aluno le mensagens" on messages;
create policy "aluno le mensagens" on messages for select using (
  student_id in (select id from students where profile_id = auth.uid()));
drop policy if exists "aluno envia mensagens" on messages;
create policy "aluno envia mensagens" on messages for insert with check (
  sender_role = 'student' and student_id in (select id from students where profile_id = auth.uid()));
drop policy if exists "coach responde mensagens" on messages;
create policy "coach responde mensagens" on messages for insert with check (
  sender_role = 'coach' and student_id in (select id from students where coach_id = auth.uid()));

drop policy if exists "participantes leem presenca do chat" on realtime.messages;
create policy "participantes leem presenca do chat" on realtime.messages
  for select to authenticated
  using (extension = 'presence' and public.can_access_presence_topic());
drop policy if exists "participantes atualizam presenca do chat" on realtime.messages;
create policy "participantes atualizam presenca do chat" on realtime.messages
  for insert to authenticated
  with check (extension = 'presence' and public.can_access_presence_topic());

drop policy if exists "coach ve avaliacoes" on progress_measurements;
create policy "coach ve avaliacoes" on progress_measurements for select using (
  public.can_access_progress_student(student_id::text));
drop policy if exists "aluno ve avaliacoes" on progress_measurements;
create policy "aluno ve avaliacoes" on progress_measurements for select using (
  public.can_access_progress_student(student_id::text));
drop policy if exists "coach registra avaliacoes" on progress_measurements;
create policy "coach registra avaliacoes" on progress_measurements for insert with check (
  recorded_by = auth.uid() and public.can_access_progress_student(student_id::text));
drop policy if exists "aluno registra avaliacoes" on progress_measurements;
create policy "aluno registra avaliacoes" on progress_measurements for insert with check (
  recorded_by = auth.uid() and public.can_access_progress_student(student_id::text));

drop policy if exists "coach ve fotos evolucao" on progress_photos;
create policy "coach ve fotos evolucao" on progress_photos for select using (
  public.can_access_progress_student(student_id::text));
drop policy if exists "aluno ve fotos evolucao" on progress_photos;
create policy "aluno ve fotos evolucao" on progress_photos for select using (
  public.can_access_progress_student(student_id::text));
drop policy if exists "coach adiciona fotos evolucao" on progress_photos;
create policy "coach adiciona fotos evolucao" on progress_photos for insert with check (
  recorded_by = auth.uid() and public.can_access_progress_student(student_id::text));
drop policy if exists "aluno adiciona fotos evolucao" on progress_photos;
create policy "aluno adiciona fotos evolucao" on progress_photos for insert with check (
  recorded_by = auth.uid() and public.can_access_progress_student(student_id::text));
drop policy if exists "coach remove fotos evolucao" on progress_photos;
create policy "coach remove fotos evolucao" on progress_photos for delete using (
  public.can_access_progress_student(student_id::text));
drop policy if exists "aluno remove fotos evolucao" on progress_photos;
create policy "aluno remove fotos evolucao" on progress_photos for delete using (
  public.can_access_progress_student(student_id::text));

-- ============================================================
-- STORAGE · vídeos de execução
-- ============================================================
insert into storage.buckets (id, name, public)
values ('exercise-videos','exercise-videos', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('progress-photos','progress-photos', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public = false,
  file_size_limit = 10485760,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'chat-attachments','chat-attachments', false, 26214400,
  array[
    'image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif',
    'video/mp4','video/quicktime','video/x-m4v','video/3gpp',
    'audio/mpeg','audio/mp4','audio/aac','audio/wav','audio/x-wav','audio/ogg','audio/webm','audio/3gpp',
    'application/pdf','application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain','text/csv','application/rtf','application/octet-stream'
  ]
)
on conflict (id) do update set
  public = false,
  file_size_limit = 26214400,
  allowed_mime_types = array[
    'image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif',
    'video/mp4','video/quicktime','video/x-m4v','video/3gpp',
    'audio/mpeg','audio/mp4','audio/aac','audio/wav','audio/x-wav','audio/ogg','audio/webm','audio/3gpp',
    'application/pdf','application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain','text/csv','application/rtf','application/octet-stream'
  ];

drop policy if exists "videos publicos" on storage.objects;
create policy "videos publicos" on storage.objects for select
  using (bucket_id = 'exercise-videos');

drop policy if exists "coach envia videos" on storage.objects;
create policy "coach envia videos" on storage.objects for insert
  with check (bucket_id = 'exercise-videos' and auth.role() = 'authenticated');

drop policy if exists "coach remove videos" on storage.objects;
create policy "coach remove videos" on storage.objects for delete
  using (bucket_id = 'exercise-videos' and owner = auth.uid());

drop policy if exists "fotos evolucao privadas" on storage.objects;
create policy "fotos evolucao privadas" on storage.objects for select using (
  bucket_id = 'progress-photos'
  and public.can_access_progress_student((storage.foldername(name))[1])
);
drop policy if exists "upload fotos evolucao" on storage.objects;
create policy "upload fotos evolucao" on storage.objects for insert with check (
  bucket_id = 'progress-photos'
  and public.can_access_progress_student((storage.foldername(name))[1])
);
drop policy if exists "excluir fotos evolucao" on storage.objects;
create policy "excluir fotos evolucao" on storage.objects for delete using (
  bucket_id = 'progress-photos'
  and public.can_access_progress_student((storage.foldername(name))[1])
);
drop policy if exists "participantes leem anexos chat" on storage.objects;
create policy "participantes leem anexos chat" on storage.objects for select using (
  bucket_id = 'chat-attachments'
  and public.can_access_progress_student((storage.foldername(name))[1])
);
drop policy if exists "participantes enviam anexos chat" on storage.objects;
create policy "participantes enviam anexos chat" on storage.objects for insert with check (
  bucket_id = 'chat-attachments'
  and public.can_access_progress_student((storage.foldername(name))[1])
);
drop policy if exists "participantes excluem anexos chat" on storage.objects;
create policy "participantes excluem anexos chat" on storage.objects for delete using (
  bucket_id = 'chat-attachments'
  and public.can_access_progress_student((storage.foldername(name))[1])
);

-- ============================================================
-- BIBLIOTECA DE EXERCÍCIOS
-- ============================================================
insert into exercises (id,name,muscle_group,equipment,rig,cue) values
('supino-reto','Supino reto com barra','Peito','Barra','bench','Pés firmes, escápulas retraídas. Desça a barra na linha do esterno e suba explosivo.'),
('supino-incl','Supino inclinado c/ halteres','Peito','Halteres','incline','Banco a 30°. Cotovelos a ~45° do tronco, amplitude completa.'),
('crucifixo-maq','Crucifixo máquina','Peito','Máquina','fly','Cotovelos semiflexionados, aperte 1s no centro e controle a volta.'),
('crossover','Crossover na polia','Peito','Cabo','cross','Tronco levemente à frente, cruze as mãos à frente do quadril.'),
('flexao','Flexão de braço','Peito','Peso corporal','pushup','Corpo em prancha, peito a um punho do chão.'),
('puxada-alta','Puxada alta','Costas','Cabo','pulldown','Puxe a barra até o alto do peito, cotovelos apontando para o chão.'),
('remada-curvada','Remada curvada','Costas','Barra','row','Tronco a 45°, puxe ao umbigo, coluna neutra.'),
('remada-baixa','Remada baixa','Costas','Cabo','seatrow','Peito alto, puxe o triângulo ao abdômen sem balançar.'),
('face-pull','Face pull','Costas','Cabo','facepull','Puxe a corda na altura dos olhos com rotação externa.'),
('agacho','Agachamento livre','Pernas','Barra','squat','Desça até quebrar a paralela, joelhos acompanham os pés.'),
('leg-45','Leg press 45°','Pernas','Máquina','legpress','Pés na largura dos ombros. Não tire o quadril do banco.'),
('extensora','Cadeira extensora','Pernas','Máquina','legext','Suba em 1s, segure 1s no topo, desça em 3s.'),
('flexora','Mesa flexora','Pernas','Máquina','legcurl','Quadril colado no banco, puxe o rolo além dos 90°.'),
('stiff','Stiff com barra','Pernas','Barra','stiff','Quadril para trás, barra rente às pernas.'),
('pelvica','Elevação pélvica','Pernas','Barra','hipthrust','Queixo para baixo, aperte 2s no topo.'),
('panturrilha','Panturrilha em pé','Pernas','Máquina','calf','Amplitude total: alongue embaixo, aperte 1s no topo.'),
('bulgaro','Agachamento búlgaro','Pernas','Halteres','bulgarian','Tronco 15° à frente, desça até a coxa ficar paralela.'),
('desenvolvimento','Desenvolvimento c/ halteres','Ombros','Halteres','ohp','Cotovelos levemente à frente, suba sem bater os halteres.'),
('elev-lateral','Elevação lateral','Ombros','Halteres','lateral','Suba até a linha dos ombros.'),
('encolhimento','Encolhimento de ombros','Ombros','Halteres','shrug','Suba os ombros às orelhas, 1s no topo.'),
('rosca-direta','Rosca direta','Braços','Barra','curl','Cotovelos fixos, sem balanço de tronco.'),
('rosca-martelo','Rosca martelo','Braços','Halteres','hammer','Pegada neutra, controle total na descida.'),
('rosca-scott','Rosca scott','Braços','Barra W','scott','Axilas no apoio, estenda quase por completo.'),
('triceps-corda','Tríceps corda','Braços','Cabo','pushdown','Cotovelos colados, abra a corda no final.'),
('triceps-testa','Tríceps testa','Braços','Barra W','skull','Desça a barra à testa, cotovelos apontam ao teto.'),
('mergulho-banco','Mergulho no banco','Braços','Banco','dips','Desça até 90° do cotovelo.'),
('prancha','Prancha abdominal','Core','Solo','plank','Glúteos contraídos, corpo em linha, respire contínuo.'),
('abd-supra','Abdominal supra','Core','Solo','crunch','Enrole a coluna tirando as escápulas do chão.')
on conflict (id) do nothing;

-- ============================================================
-- PUSH NOTIFICATIONS · Expo + Edge Function send-push
-- ============================================================
create extension if not exists pg_net with schema extensions;

create table if not exists public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  token text not null unique,
  platform text not null check (platform in ('ios', 'android', 'web')),
  created_at timestamptz not null default now()
);
create index if not exists push_tokens_profile_idx on public.push_tokens(profile_id);
alter table public.push_tokens enable row level security;

drop policy if exists "usuario gerencia seus tokens" on public.push_tokens;
create policy "usuario gerencia seus tokens" on public.push_tokens
  for all to authenticated
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

create or replace function public.save_push_token(p_token text, p_platform text)
returns void
language plpgsql
security definer
set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Entre na sua conta para ativar as notificações.';
  end if;
  if p_token is null or length(trim(p_token)) < 10 then
    return;
  end if;

  delete from public.push_tokens where token = p_token and profile_id <> auth.uid();

  insert into public.push_tokens (profile_id, token, platform)
  values (auth.uid(), trim(p_token), p_platform)
  on conflict (token) do update set
    profile_id = auth.uid(),
    platform = excluded.platform,
    created_at = now();
end $$;
revoke all on function public.save_push_token(text, text) from public;
grant execute on function public.save_push_token(text, text) to authenticated;

create or replace function public.remove_push_token(p_token text)
returns void
language plpgsql
security definer
set search_path = public as $$
begin
  delete from public.push_tokens where token = p_token and profile_id = auth.uid();
end $$;
revoke all on function public.remove_push_token(text) from public;
grant execute on function public.remove_push_token(text) to authenticated;

-- Preenchido depois do deploy da Edge Function (veja supabase/functions/send-push/README.md).
create table if not exists public.push_webhook_config (
  id smallint primary key default 1 check (id = 1),
  function_url text not null default '',
  webhook_secret text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.push_webhook_config enable row level security;

insert into public.push_webhook_config (id, function_url, webhook_secret)
values (1, '', '')
on conflict (id) do nothing;

create or replace function public.push_after_message()
returns trigger
language plpgsql
security definer
set search_path = public, extensions as $$
declare
  cfg public.push_webhook_config%rowtype;
begin
  select * into cfg from public.push_webhook_config where id = 1;
  if not found or coalesce(cfg.function_url, '') = '' or coalesce(cfg.webhook_secret, '') = '' then
    return null;
  end if;

  perform net.http_post(
    url := cfg.function_url,
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-webhook-secret', cfg.webhook_secret
    ),
    body := jsonb_build_object(
      'type', 'message',
      'record', jsonb_build_object(
        'id', new.id,
        'student_id', new.student_id,
        'sender_role', new.sender_role,
        'body', new.body,
        'attachment_name', new.attachment_name
      )
    ),
    timeout_milliseconds := 5000
  );
  return null;
end $$;

create or replace function public.push_after_session()
returns trigger
language plpgsql
security definer
set search_path = public, extensions as $$
declare
  cfg public.push_webhook_config%rowtype;
begin
  select * into cfg from public.push_webhook_config where id = 1;
  if not found or coalesce(cfg.function_url, '') = '' or coalesce(cfg.webhook_secret, '') = '' then
    return null;
  end if;

  perform net.http_post(
    url := cfg.function_url,
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-webhook-secret', cfg.webhook_secret
    ),
    body := jsonb_build_object(
      'type', 'session',
      'record', jsonb_build_object(
        'id', new.id,
        'student_id', new.student_id,
        'title', new.title,
        'volume_kg', new.volume_kg,
        'duration_s', new.duration_s,
        'partial', new.partial
      )
    ),
    timeout_milliseconds := 5000
  );
  return null;
end $$;

drop trigger if exists push_on_message on public.messages;
create trigger push_on_message
after insert on public.messages
for each row execute function public.push_after_message();

drop trigger if exists push_on_session on public.sessions;
create trigger push_on_session
after insert on public.sessions
for each row execute function public.push_after_session();

notify pgrst, 'reload schema';