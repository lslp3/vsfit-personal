import { todayKey } from './library';
import { Program, ProgramSettings, Student, Workout, WORKOUT_DAYS } from './types';

export type ProgramStatus = 'ativo' | 'expirado' | 'futuro';

export const DEFAULT_PROGRAM_SETTINGS: ProgramSettings = {
  allow_pdf_download: false,
  auto_delete_expired: false,
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidISODate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

const MO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** Converte YYYY-MM-DD para Date local (sem deslocamento de fuso). */
function dateOf(value: string): Date | null {
  if (!isValidISODate(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function shortDate(value: string): string {
  const d = dateOf(value);
  return d ? `${String(d.getDate()).padStart(2, '0')} ${MO[d.getMonth()]}` : value;
}

export function programPeriod(p: Program): string {
  return `${shortDate(p.startDate)} - ${shortDate(p.endDate)}`;
}

export function programStatus(p: Program, today: string = todayKey()): ProgramStatus {
  if (today < p.startDate) return 'futuro';
  if (today > p.endDate) return 'expirado';
  return 'ativo';
}

export interface ProgramView {
  program: Program;
  status: ProgramStatus;
}

/** Chamada ao abrir o app/tela: status e derivado das datas, sem mutar o banco. */
export function checkProgramExpiration(programs: Program[], today: string = todayKey()): ProgramView[] {
  return programs.map((program) => ({ program, status: programStatus(program, today) }));
}

/** No Supabase, programas apontam para profiles.id; treinos apontam para students.id. */
export function studentProfileId(student: Student): string {
  return student.profileId || student.id;
}

/** Esconde treinos de programas vencidos quando auto_delete_expired esta ativo. */
export function visibleWorkouts(programs: Program[], workouts: Workout[], today: string = todayKey()): Workout[] {
  const hidden = new Set(
    checkProgramExpiration(programs, today)
      .filter((view) => view.status === 'expirado' && view.program.settings.auto_delete_expired)
      .map((view) => view.program.id),
  );
  return workouts.filter((workout) => !workout.programId || !hidden.has(workout.programId));
}

/** Ordem fixa da semana: seg, ter, qua, qui, sex, sab, dom. Sem dia vai por ultimo. */
export function sortWorkoutsByDay(workouts: Workout[]): Workout[] {
  const dayOrder = (day: Workout['dayOfWeek']) => {
    const index = WORKOUT_DAYS.findIndex((item) => item.value === day);
    return index === -1 ? WORKOUT_DAYS.length : index;
  };
  return [...workouts].sort((a, b) =>
    dayOrder(a.dayOfWeek) - dayOrder(b.dayOfWeek)
    || a.title.localeCompare(b.title, 'pt-BR')
    || a.updatedAt - b.updatedAt,
  );
}

export function workoutLetter(index: number): string {
  let value = index + 1;
  let label = '';
  while (value > 0) {
    const remainder = (value - 1) % 26;
    label = String.fromCharCode(65 + remainder) + label;
    value = Math.floor((value - 1) / 26);
  }
  return label;
}
