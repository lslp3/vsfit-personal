import type { ImageSourcePropType } from 'react-native';
import { Workout } from './types';

const WORKOUT_CARD_IMAGES: ImageSourcePropType[] = [
  require('../../assets/peito.jpg'),
  require('../../assets/pernas.jpg'),
  require('../../assets/costas.jpg'),
  require('../../assets/ombros.jpg'),
  require('../../assets/abdomen.jpg'),
];

function getMuscleImage(...values: Array<string | null | undefined>): ImageSourcePropType {
  const text = values.filter(Boolean).join(' ').toLocaleLowerCase('pt-BR');

  if (/(peito|tr[íi]ceps|supino)/.test(text)) return WORKOUT_CARD_IMAGES[0];
  if (/(pernas|inferiores|quadr[íi]ceps|posterior|gl[úu]teo|agachamento)/.test(text)) return WORKOUT_CARD_IMAGES[1];
  if (/(costas|dorsal|b[íi]ceps|remada|puxada)/.test(text)) return WORKOUT_CARD_IMAGES[2];
  if (/(ombros|deltoide|eleva[çc][ãa]o)/.test(text)) return WORKOUT_CARD_IMAGES[3];
  if (/(abd[ôo]men|core|abdominal)/.test(text)) return WORKOUT_CARD_IMAGES[4];

  return WORKOUT_CARD_IMAGES[0];
}

export function getWorkoutImageForFocus(focus?: string | null, title?: string | null): ImageSourcePropType {
  return getMuscleImage(focus, title);
}

export function getWorkoutImages(workouts: Workout[]): ImageSourcePropType[] {
  const used = new Set<ImageSourcePropType>();
  return workouts.map((workout, index) => {
    const preferred = getMuscleImage(workout.focus, workout.title);
    const image = used.has(preferred)
      ? WORKOUT_CARD_IMAGES.find((source) => !used.has(source)) ?? WORKOUT_CARD_IMAGES[index % WORKOUT_CARD_IMAGES.length]
      : preferred;
    used.add(image);
    return image;
  });
}

export function getWorkoutImage(workout: Workout, workouts: Workout[]): ImageSourcePropType {
  const index = workouts.findIndex((item) => item.id === workout.id);
  return index < 0 ? getWorkoutImageForFocus(workout.focus, workout.title) : getWorkoutImages(workouts)[index];
}
