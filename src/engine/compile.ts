import { exById } from '../domain/library';
import { Exercise, Technique, Workout, WorkoutItem } from '../domain/types';

export type StepKind = 'prep' | 'work' | 'rest' | 'pause' | 'swap' | 'switch' | 'hold' | 'amrap';

export interface Step {
  id: string;
  k: StepKind;
  ei: number;
  entry: WorkoutItem;
  ex: Exercise;
  tech: Technique | 'rest';
  set: number;
  sets: number;
  reps: [number, number];
  load: number;
  sec: number;
  drop?: number;
  drops?: number;
  pause?: number;
  pauses?: number;
  main?: boolean;
  side?: 'A1' | 'A2';
  exB?: Exercise;
  from?: number;
  to?: number;
  pct?: number;
  between?: boolean;
  next?: Step;
}

const round2 = (n: number) => Math.round(n * 2) / 2;

/**
 * Compila um treino em uma linha do tempo de etapas.
 * Cada técnica gera um fluxo DIFERENTE — é isto que torna a execução inteligente.
 */
export function compileWorkout(w: Workout): Step[] {
  const blocks: Step[][] = [];
  let n = 0;
  const mk = (p: Partial<Step> & { k: StepKind; ei: number; entry: WorkoutItem; ex: Exercise }): Step => ({
    id: `s${n++}`,
    tech: p.entry.tech,
    set: 1, sets: p.entry.sets,
    reps: [p.entry.repsMin, p.entry.repsMax],
    load: p.entry.load, sec: 0,
    ...p,
  } as Step);

  w.items.forEach((it, ei) => {
    const ex = exById(it.exId);
    const b: Step[] = [];
    b.push(mk({ k: 'prep', ei, entry: it, ex }));

    switch (it.tech) {
      case 'normal':
        for (let s = 1; s <= it.sets; s++) {
          b.push(mk({ k: 'work', ei, entry: it, ex, set: s, sets: it.sets }));
          if (s < it.sets) b.push(mk({ k: 'rest', ei, entry: it, ex, tech: 'rest', sec: it.rest }));
        }
        break;

      case 'drop':
        for (let s = 1; s <= it.sets; s++) {
          for (let d = 1; d <= it.drops; d++) {
            const load = round2(it.load * Math.pow(1 - it.dropPct / 100, d - 1));
            b.push(mk({ k: 'work', ei, entry: it, ex, set: s, sets: it.sets, drop: d, drops: it.drops, load }));
            if (d < it.drops) {
              b.push(mk({
                k: 'swap', ei, entry: it, ex, sec: it.swap, from: load,
                to: round2(it.load * Math.pow(1 - it.dropPct / 100, d)),
                pct: it.dropPct, drop: d, drops: it.drops,
              }));
            }
          }
          if (s < it.sets) b.push(mk({ k: 'rest', ei, entry: it, ex, tech: 'rest', sec: it.rest }));
        }
        break;

      case 'rp':
        for (let s = 1; s <= it.sets; s++) {
          b.push(mk({ k: 'work', ei, entry: it, ex, set: s, sets: it.sets, main: true, pauses: it.pauses }));
          for (let p = 1; p <= it.pauses; p++) {
            b.push(mk({ k: 'pause', ei, entry: it, ex, sec: it.pauseSec, pause: p, pauses: it.pauses }));
            b.push(mk({
              k: 'work', ei, entry: it, ex, set: s, sets: it.sets,
              pause: p, pauses: it.pauses, reps: [it.miniMin, it.miniMax],
            }));
          }
          if (s < it.sets) b.push(mk({ k: 'rest', ei, entry: it, ex, tech: 'rest', sec: it.rest }));
        }
        break;

      case 'bi': {
        const exB = exById(it.partnerId);
        for (let r = 1; r <= it.sets; r++) {
          b.push(mk({ k: 'work', ei, entry: it, ex, set: r, sets: it.sets, side: 'A1', exB, reps: [it.repsMin, it.repsMax], load: it.load }));
          b.push(mk({ k: 'switch', ei, entry: it, ex, exB, sec: it.swap || 8, set: r, sets: it.sets }));
          b.push(mk({ k: 'work', ei, entry: it, ex: exB, set: r, sets: it.sets, side: 'A2', reps: [it.repsB, it.repsB], load: it.loadB }));
          if (r < it.sets) b.push(mk({ k: 'rest', ei, entry: it, ex, tech: 'rest', sec: it.rest }));
        }
        break;
      }

      case 'iso':
        for (let s = 1; s <= it.sets; s++) {
          b.push(mk({ k: 'hold', ei, entry: it, ex, set: s, sets: it.sets, sec: it.hold }));
          if (s < it.sets) b.push(mk({ k: 'rest', ei, entry: it, ex, tech: 'rest', sec: it.rest }));
        }
        break;

      case 'amrap':
        for (let s = 1; s <= it.sets; s++) {
          b.push(mk({ k: 'amrap', ei, entry: it, ex, set: s, sets: it.sets, sec: it.dur }));
          if (s < it.sets) b.push(mk({ k: 'rest', ei, entry: it, ex, tech: 'rest', sec: it.rest }));
        }
        break;
    }
    blocks.push(b);
  });

  const steps: Step[] = [];
  blocks.forEach((b, i) => {
    steps.push(...b);
    if (i < blocks.length - 1) {
      const prev = b[0];
      steps.push(mk({
        k: 'rest', ei: prev.ei, entry: prev.entry, ex: prev.ex, tech: 'rest',
        sec: prev.entry.rest || 75, between: true,
      }));
    }
  });

  // Encadeia "a seguir" para descansos e pausas
  steps.forEach((s, i) => {
    if (s.k === 'rest' || s.k === 'pause') {
      for (let j = i + 1; j < steps.length; j++) {
        if (['work', 'hold', 'amrap'].includes(steps[j].k)) { s.next = steps[j]; break; }
      }
    }
    if (s.k === 'swap') s.next = steps[i + 1];
    if (s.k === 'switch') s.next = steps[i + 1];
  });

  return steps;
}

