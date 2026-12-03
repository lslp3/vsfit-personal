-- Remove a variante duplicada sem quebrar treinos ou registros históricos.
insert into public.exercises (id, name, muscle_group, equipment, rig, cue)
values (
  'extensora',
  'Cadeira extensora',
  'Pernas',
  'Máquina',
  'legext',
  'Suba em 1s, segure 1s no topo, desça em 3s.'
)
on conflict (id) do nothing;

update public.workout_items
set exercise_id = 'extensora',
    params = jsonb_set(coalesce(params, '{}'::jsonb), '{exId}', '"extensora"', true)
where exercise_id in (
  select id
  from public.exercises
  where id <> 'extensora'
    and lower(trim(name)) in ('cadeira extensora maquina', 'cadeira extensora máquina')
);

update public.set_logs
set exercise_id = 'extensora'
where exercise_id in (
  select id
  from public.exercises
  where id <> 'extensora'
    and lower(trim(name)) in ('cadeira extensora maquina', 'cadeira extensora máquina')
);

delete from public.exercise_media
where lower(trim(name)) in ('cadeira extensora maquina', 'cadeira extensora máquina')
   or hevy_id in (
     select id
     from public.exercises
     where id <> 'extensora'
       and lower(trim(name)) in ('cadeira extensora maquina', 'cadeira extensora máquina')
   );

delete from public.exercises
where id <> 'extensora'
  and lower(trim(name)) in ('cadeira extensora maquina', 'cadeira extensora máquina');

notify pgrst, 'reload schema';
