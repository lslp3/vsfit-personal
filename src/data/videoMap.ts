// Fonte unica de video/imagem por exId. O app NUNCA pede URL manual.
import { Platform } from 'react-native';
import { EXERCISE_MEDIA } from '../domain/mediaCatalog';

// URL publica correta do Supabase Storage:
// {PROJECT}/storage/v1/object/public/{bucket}/{path}
const BASE = 'https://knnoerlkvztlggbeuwvl.supabase.co/storage/v1/object/public/exercise-videos';
const IMAGE_CACHE_VERSION = '20261204-1';

function imageUrl(file: string): string {
  const url = `${BASE}/images/${file}.jpg`;
  return Platform.OS === 'android' ? `${url}?v=${IMAGE_CACHE_VERSION}` : url;
}

// slug do arquivo (mesmo para video.mp4 e image.jpg) por exId do app
const FILE: Record<string, string> = {
  'supino-reto': '0020-supino-reto-barra',
  'supino-incl': '0154-supino-inclinado-halteres',
  'crucifixo-maq': '0045-peck-deck',
  'crossover': '0048-crucifixo-na-polia',
  'flexao': '0248-flexao-de-bracos',
  'puxada-alta': '0184-puxada-alta-polia',
  'remada-curvada': '0027-remada-curvada-barra',
  'remada-baixa': '0161-remada-baixa-iso-lateral',
  'face-pull': '0103-face-pull-polia',
  'agacho': '0226-agachamento-com-pausa-barra',
  'leg-45': '0197-leg-press-maquina',
  'extensora': '0196-cadeira-extensora-maquina',
  'flexora': '0205-mesa-flexora-maquina',
  'stiff': '0128-good-morning-barra',
  'pelvica': '0148-elevacao-pelvica',
  'panturrilha': '0052-panturrilha-maquina',
  'bulgaro': '0040-agachamento-bulgaro-barra',
  'desenvolvimento': '0221-desenvolvimento-halteres',
  'elev-lateral': '0192-elevacao-lateral-polia',
  'encolhimento': '0306-encolhimento-barra',
  'rosca-direta': '0030-rosca-direta-barra',
  'rosca-martelo': '0132-rosca-martelo-elastico',
  'rosca-scott': '0237-rosca-scott-barra',
  'triceps-corda': '0393-triceps-na-polia-com-corda',
  'triceps-testa': '0336-triceps-testa-barra',
  'mergulho-banco': '0019-triceps-banco',
  'prancha': '0231-prancha-abdominal',
  'abd-supra': '0073-abdominal',
};

const ANDROID_FILE: Record<string, string> = {
  'remada-baixa': '0288-remada-baixa-com-triangulo-polia',
  'agacho': '0347-agachamento-barra',
  'stiff': '0366-stiff',
  'bulgaro': '0041-agachamento-bulgaro-halteres',
  'elev-lateral': '0193-elevacao-lateral-halteres',
  'encolhimento': '0308-encolhimento-halteres',
  'rosca-martelo': '0134-rosca-martelo-halteres',
};

function fileFor(exId: string): string | undefined {
  return Platform.OS === 'android' ? ANDROID_FILE[exId] ?? FILE[exId] : FILE[exId];
}

// Catalogo remoto (exercise_media): mesma identidade por hevy_id.
// Registrado em memoria na leitura do catalogo; nunca sobrescreve FILE.
const EXTRA: Record<string, { video: string; image: string }> = {};
export function registerExerciseMedia(id: string, video: string, image: string) {
  EXTRA[id] = { video, image };
}

export function getVideoUrl(exId: string, override?: string): string {
  if (override && override.trim()) return override.trim();
  const f = fileFor(exId);
  if (f) {
    const url = BASE + '/videos/' + f + '.mp4';
    return exId === 'supino-reto' ? url + '?fit=safe-v2' : url;
  }
  if (Platform.OS === 'android' && /^\d{4}$/.test(exId)) {
    const media = EXERCISE_MEDIA[exId];
    if (media) return `${BASE}/${media.videoPath}`;
  }
  return EXTRA[exId]?.video ?? '';
}

export function getImageUrl(exId: string): string {
  const f = fileFor(exId);
  if (f) return imageUrl(f.split('-')[0]);
  if (Platform.OS === 'android' && /^\d{4}$/.test(exId)) {
    return imageUrl(exId);
  }
  return EXTRA[exId]?.image ?? '';
}

// usado no chip "video ok" do Builder
const videoMap: Record<string, string> = Object.keys(FILE).reduce((acc, k) => {
  const file = fileFor(k);
  if (file) acc[k] = BASE + '/videos/' + file + '.mp4';
  return acc;
}, {} as Record<string, string>);

if (Platform.OS === 'android') {
  Object.entries(EXERCISE_MEDIA).forEach(([id, media]) => {
    videoMap[id] = `${BASE}/${media.videoPath}`;
  });
}

export const VIDEO_MAP = videoMap;
