-- Keep every exercise with published media selectable and valid for workout_items.
insert into public.exercises (id, name, muscle_group, equipment, rig, cue)
select
  media.hevy_id,
  case
    when nullif(trim(media.name), '') is not null
      and trim(media.name) !~ '^[0-9]+$'
    then trim(media.name)
    else coalesce(
      nullif(
        initcap(replace(
          regexp_replace(
            regexp_replace(
              split_part(split_part(coalesce(media.video_url, ''), '/videos/', 2), '?', 1),
              '\.mp4$', '',
              'i'
            ),
            '^[0-9]+-', ''
          ),
          '-', ' '
        )),
        ''
      ),
      nullif(trim(media.name), ''),
      media.hevy_id
    )
  end,
  coalesce(nullif(trim(media.muscle_group), ''), 'Outros'),
  coalesce(nullif(trim(media.equipment), ''), 'Outros'),
  'custom',
  ''
from public.exercise_media as media
where nullif(trim(media.hevy_id), '') is not null
on conflict (id) do nothing;
