import { create } from 'zustand';
import { SetLog, Session, Workout } from '../domain/types';
import { clamp, todayKey } from '../domain/library';
import { Step, autoStarts, compileWorkout, isEffort, logLabel } from '../engine/compile';
import { playTone } from '../engine/audio';
import { cancelTimerEnd, haptic, scheduleTimerEnd } from '../services/native';
import { generateUUID, useApp } from './appStore';
import { toast } from './uiStore';

export interface ExecState {
  active: boolean;
  preview: boolean;
  workout: Workout | null;
  steps: Step[];
  i: number;
  logs: SetLog[];
  startedAt: number;
  elapsed: number;
  timerTotal: number;
  timerLeft: number;
  timerRunning: boolean;
  endsAt: number | null;
  awaiting: boolean;
  finished: boolean;
  partial: boolean;
  menu: boolean;
  reps: number;
  load: number;
  rpe: number | null;
  demoPlaying: boolean;
  demoSpeed: number;

  start: (w: Workout, preview?: boolean) => void;
  tick: () => void;
  advance: () => void;
  completeSet: () => void;
  skipTimer: () => void;
  addTime: (d: number) => void;
  toggleTimer: () => void;
  startTimed: () => void;
  skipExercise: () => void;
  restartExercise: () => void;
  step: (f: 'reps' | 'load', d: number) => void;
  setRpe: (v: number) => void;
  setDemo: (playing: boolean, speed?: number) => void;
  openMenu: () => void;
  closeMenu: (resume?: boolean) => void;
  endPartial: () => void;
  discard: () => void;
  save: () => Promise<void>;
}

const initial = {
  active: false, preview: false, workout: null as Workout | null, steps: [] as Step[], i: 0,
  logs: [] as SetLog[], startedAt: 0, elapsed: 0, timerTotal: 0, timerLeft: 0, timerRunning: false,
  endsAt: null as number | null, awaiting: false, finished: false, partial: false, menu: false,
  reps: 0, load: 0, rpe: null as number | null, demoPlaying: true, demoSpeed: 1,
};

let menuWasRunning = false;

