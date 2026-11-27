-- ============================================================
-- Programas de treino · VSFIT Personal
-- Executar no SQL Editor do Supabase (idempotente).
-- ============================================================
create extension if not exists "pgcrypto";

create table if not exists public.programs (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.profiles(id) on delete cascade,
  -- Null = modelo reutilizavel (nao atribuido a nenhum aluno).
  student_id uuid references public.profiles(id) on delete set null,
  name text not null,
  start_date date not null,
  end_date date not null,
  settings jsonb not null default '{"allow_pdf_download":false,"auto_delete_expired":false}'::jsonb,
  created_at timestamptz not null default now(),
  constraint programs_period_check check (end_date >= start_date)
);

alter table public.workouts
  add column if not exists program_id uuid references public.programs(id) on delete set null;

create index if not exists programs_coach_idx on public.programs(coach_id);
create index if not exists programs_student_idx on public.programs(student_id);
create index if not exists workouts_program_idx on public.workouts(program_id);

alter table public.programs enable row level security;

drop policy if exists "coach gerencia programas" on public.programs;
create policy "coach gerencia programas" on public.programs for all
  using (coach_id = auth.uid()) with check (coach_id = auth.uid());

drop policy if exists "aluno ve programas" on public.programs;
create policy "aluno ve programas" on public.programs for select
  using (student_id = auth.uid());

-- Um treino vinculado a programa vencido com auto_delete_expired fica invisivel
-- mesmo quando student_id tambem aponta para o aluno.
drop policy if exists "aluno ve treinos" on public.workouts;
create policy "aluno ve treinos" on public.workouts for select using (
  (
    student_id in (select id from public.students where profile_id = auth.uid())
    and (
      program_id is null
      or program_id in (
        select p.id from public.programs p
        where coalesce((p.settings ->> 'auto_delete_expired')::boolean, false) = false
           or p.end_date >= current_date
      )
    )
  )
  or program_id in (
    select p.id from public.programs p
    where p.student_id = auth.uid()
      and (
        coalesce((p.settings ->> 'auto_delete_expired')::boolean, false) = false
        or p.end_date >= current_date
      )
  )
);

drop policy if exists "aluno ve itens" on public.workout_items;
create policy "aluno ve itens" on public.workout_items for select using (
  workout_id in (
    select w.id from public.workouts w
    left join public.students s on s.id = w.student_id
    left join public.programs p on p.id = w.program_id
    where (
      s.profile_id = auth.uid()
      and (
        w.program_id is null
        or coalesce((p.settings ->> 'auto_delete_expired')::boolean, false) = false
        or p.end_date >= current_date
      )
    )
    or (
      p.student_id = auth.uid()
      and (
        coalesce((p.settings ->> 'auto_delete_expired')::boolean, false) = false
        or p.end_date >= current_date
      )
    )
  )
);
