import { create } from 'zustand';

export type ToastKind = 'ok' | 'info' | 'warn' | 'err';
export interface Toast { id: string; msg: string; kind: ToastKind; actionLabel?: string; onAction?: () => void }

export type ModalSpec =
  | { type: 'studentForm'; id?: string }
  | { type: 'programForm'; id?: string }
  | { type: 'invite'; id: string }
  | { type: 'studentDetail'; id: string }
  | { type: 'picker' }
  | { type: 'partnerPicker'; itemIndex: number }
  | { type: 'demo'; exId: string; itemIndex?: number; workoutId?: string }
  | { type: 'workoutPreview'; workoutId: string }
  | { type: 'guide' }
  | { type: 'plans' }
  | { type: 'subscription' }
  | { type: 'techPaywall' }
  | { type: 'studentLimit' }
  | { type: 'notesPaywall' }
  | { type: 'loadHistoryPaywall' }
  | { type: 'session'; id: string }
  | { type: 'message' }
  | { type: 'notifications' }
  | { type: 'confirm'; title: string; body: string; confirmLabel: string; danger?: boolean; onConfirm: () => void }
  | { type: 'unsaved' };

interface UIState {
  toasts: Toast[];
  modal: ModalSpec | null;
  toast: (msg: string, kind?: ToastKind, action?: { label: string; fn: () => void }) => void;
  dismiss: (id: string) => void;
  open: (m: ModalSpec) => void;
  close: () => void;
}

export const useUI = create<UIState>((set, get) => ({
  toasts: [],
  modal: null,
  toast(msg, kind = 'ok', action) {
    const id = Math.random().toString(36).slice(2);
    set({ toasts: [...get().toasts.slice(-2), { id, msg, kind, actionLabel: action?.label, onAction: action?.fn }] });
    setTimeout(() => get().dismiss(id), action ? 8000 : 4200);
  },
  dismiss(id) { set({ toasts: get().toasts.filter((t) => t.id !== id) }); },
  open(m) { set({ modal: m }); },
  close() { set({ modal: null }); },
}));

export const toast = (msg: string, kind?: ToastKind, action?: { label: string; fn: () => void }) =>
  useUI.getState().toast(msg, kind, action);
export const openModal = (m: ModalSpec) => useUI.getState().open(m);
export const closeModal = () => useUI.getState().close();