export const useExec = create<ExecState>((set, get) => {
  const setup = () => {
    const s = get().steps[get().i];
    if (!s) return;
    const patch: Partial<ExecState> = {
      awaiting: false, timerTotal: 0, timerLeft: 0, timerRunning: false, endsAt: null,
      rpe: null, demoPlaying: true,
      reps: s.k === 'amrap' ? 0 : isEffort(s.k) ? s.reps[1] : 0,
      load: s.load ?? 0,
    };
    set(patch);
    if (s.k === 'switch') {
      // Transição combinada: sem contagem automática. Só avança quando o aluno confirma.
    } else if (autoStarts(s.k)) {
      startTimer(s.sec);
      playTone(s.k === 'swap' ? 'drop' : 'rest');
      haptic.medium();
      scheduleTimerEnd(s.sec, 'Descanso concluído', `Hora de ${s.next?.ex.name ?? 'voltar ao treino'}`);
    } else if (s.k === 'work') {
      playTone('go');
      haptic.medium();
    }
  };

  const startTimer = (sec: number) => {
    set({ timerTotal: sec, timerLeft: sec, timerRunning: true, endsAt: Date.now() + sec * 1000 });
  };

  const logCurrent = (extra: Partial<SetLog> = {}) => {
    const s = get().steps[get().i];
    if (!s) return;
    const log: SetLog = {
      ei: s.ei, exId: s.ex.id, exName: s.ex.name, tech: s.entry.tech,
      label: logLabel(s), reps: get().reps | 0, load: +get().load || 0, rpe: get().rpe, ...extra,
    };
    set({ logs: [...get().logs, log] });
  };

  const onTimerEnd = () => {
    const s = get().steps[get().i];
    if (!s) return;
    set({ timerRunning: false, timerLeft: 0, endsAt: null });
    cancelTimerEnd();
    playTone('go');
    haptic.success();
    if (s.k === 'hold' || s.k === 'amrap') { logCurrent({ secs: s.sec }); get().advance(); return; }
    if (useApp.getState().settings.autoflow) get().advance();
    else set({ awaiting: true });
  };

  return {
    ...initial,

    start(w, preview = false) {
      if (!w.items.length) { toast('Este treino ainda não tem exercícios.', 'err'); return; }
      cancelTimerEnd();
      const steps = compileWorkout(w);
      set({ ...initial, active: true, preview, workout: w, steps, startedAt: Date.now() });
      setup();
      playTone('go');
    },

    tick() {
      const st = get();
      if (!st.active || st.finished) return;
      const el = Math.floor((Date.now() - st.startedAt) / 1000);
      if (el !== st.elapsed) set({ elapsed: el });
      if (st.timerRunning && st.endsAt) {
        const left = Math.max(0, (st.endsAt - Date.now()) / 1000);
        const prevCeil = Math.ceil(st.timerLeft);
        const ceil = Math.ceil(left);
        set({ timerLeft: left });
        if (ceil !== prevCeil && ceil <= 3 && ceil > 0) { playTone('tick'); haptic.tap(); }
        if (left <= 0) onTimerEnd();
      }
    },

    advance() {
      cancelTimerEnd();
      const next = get().i + 1;
      if (next >= get().steps.length) {
        set({ finished: true, partial: false, timerRunning: false, endsAt: null });
        playTone('done');
        haptic.success();
        return;
      }
      set({ i: next });
      setup();
    },

    completeSet() { logCurrent(); playTone('go'); haptic.heavy(); get().advance(); },
    skipTimer() { cancelTimerEnd(); get().advance(); },

    addTime(d) {
      const st = get();
      const total = Math.max(3, st.timerTotal + d);
      if (st.timerRunning && st.endsAt) {
        const endsAt = st.endsAt + d * 1000;
        set({ timerTotal: total, endsAt, timerLeft: Math.max(0, (endsAt - Date.now()) / 1000) });
        scheduleTimerEnd(Math.max(0, (endsAt - Date.now()) / 1000), 'Descanso concluído', 'Bora para a próxima série.');
      } else {
        set({ timerTotal: total, timerLeft: Math.max(0, st.timerLeft + d) });
      }
      playTone('tick');
    },

    toggleTimer() {
      const st = get();
      if (st.timerTotal <= 0) return;
      if (st.timerRunning && st.endsAt) {
        const left = Math.max(0, (st.endsAt - Date.now()) / 1000);
        set({ timerRunning: false, timerLeft: left, endsAt: null });
        cancelTimerEnd();
      } else {
        set({ timerRunning: true, endsAt: Date.now() + st.timerLeft * 1000 });
        scheduleTimerEnd(st.timerLeft, 'Descanso concluído', 'Bora para a próxima série.');
      }
      haptic.tap();
    },

    startTimed() {
      const s = get().steps[get().i];
      if (!s) return;
      startTimer(s.sec);
      playTone('go');
      haptic.medium();
      scheduleTimerEnd(s.sec, s.k === 'hold' ? 'Sustentação concluída' : 'Tempo esgotado', 'Registre suas repetições.');
    },

    skipExercise() {
      const s = get().steps[get().i];
      if (!s) return;
      const ni = get().steps.findIndex((x, idx) => idx > get().i && x.ei > s.ei);
      cancelTimerEnd();
      if (ni >= 0) { set({ i: ni }); setup(); }
      else { set({ finished: true, partial: false, timerRunning: false }); playTone('done'); }
      toast('Exercício pulado.', 'info');
    },

    restartExercise() {
      const s = get().steps[get().i];
      if (!s) return;
      const first = get().steps.findIndex((x) => x.ei === s.ei);
      set({ logs: get().logs.filter((l) => l.ei !== s.ei), i: first, menu: false, finished: false });
      setup();
      toast('Exercício reiniciado.', 'info');
    },

    step(f, d) {
      if (f === 'reps') {
        set({ reps: clamp((get().reps | 0) + d, 0, 99) });
        if (d > 0) { playTone('rep'); haptic.tap(); }
      } else {
        set({ load: clamp(Math.round((get().load + d) * 2) / 2, 0, 600) });
        haptic.tap();
      }
    },

    setRpe(v) { set({ rpe: get().rpe === v ? null : v }); haptic.phase(); },
    setDemo(playing, speed) { set({ demoPlaying: playing, ...(speed != null ? { demoSpeed: speed } : {}) }); },

    openMenu() {
      const st = get();
      menuWasRunning = st.timerRunning;
      if (st.timerRunning && st.endsAt) {
        set({ timerRunning: false, timerLeft: Math.max(0, (st.endsAt - Date.now()) / 1000), endsAt: null });
      }
      cancelTimerEnd();
      set({ menu: true, demoPlaying: false });
    },

    closeMenu(resume = true) {
      set({ menu: false, demoPlaying: true });
      const st = get();
      if (resume && menuWasRunning && st.timerLeft > 0) {
        set({ timerRunning: true, endsAt: Date.now() + st.timerLeft * 1000 });
        scheduleTimerEnd(st.timerLeft, 'Descanso concluído', 'Bora para a próxima série.');
      }
      menuWasRunning = false;
    },

    endPartial() {
      cancelTimerEnd();
      set({ menu: false, finished: true, partial: true, timerRunning: false, endsAt: null });
      playTone('done');
    },

    discard() {
      cancelTimerEnd();
      const wasPreview = get().preview;
      set({ ...initial });
      toast(wasPreview ? 'Prévia encerrada.' : 'Sessão descartada — nada foi salvo.', 'info');
    },

    async save() {
      const st = get();
      const w = st.workout;
      if (!w) { set({ ...initial }); return; }
      const duration = Math.floor((Date.now() - st.startedAt) / 1000);
      const volume = st.logs.reduce((a, l) => a + (l.reps || 0) * (l.load || 0), 0);
      const rpes = st.logs.filter((l) => l.rpe != null);
      const rpeAvg = rpes.length ? +(rpes.reduce((a, l) => a + (l.rpe ?? 0), 0) / rpes.length).toFixed(1) : null;

      if (!st.preview) {
        const app = useApp.getState();
        const sid = app.activeStudentId ?? app.students[0]?.id;
        if (sid) {
          const session: Session = {
            id: generateUUID(), studentId: sid, workoutId: w.id, title: w.title, date: todayKey(), ts: Date.now(),
            duration, volume, sets: st.logs.length, rpeAvg, partial: st.partial, logs: st.logs,
          };
          try {
            await app.recordSession(session);
          } catch (error: any) {
            toast(error.message ?? 'Erro ao salvar sessão. Tente novamente.', 'err');
            return;
          }
        }
      }
      const wasPreview = st.preview;
      set({ ...initial });
      cancelTimerEnd();
      toast(
        wasPreview ? 'Prévia encerrada — nada foi salvo.'
          : st.partial ? 'Sessão parcial salva no histórico.'
          : `Treino salvo! ${Math.round(volume).toLocaleString('pt-BR')} kg de volume.`,
        wasPreview ? 'info' : 'ok',
      );
    },
  };
});

export const currentStep = (s: ExecState): Step | null => s.steps[s.i] ?? null;

export function execStats(s: ExecState) {
  const duration = Math.floor((Date.now() - s.startedAt) / 1000);
  const volume = s.logs.reduce((a, l) => a + (l.reps || 0) * (l.load || 0), 0);
  const rpes = s.logs.filter((l) => l.rpe != null);
  return {
    duration, volume, sets: s.logs.length,
    rpeAvg: rpes.length ? +(rpes.reduce((a, l) => a + (l.rpe ?? 0), 0) / rpes.length).toFixed(1) : null,
  };
}