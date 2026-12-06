import type { ImageSourcePropType } from 'react-native';
import { Workout } from './types';

type MuscleImageKey = 'peito' | 'pernas' | 'costas' | 'ombros' | 'abdomen' | 'bracos';

const MUSCLE_IMAGE_KEYS: MuscleImageKey[] = [
  'peito', 'pernas', 'costas', 'ombros', 'abdomen', 'bracos',
];

const WORKOUT_CARD_IMAGES: Record<MuscleImageKey, ImageSourcePropType> = {
  peito: require('../../assets/peito-card.jpg'),
  pernas: require('../../assets/pernas-card.jpg'),
  costas: require('../../assets/costas-card.jpg'),
  ombros: require('../../assets/ombros-card.jpg'),
  abdomen: require('../../assets/abdomen-card.jpg'),
  bracos: require('../../assets/bracos-card.jpg'),
};

const WORKOUT_BACKGROUND_IMAGES: Record<MuscleImageKey, ImageSourcePropType> = {
  peito: require('../../assets/peito.png'),
  pernas: require('../../assets/pernas.jpg'),
  costas: require('../../assets/costas.png'),
  ombros: require('../../assets/ombros.png'),
  abdomen: require('../../assets/abdomen.png'),
  bracos: require('../../assets/bracos.png'),
};

const WORKOUT_PHOTO_IMAGES: Record<'biceps' | 'peito' | 'pernas' | 'costas' | 'funcional', ImageSourcePropType> = {
  biceps: require('../../assets/images/workouts/treino-biceps.png'),
  peito: require('../../assets/images/workouts/treino-peito.png'),
  pernas: require('../../assets/images/workouts/treino-pernas.png'),
  costas: require('../../assets/images/workouts/treino-costas.png'),
  funcional: require('../../assets/images/workouts/treino-funcional.png'),
};

export function getWorkoutPhotoBackground(focus?: string | null, title?: string | null): ImageSourcePropType {
  const text = `${focus ?? ''} ${title ?? ''}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  if (/(biceps|bracos|rosca|triceps)/.test(text)) return WORKOUT_PHOTO_IMAGES.biceps;
  if (/(peito|peitoral|supino)/.test(text)) return WORKOUT_PHOTO_IMAGES.peito;
  if (/(pernas|inferiores|quadriceps|posterior|gluteo|agachamento)/.test(text)) {
    return WORKOUT_PHOTO_IMAGES.pernas;
  }
  if (/(costas|dorsal|remada|puxada)/.test(text)) return WORKOUT_PHOTO_IMAGES.costas;
  return WORKOUT_PHOTO_IMAGES.funcional;
}

function getMuscleImageKey(...values: Array<string | null | undefined>): MuscleImageKey {
  const text = values.filter(Boolean).join(' ').toLocaleLowerCase('pt-BR');

  if (/(peito|tr[íi]ceps|supino)/.test(text)) return 'peito';
  if (/(pernas|inferiores|quadr[íi]ceps|posterior|gl[úu]teo|agachamento)/.test(text)) return 'pernas';
  if (/(costas|dorsal|b[íi]ceps|remada|puxada)/.test(text)) return 'costas';
  if (/(ombros|deltoide|eleva[çc][ãa]o)/.test(text)) return 'ombros';
  if (/(abd[ôo]men|core|abdominal)/.test(text)) return 'abdomen';
  if (/(bra[çc]os|rosca)/.test(text)) return 'bracos';

  return 'peito';
}

function workoutImageKeys(workouts: Workout[]): MuscleImageKey[] {
  const used = new Set<MuscleImageKey>();
  return workouts.map((workout, index) => {
    const preferred = getMuscleImageKey(workout.focus, workout.title);
    const image = used.has(preferred)
      ? MUSCLE_IMAGE_KEYS.find((key) => !used.has(key)) ?? MUSCLE_IMAGE_KEYS[index % MUSCLE_IMAGE_KEYS.length]
      : preferred;
    used.add(image);
    return image;
  });
}

export function getWorkoutCardImageForFocus(focus?: string | null, title?: string | null): ImageSourcePropType {
  return WORKOUT_CARD_IMAGES[getMuscleImageKey(focus, title)];
}

export function getWorkoutImages(workouts: Workout[]): ImageSourcePropType[] {
  return workoutImageKeys(workouts).map((key) => WORKOUT_CARD_IMAGES[key]);
}

export function getWorkoutBackgroundImage(workout: Workout, workouts: Workout[]): ImageSourcePropType {
  const index = workouts.findIndex((item) => item.id === workout.id);
  const key = index < 0
    ? getMuscleImageKey(workout.focus, workout.title)
    : workoutImageKeys(workouts)[index];
  return WORKOUT_BACKGROUND_IMAGES[key];
}
