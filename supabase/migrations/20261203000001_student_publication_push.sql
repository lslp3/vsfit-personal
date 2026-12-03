-- Push para publicacoes feitas pelo personal e atribuidas a um aluno.
-- Treinos vinculados a programa nao enviam alerta individual; o programa
-- gera um unico push para evitar uma notificacao por exercicio/treino.
alter table public.programs add column if not exists published_at timestamptz;
update public.programs
set published_at = created_at
where student_id is not null and published_at is null;

create or replace function public.push_after_workout_publication()
returns trigger
language plpgsql
security definer
set search_path = public, extensions as $$
declare
  cfg public.push_webhook_config%rowtype;
begin
  if new.student_id is null or new.program_id is not null then return null; end if;
  if tg_op = 'UPDATE' then
    if new.student_id is not distinct from old.student_id then return null; end if;
  end if;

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
      'type', 'workout_publication',
      'record', jsonb_build_object(
        'id', new.id,
        'student_id', new.student_id,
        'title', new.title
      )
    ),
    timeout_milliseconds := 5000
  );
  return null;
end $$;

create or replace function public.push_after_program_publication()
returns trigger
language plpgsql
security definer
set search_path = public, extensions as $$
declare
  cfg public.push_webhook_config%rowtype;
begin
  if new.student_id is null then return null; end if;
  if tg_op = 'UPDATE' then
    if new.student_id is not distinct from old.student_id then return null; end if;
  end if;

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
      'type', 'program_publication',
      'record', jsonb_build_object(
        'id', new.id,
        'student_id', new.student_id,
        'name', new.name
      )
    ),
    timeout_milliseconds := 5000
  );
  return null;
end $$;

drop trigger if exists push_on_workout_publication on public.workouts;
create trigger push_on_workout_publication
after insert or update of student_id on public.workouts
for each row execute function public.push_after_workout_publication();

drop trigger if exists push_on_program_publication on public.programs;
create trigger push_on_program_publication
after insert or update of student_id on public.programs
for each row execute function public.push_after_program_publication();

notify pgrst, 'reload schema';
