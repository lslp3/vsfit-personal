import { Program, Student, Workout } from './types';
import { studentProfileId } from './programs';

const NOTIFICATION_MAX_AGE = 30 * 864e5;

export interface StudentPublicationNotification {
  id: string;
  kind: 'workout' | 'program';
  title: string;
  sub: string;
  ts: number;
  unread: boolean;
  workoutId?: string;
  programId?: string;
}

export function buildStudentPublicationNotifications(
  student: Student,
  workouts: Workout[],
  programs: Program[],
  notificationSeenAt: number,
  readIds: string[],
  dismissedIds: string[],
  now = Date.now(),
): StudentPublicationNotification[] {
  const recentAfter = now - NOTIFICATION_MAX_AGE;
  const profileId = studentProfileId(student);
  const programsById = new Map(programs.map((program) => [program.id, program]));
  const seenIds = new Set(readIds);
  const dismissed = new Set(dismissedIds);
  const notifications: StudentPublicationNotification[] = [];

  programs
    .map((program) => ({ program, ts: program.publishedAt ?? program.createdAt }))
    .filter(({ program, ts }) => program.studentId === profileId && ts >= recentAfter && ts <= now)
    .forEach(({ program, ts }) => {
      const id = `pub-program-${program.id}-${ts}`;
      notifications.push({
        id,
        kind: 'program',
        title: 'Novo programa publicado',
        sub: program.name,
        ts,
        unread: ts > notificationSeenAt && !seenIds.has(id) && !dismissed.has(id),
        programId: program.id,
      });
    });

  workouts
    .filter((workout) => {
      const program = workout.programId ? programsById.get(workout.programId) : undefined;
      return workout.studentId === student.id
        || (!!program && program.studentId === profileId);
    })
    .forEach((workout) => {
      const ts = workout.updatedAt;
      if (!Number.isFinite(ts) || ts < recentAfter || ts > now) return;

      const program = workout.programId ? programsById.get(workout.programId) : undefined;
      if (program && program.studentId === profileId) return;

      const id = `pub-workout-${workout.id}-${ts}`;
      notifications.push({
        id,
        kind: 'workout',
        title: 'Novo treino disponível',
        sub: workout.title,
        ts,
        unread: ts > notificationSeenAt && !seenIds.has(id) && !dismissed.has(id),
        workoutId: workout.id,
      });
    });

  return notifications.sort((a, b) => b.ts - a.ts);
}
