import { supabase } from './client';
import { LIB, setExerciseCatalog } from '../domain/library';
import { EXERCISE_MEDIA } from '../domain/mediaCatalog';
import { Exercise } from '../domain/types';
import { registerExerciseMedia } from './videoMap';

/**
 * Catalogo real de exercicios.
 *
 * A tabela `exercises` e a autoridade dos ids porque a FK
 * `workout_items_exercise_id_fkey` aponta para ela. A migration do catalogo
 * garante que os ids de `exercise_media` tambem existam nessa tabela.
 *
 * O carregamento em runtime e somente leitura.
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
const PAGE_SIZE = 500;
const curatedById = new Map(LIB.map((exercise) => [exercise.id, exercise]));

function fallbackIds(): Set<string> {
  return new Set(LIB.map((exercise) => exercise.id));
}

function canonicalMediaUrl(url: string | null, kind: 'videos' | 'images'): string {
  const file = url?.split(`/${kind}/`).pop()?.split(/[?#]/)[0].trim();
  if (!file || file.includes('/')) return '';
  return `${BASE}/${kind}/${file}`;
}

/** Consulta SEM cache: usada no save para nao aceitar ids de um catalogo stale. */
export async function loadExerciseIds(): Promise<Set<string>> {
  if (!supabase) return fallbackIds();

  const ids = new Set<string>();
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('exercises')
      .select('id')
      .order('id', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) throw error;

    const page = (data ?? []) as { id: string }[];
    page.forEach((row) => {
      if (typeof row.id === 'string' && row.id.trim()) ids.add(row.id);
    });
    if (page.length < PAGE_SIZE) break;
  }

  return ids.size ? ids : fallbackIds();
}

/**
 * Retorna os exercicios que podem ser salvos: apenas ids presentes em
 * `exercises`. A midia de `exercise_media` e registrada somente para esses ids.
 */
export async function loadExerciseCatalog(): Promise<Exercise[]> {
  if (!supabase) return LIB;

  const rows: ExerciseRow[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('exercises')
      .select('id,name,muscle_group,equipment,rig,cue')
      .order('id', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) throw error;

    const page = (data ?? []) as ExerciseRow[];
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }

  if (!rows.length) return LIB;

  const media: MediaRow[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('exercise_media')
      .select('hevy_id,video_url,image_url')
      .order('hevy_id', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) {
      console.error('Falha ao carregar as mídias dos exercícios.', error);
      break;
    }

    const page = (data ?? []) as MediaRow[];
    media.push(...page);
    if (page.length < PAGE_SIZE) break;
  }

  const validIds = new Set(rows.map((row) => row.id).filter(Boolean));

  media.forEach((row) => {
    if (!row?.hevy_id || !validIds.has(row.hevy_id)) return;
    const video = canonicalMediaUrl(row.video_url, 'videos');
    const image = canonicalMediaUrl(row.image_url, 'images');
    if (video || image) registerExerciseMedia(row.hevy_id, video, image);
  });

  const result: Exercise[] = rows
    .filter((row) => row?.id)
    .map((row) => {
      const curated = curatedById.get(row.id);
      if (curated) return curated;
      const rawName = (row.name ?? '').trim();
      const mediaFallback = EXERCISE_MEDIA[row.id];
      const rawGroup = (row.muscle_group ?? '').trim();
      const rawEquipment = (row.equipment ?? '').trim();
      return {
        id: row.id,
        name: rawName && !/^\d+$/.test(rawName)
          ? rawName
          : mediaFallback?.name || rawName || row.id,
        group: rawGroup && rawGroup !== 'Outros' ? rawGroup : mediaFallback?.group || rawGroup || 'Outros',
        equip: rawEquipment && rawEquipment !== 'Outros'
          ? rawEquipment
          : mediaFallback?.equip || rawEquipment || 'Outros',
        rig: (row.rig ?? '').trim() || 'custom',
        cue: row.cue ?? '',
      };
    });

  return result.length ? result : LIB;
}

/**
 * Carrega o catálogo remoto uma única vez e o deixa disponível para todas as
 * telas (inclusive as do aluno). Sem isso, a tela de treino do aluno no PWA
 * resolvia os ids fora do catálogo local e exibia "0001", "0002", etc. no
 * lugar dos nomes dos exercícios.
 */
let primePromise: Promise<void> | null = null;
export function primeExerciseCatalog(): Promise<void> {
  if (!primePromise) {
    primePromise = loadExerciseCatalog()
      .then((list) => { setExerciseCatalog(list); })
      .catch((error) => {
        primePromise = null;
        console.warn('Não foi possível carregar o catálogo de exercícios:', error);
      });
  }
  return primePromise;
}
