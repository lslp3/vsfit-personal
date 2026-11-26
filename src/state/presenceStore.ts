import { create } from 'zustand';

interface PresenceState {
  connected: boolean;
  coachOnline: boolean;
  onlineStudentIds: string[];
  setPresence: (coachOnline: boolean, onlineStudentIds: string[]) => void;
  setConnected: (connected: boolean) => void;
  clear: () => void;
}

export const usePresence = create<PresenceState>((set) => ({
  connected: false,
  coachOnline: false,
  onlineStudentIds: [],
  setPresence: (coachOnline, onlineStudentIds) => set({ coachOnline, onlineStudentIds }),
  setConnected: (connected) => set({ connected }),
  clear: () => set({ connected: false, coachOnline: false, onlineStudentIds: [] }),
}));
