-- A biblioteca do app é populada exclusivamente por public.exercises.
-- A mídia é cruzada em memória por exercises.id = exercise_media.hevy_id.
-- Os exercícios abaixo já têm vídeo/imagem no bucket exercise-videos, mas nunca
-- foram cadastrados no catálogo canônico — por isso não apareciam na lista.
-- O id precisa ser o hevy_id para que getVideoUrl() encontre a mídia remota.

insert into public.exercises (id, name, muscle_group, equipment, rig, cue) values
  ('0321', 'Cadeira extensora unilateral', 'Pernas', 'Máquina', 'legext',
   'Suba uma perna por vez, controlando a descida e mantendo o quadril apoiado.'),
  ('0294', 'Cadeira flexora', 'Pernas', 'Máquina', 'legcurl',
   'Quadril apoiado no banco, flexione o joelho sem levantar o tronco.'),
  ('0147', 'Cadeira adutora', 'Pernas', 'Máquina', 'custom',
   'Sente com a coluna apoiada e aproxime as pernas devagar, controlando o retorno.'),
  ('0145', 'Cadeira abdutora', 'Pernas', 'Máquina', 'custom',
   'Abra as pernas até a amplitude confortável e controle o retorno sem soltar o tronco.')
on conflict (id) do update set
  name = excluded.name,
  muscle_group = excluded.muscle_group,
  equipment = excluded.equipment,
  rig = excluded.rig,
  cue = excluded.cue;
