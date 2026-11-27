import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { loadExerciseCatalog } from '../data/exerciseCatalog';
import { estMinutes } from '../domain/library';
import { programPeriod, programStatus, ProgramStatus, sortWorkoutsByDay, studentProfileId } from '../domain/programs';
import { Program, Workout } from '../domain/types';
import { useApp } from '../state/appStore';

const STATUS_LABEL: Record<ProgramStatus, string> = {
  ativo: 'Ativo', expirado: 'Concluído', futuro: 'Futuro',
};

const DAY_LABEL: Record<string, string> = {
  monday: 'Segunda-feira', tuesday: 'Terça-feira', wednesday: 'Quarta-feira',
  thursday: 'Quinta-feira', friday: 'Sexta-feira', saturday: 'Sábado', sunday: 'Domingo',
};

const TECH_LABEL: Record<string, string> = {
  normal: 'Normal', drop: 'Drop set', rp: 'Rest-pause', bi: 'Bi-set',
  iso: 'Isometria', amrap: 'AMRAP',
};

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function workoutHtml(workout: Workout, exerciseNames: Map<string, string>): string {
  const day = workout.dayOfWeek ? DAY_LABEL[workout.dayOfWeek] ?? workout.dayOfWeek : 'Dia livre';
  const rows = workout.items.map((item) => {
    const reps = item.repsMax > item.repsMin ? `${item.repsMin}–${item.repsMax}` : String(item.repsMin);
    const name = exerciseNames.get(item.exId) ?? item.exId;
    const details = [
      `${item.sets} séries × ${reps} reps`,
      `${item.load} kg`,
      `${item.rest}s descanso`,
      item.drops > 0 ? `${item.drops} quedas` : null,
      item.tech && item.tech !== 'normal' ? TECH_LABEL[item.tech] ?? item.tech : null,
    ].filter(Boolean).join(' · ');
    return `<tr><td class="exercise">${esc(name)}</td><td>${esc(details)}</td></tr>`;
  }).join('');

  return `
    <section class="workout">
      <h2>${esc(workout.title || 'Treino sem nome')}</h2>
      <p class="meta">${esc(day)} · ${workout.items.length} exercícios · ~${estMinutes(workout.items)} min</p>
      ${workout.desc ? `<p class="desc">${esc(workout.desc)}</p>` : ''}
      ${rows ? `<table>${rows}</table>` : '<p class="desc">Nenhum exercício cadastrado.</p>'}
    </section>`;
}

export function buildProgramHtml(
  program: Program,
  workouts: Workout[],
  exerciseNames: Map<string, string>,
  studentName?: string,
): string {
  const list = sortWorkoutsByDay(workouts.filter((w) => w.programId === program.id));
  const status = programStatus(program);

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  body { font-family: Helvetica, Arial, sans-serif; color: #111; margin: 0; padding: 36px 40px; background: #fff; }
  .brand { color: #E8112D; font-size: 11px; letter-spacing: 2px; font-weight: bold; text-transform: uppercase; }
  h1 { font-size: 28px; margin: 8px 0 4px; color: #111; }
  .period { color: #555; font-size: 13px; margin: 0 0 18px; }
  .pill { display: inline-block; padding: 5px 10px; border-radius: 12px; font-size: 11px; font-weight: bold; background: #f1f1f1; color: #555; margin-right: 6px; }
  .pill.active { background: #fdeaed; color: #E8112D; }
  .summary { border-top: 1px solid #ddd; border-bottom: 1px solid #ddd; padding: 12px 0; margin: 16px 0 24px; font-size: 12px; color: #555; }
  .workout { margin-bottom: 26px; break-inside: avoid; }
  .workout h2 { font-size: 17px; margin: 0 0 3px; color: #111; border-left: 3px solid #E8112D; padding-left: 10px; }
  .meta { font-size: 11px; color: #777; margin: 0 0 8px 13px; }
  .desc { font-size: 11px; color: #555; margin: 0 0 8px 13px; }
  table { width: 100%; border-collapse: collapse; margin-left: 13px; }
  td { padding: 6px 8px; border-bottom: 1px solid #eee; font-size: 11px; vertical-align: top; }
  td.exercise { font-weight: bold; width: 42%; }
  .footer { margin-top: 32px; padding-top: 10px; border-top: 1px solid #ddd; font-size: 10px; color: #999; }
</style>
</head>
<body>
  <div class="brand">VSFIT Personal</div>
  <h1>${esc(program.name)}</h1>
  <p class="period">${esc(programPeriod(program))}</p>
  <span class="pill ${status === 'ativo' ? 'active' : ''}">${STATUS_LABEL[status]}</span>
  <span class="pill">${list.length} treinos</span>
  <span class="pill">${esc(studentName || 'Modelo')}</span>

  <div class="summary">
    Download em PDF: ${program.settings.allow_pdf_download ? 'permitido' : 'bloqueado'} ·
    Exclusão após vencimento: ${program.settings.auto_delete_expired ? 'automática' : 'desativada'}
  </div>

  ${list.length ? list.map((w) => workoutHtml(w, exerciseNames)).join('') : '<p>Nenhum treino vinculado a este programa.</p>'}

  <div class="footer">Plano de treino gerado pelo VSFIT Personal.</div>
</body>
</html>`;
}

async function printAndShare(html: string, title: string): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html });
  if (!(await Sharing.isAvailableAsync())) throw new Error('Compartilhamento de arquivos indisponível.');
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: title, UTI: 'com.adobe.pdf' });
}

/** Usado pelas telas do coach, que já tem programa e treinos carregados. */
export async function shareProgramPdf(program: Program, workouts: Workout[], studentName?: string): Promise<void> {
  const exercises = await loadExerciseCatalog();
  const names = new Map(exercises.map((exercise) => [exercise.id, exercise.name]));
  await printAndShare(buildProgramHtml(program, workouts, names, studentName), `Programa ${program.name}`);
}

/** Usado pelo aluno: monta o plano completo a partir do programId. */
export async function generateProgramPDF(programId: string): Promise<void> {
  const state = useApp.getState();
  const program = state.programs.find((item) => item.id === programId);
  if (!program) throw new Error('Programa não encontrado.');
  if (!program.settings.allow_pdf_download) throw new Error('O personal não permitiu o download deste plano.');

  const workouts = sortWorkoutsByDay(state.workouts.filter((w) => w.programId === programId));
  const exercises = await loadExerciseCatalog();
  const names = new Map(exercises.map((exercise) => [exercise.id, exercise.name]));
  const student = state.students.find((item) => studentProfileId(item) === program.studentId);

  await printAndShare(buildProgramHtml(program, workouts, names, student?.name ?? state.coach?.name), `Programa ${program.name}`);
}