export const isTimed = (k: StepKind) => ['rest', 'pause', 'swap', 'switch', 'hold', 'amrap'].includes(k);
export const autoStarts = (k: StepKind) => ['rest', 'pause', 'swap', 'switch'].includes(k);
export const isEffort = (k: StepKind) => ['work', 'hold', 'amrap'].includes(k);

export function stepLabel(s: Step): string {
  switch (s.k) {
    case 'prep': return 'Prepare-se';
    case 'work':
      if (s.tech === 'drop') return `Drop ${s.drop} de ${s.drops}`;
      if (s.tech === 'rp') return s.main ? 'Série principal' : `Mini-série · pós-pausa ${s.pause}`;
      if (s.tech === 'bi') return `${s.side} · Round ${s.set} de ${s.sets}`;
      return `Série ${s.set} de ${s.sets}`;
    case 'rest': return s.between ? 'Descanso entre exercícios' : 'Descanso';
    case 'pause': return `Pausa curta ${s.pause}/${s.pauses} · Rest-pause`;
    case 'swap': return 'Troca de carga · sem descanso';
    case 'switch': return 'Sem descanso · próximo exercício';
    case 'hold': return `Isometria · Série ${s.set} de ${s.sets}`;
    case 'amrap': return `AMRAP · Série ${s.set} de ${s.sets}`;
  }
}

export function logLabel(s: Step): string {
  if (s.k === 'hold') return `S${s.set} · ${s.sec}s`;
  if (s.k === 'amrap') return `S${s.set} · ${s.sec}s`;
  if (s.tech === 'drop') return `Drop ${s.drop}`;
  if (s.tech === 'rp') return s.main ? 'Principal' : `Pausa ${s.pause} · mini`;
  if (s.tech === 'bi') return `${s.side} · R${s.set}`;
  return `Série ${s.set}`;
}