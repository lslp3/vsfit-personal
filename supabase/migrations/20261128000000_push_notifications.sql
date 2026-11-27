-- ============================================================
-- PUSH NOTIFICATIONS · Expo + Supabase Edge Function
-- Dispara notificações mesmo com o app fechado para:
--   - nova mensagem (aluno -> personal e personal -> aluno)
--   - treino finalizado (aluno -> personal)
-- ============================================================

create extension if not exists pg_net with schema extensions;

-- Tokens do Expo por perfil. Um usuário pode ter vários dispositivos.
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

-- RPC para salvar o token. SECURITY DEFINER evita conflito quando o mesmo
-- dispositivo é usado por outra conta (o token é movido para o perfil atual).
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

-- Configuração do webhook. Sem policies: apenas postgres/service_role consegue ler.
-- Preencha depois de fazer o deploy da Edge Function (veja o README do function).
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

-- Helpers de disparo via pg_net.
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

  perform extensions.http_post(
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

  perform extensions.http_post(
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
