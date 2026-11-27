import { supabase } from './client';
import { LIB } from '../domain/library';
import { Exercise } from '../domain/types';
import { registerExerciseMedia } from './videoMap';

/**
 * Catalogo real de exercicios.
 *
 * A tabela `exercises` e a AUTORIDADE de ids: e para ela que aponta a FK
 * `workout_items_exercise_id_fkey`. `exercise_media` fornece apenas midia e
 * nao pode ser usada como fonte de ids, pois seus hevy_id nao existem em
 * `exercises` e geram erro 23503 no save.
 *
 * Leitura somente. Nenhuma tabela, policy ou arquivo e alterado.
 */
interface ExerciseRow {
  id: string;
  name: string | null;
  muscle_group: string | null;
  equipment: string | null;
  rig: string | null;
  cue: string | null;
}

interface MediaRow {
  hevy_id: string;
  video_url: string | null;
  image_url: string | null;
}

const BASE = 'https://knnoerlkvztlggbeuwvl.supabase.co/storage/v1/object/public/exercise-videos';
const curatedById = new Map(LIB.map((exercise) => [exercise.id, exercise]));

function fallbackIds(): Set<string> {
  return new Set(LIB.map((exercise) => exercise.id));
}

/** Consulta SEM cache: usada no save para nao aceitar ids de um catalogo stale. */
export async function loadExerciseIds(): Promise<Set<string>> {
  if (!supabase) return fallbackIds();

  const { data, error } = await supabase
    .from('exercises')
    .select('id')
    .limit(1000);

  if (error || !data?.length) return fallbackIds();

  const ids = (data as { id: string }[])
    .map((row) => row?.id)
    .filter((id): id is string => typeof id === 'string' && id.trim().length > 0);

  return ids.length ? new Set(ids) : fallbackIds();
}

/**
 * Retorna os exercicios que podem ser salvos: apenas ids presentes em
 * `exercises`. A midia de `exercise_media` e registrada somente para esses ids.
 */
export async function loadExerciseCatalog(): Promise<Exercise[]> {
  if (!supabase) return LIB;

  const [{ data: exerciseRows, error: exerciseError }, { data: mediaRows }] = await Promise.all([
    supabase
      .from('exercises')
      .select('id,name,muscle_group,equipment,rig,cue')
      .order('id', { ascending: true })
      .limit(1000),
    supabase
      .from('exercise_media')
      .select('hevy_id,video_url,image_url')
      .limit(1000),
  ]);

  if (exerciseError || !exerciseRows?.length) return LIB;

  const rows = exerciseRows as ExerciseRow[];
  const validIds = new Set(rows.map((row) => row.id).filter(Boolean));

  (mediaRows as MediaRow[] | null)?.forEach((row) => {
    if (!row?.hevy_id || !validIds.has(row.hevy_id)) return;
    const videoFile = row.video_url?.split('/videos/')[1] || `${row.hevy_id}.mp4`;
    registerExerciseMedia(
      row.hevy_id,
      `${BASE}/videos/${videoFile}`,
      `${BASE}/images/${row.hevy_id}.jpg`,
    );
  });

  const result: Exercise[] = rows
    .filter((row) => row?.id)
    .map((row) => {
      const curated = curatedById.get(row.id);
      if (curated) return curated;
      return {
        id: row.id,
        name: (row.name ?? '').trim() || row.id,
        group: (row.muscle_group ?? '').trim() || 'Outros',
        equip: (row.equipment ?? '').trim() || 'Outros',
        rig: (row.rig ?? '').trim() || 'custom',
        cue: row.cue ?? '',
      };
    });

  return result.length ? result : LIB;
}
