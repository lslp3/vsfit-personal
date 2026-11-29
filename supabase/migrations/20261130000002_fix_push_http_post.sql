-- Corrige o erro "function extensions.http_post(...) does not exist" ao salvar sessões/mensagens.
-- O pg_net expõe a função no schema "net", não em "extensions".
-- A assinatura atual é: net.http_post(url text, body jsonb, params jsonb, headers jsonb, timeout_milliseconds int).
create extension if not exists pg_net with schema extensions;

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
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-webhook-secret', cfg.webhook_secret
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
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-webhook-secret', cfg.webhook_secret
    ),
    timeout_milliseconds := 5000
  );
  return null;
end $$;

notify pgrst, 'reload schema';
