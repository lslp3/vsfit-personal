import { create } from 'zustand';
import { Workout, WorkoutItem } from '../domain/types';

interface BuilderState {
  draft: Workout | null;
  dirty: boolean;
  setDraft: (draft: Workout | null) => void;
  updateDraft: (update: (draft: Workout) => Workout) => void;
  setDirty: (dirty: boolean) => void;
  addExercise: (item: WorkoutItem) => boolean;
}

export const useBuilder = create<BuilderState>((set, get) => ({
  draft: null,
  dirty: false,
  setDraft(draft) {
    set({ draft, dirty: false });
  },
  updateDraft(update) {
    const draft = get().draft;
    if (!draft) return;
    set({ draft: update(draft), dirty: true });
  },
  setDirty(dirty) {
    set({ dirty });
  },
  addExercise(item) {
    const draft = get().draft;
    if (!draft) return false;
    // Regra de negocio: um exercicio so pode existir uma vez por treino.
    // A comparacao usa o ID estavel (exId), nunca o nome. Item existente
    // (inclusive sua prescricao, series e tecnica) permanece intacto.
    if (draft.items.some((existing) => existing.exId === item.exId)) return false;
    set({ draft: { ...draft, items: [...draft.items, item] }, dirty: true });
    return true;
  },
}));
