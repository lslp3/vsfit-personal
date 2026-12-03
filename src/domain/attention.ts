import { Program, Session, Student, Workout, WORKOUT_DAYS } from './types';

const LOOKBACK_DAYS = 7;
const DAY_MS = 864e5;

export interface AttentionEntry {
  id: string;
  studentId: string;
  studentName: string;
  missedCount: number;
  oldestMissedAt: number;
  meta: string;
}

function dateKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function validDateKey(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00`);
  return !Number.isNaN(date.getTime()) && dateKey(date) === value;
}

function ageLabel(days: number) {
  return `${days} ${days === 1 ? 'dia' : 'dias'}`;
}

export function buildAttentionEntries(
  students: Student[],
  workouts: Workout[],
  sessions: Session[],
  programs: Program[],
  now = Date.now(),
): AttentionEntry[] {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const programsById = new Map(programs.map((program) => [program.id, program]));
  const sessionDatesByAssignment = new Map<string, Set<string>>();

  sessions.forEach((session) => {
    const key = `${session.studentId}\u0000${session.workoutId}`;
    const dates = sessionDatesByAssignment.get(key) ?? new Set<string>();
    dates.add(session.date);
    sessionDatesByAssignment.set(key, dates);
  });

  const entries = students
    .filter((student) => student.status === 'ativo')
    .flatMap((student) => {
      const missedDates: number[] = [];
      const studentSince = validDateKey(student.since) ? student.since : null;

      workouts
        .filter((workout) => workout.studentId === student.id && workout.dayOfWeek)
        .forEach((workout) => {
          const weekday = WORKOUT_DAYS.findIndex((day) => day.value === workout.dayOfWeek);
          if (weekday < 0) return;

          const assignmentKey = `${student.id}\u0000${workout.id}`;
          const completedDates = sessionDatesByAssignment.get(assignmentKey);
          const program = workout.programId ? programsById.get(workout.programId) : undefined;
          if (workout.programId && !program) return;
          if (program?.studentId && program.studentId !== student.id) return;

          const updatedDate = Number.isFinite(workout.updatedAt) && workout.updatedAt > 0
            ? dateKey(new Date(workout.updatedAt))
            : null;

          for (let offset = 1; offset <= LOOKBACK_DAYS; offset += 1) {
            const expectedDate = new Date(today);
            expectedDate.setDate(today.getDate() - offset);
            const expectedKey = dateKey(expectedDate);
            const expectedWeekday = (expectedDate.getDay() + 6) % 7;

            if (expectedWeekday !== weekday) continue;
            if (studentSince && expectedKey < studentSince) continue;
            if (updatedDate && expectedKey <= updatedDate) continue;
            if (program && (
              !validDateKey(program.startDate)
              || !validDateKey(program.endDate)
              || expectedKey < program.startDate
              || expectedKey > program.endDate
            )) continue;
            if (completedDates?.has(expectedKey)) continue;

            missedDates.push(expectedDate.getTime());
          }
        });

      if (!missedDates.length) return [];

      missedDates.sort((a, b) => a - b);
      const oldestMissedAt = missedDates[0];
      const daysSinceOldest = Math.floor((today.getTime() - oldestMissedAt) / DAY_MS);
      const missedCount = missedDates.length;
      const workoutLabel = missedCount === 1
        ? '1 treino previsto não realizado'
        : `${missedCount} treinos previstos não realizados`;

      return [{
        id: student.id,
        studentId: student.id,
        studentName: student.name,
        missedCount,
        oldestMissedAt,
        meta: `${workoutLabel} nos últimos ${LOOKBACK_DAYS} dias · mais antigo há ${ageLabel(daysSinceOldest)}`,
      }];
    });

  return entries.sort((a, b) =>
    b.missedCount - a.missedCount || a.oldestMissedAt - b.oldestMissedAt,
  );
}
