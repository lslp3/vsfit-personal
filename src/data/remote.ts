import { supabase } from './client';
import { AppData, BillingCycle, Message, Program, ProgramSettings, ProgressMeasurement, ProgressPhoto, Session, SetLog, Settings, Student, Workout, WorkoutItem } from '../domain/types';
import { DEFAULT_PROGRAM_SETTINGS } from '../domain/programs';
import { emptyData, newInviteCode } from './seed';
import { Repo } from './repo';
import { loadExerciseIds } from './exerciseCatalog';

const sb = () => {
  if (!supabase) throw new Error('Supabase não configurado');
  return supabase;
};

async function coachId(): Promise<string> {
  const { data } = await sb().auth.getUser();
  if (!data.user) throw new Error('Sessão expirada — entre novamente.');
  return data.user.id;
}

const rowToItem = (r: any): WorkoutItem => ({ ...(r.params as WorkoutItem), eid: r.id, exId: r.exercise_id, tech: r.technique });
const isEmailAddress = (value: string) => /^\S+@\S+\.\S+$/.test(value.trim());
const studentDisplayName = (name: unknown, profileName?: unknown) => {
  const studentName = typeof name === 'string' ? name.trim() : '';
  if (studentName && !isEmailAddress(studentName)) return studentName;
  const linkedProfileName = typeof profileName === 'string' ? profileName.trim() : '';
  return linkedProfileName && !isEmailAddress(linkedProfileName) ? linkedProfileName : 'Aluno';
};
const rowToStudent = (r: any, profileName?: string, avatarUrl?: string | null): Student => ({
  id: r.id, coachId: r.coach_id ?? undefined, profileId: r.profile_id ?? null,
  name: studentDisplayName(r.name, profileName), email: r.email ?? '', goal: r.goal ?? 'Hipertrofia',
  status: r.status, adherence: r.adherence, code: r.invite_code, notes: r.notes ?? '',
  since: (r.created_at ?? '').slice(0, 10), avatarUrl: avatarUrl ?? null,
  guardianConsentAt: r.guardian_consent_at ?? null, guardianConsentBy: r.guardian_consent_by ?? null,
});
const rowToWorkout = (r: any): Workout => ({
  id: r.id, title: r.title, focus: r.focus ?? '', studentId: r.student_id, programId: r.program_id ?? null,
  desc: r.description ?? '', dayOfWeek: r.day_of_week ?? null,
  updatedAt: new Date(r.updated_at ?? Date.now()).getTime(),
  items: (r.workout_items ?? []).sort((a: any, b: any) => a.position - b.position).map(rowToItem),
});
const rowToProgram = (r: any): Program => ({
  id: r.id, coachId: r.coach_id, studentId: r.student_id ?? null,
  name: r.name ?? 'Programa sem nome',
  startDate: (r.start_date ?? '').slice(0, 10), endDate: (r.end_date ?? '').slice(0, 10),
  settings: { ...DEFAULT_PROGRAM_SETTINGS, ...((r.settings as ProgramSettings | null) ?? {}) },
  createdAt: new Date(r.created_at ?? Date.now()).getTime(),
  publishedAt: r.published_at ? new Date(r.published_at).getTime() : null,
});
const rowToSession = (r: any): Session => {
  const logs: SetLog[] = (r.set_logs ?? []).map((l: any) => ({
    ei: l.ei ?? 0, exId: l.exercise_id, exName: l.ex_name ?? l.exercise_id, tech: l.technique,
    label: l.label ?? '', reps: l.reps ?? 0, load: Number(l.load_kg ?? 0), rpe: l.rpe, secs: l.hold_s ?? 0,
  }));
  const date = new Date(r.started_at);
  return {
    id: r.id, studentId: r.student_id, workoutId: r.workout_id ?? '', title: r.title ?? 'Treino',
    date: date.toISOString().slice(0, 10), ts: date.getTime(), duration: r.duration_s ?? 0,
    volume: Number(r.volume_kg ?? 0), sets: logs.length, rpeAvg: r.rpe_avg ? Number(r.rpe_avg) : null,
    partial: !!r.partial, logs,
  };
};
const rowToProgressMeasurement = (r: any): ProgressMeasurement => ({
  id: r.id,
  studentId: r.student_id,
  measuredOn: r.measured_on,
  weightKg: r.weight_kg == null ? null : Number(r.weight_kg),
  waistCm: r.waist_cm == null ? null : Number(r.waist_cm),
  hipCm: r.hip_cm == null ? null : Number(r.hip_cm),
  targetWeightKg: r.target_weight_kg == null ? null : Number(r.target_weight_kg),
});
const rowToProgressPhoto = (r: any, imageUrl: string): ProgressPhoto => ({
  id: r.id,
  studentId: r.student_id,
  measuredOn: r.measured_on,
  storagePath: r.storage_path,
  imageUrl,
});

async function signProgressPhotos(rows: any[]): Promise<ProgressPhoto[]> {
  if (!rows.length) return [];
  const { data, error } = await sb().storage.from('progress-photos')
    .createSignedUrls(rows.map((row) => row.storage_path), 60 * 60 * 24);
  if (error) throw error;
  return rows.map((row, index) => {
    const signed = data[index];
    if (signed.error || !signed.signedUrl) {
      throw new Error(signed.error ?? 'Não foi possível gerar um link seguro para uma foto de evolução.');
    }
    return rowToProgressPhoto(row, signed.signedUrl);
  });
}

function messageKind(mimeType: string): NonNullable<Message['attachment']>['kind'] {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType.startsWith('audio/')) return 'audio';
  return 'document';
}

async function loadMessages(rows: any[], knownMessages: Message[] = []): Promise<Message[]> {
  const knownById = new Map(knownMessages.map((message) => [message.id, message]));
  const attachedRows = rows.filter((row) => row.attachment_path && !knownById.get(row.id)?.attachment?.url);
  const signedUrls = attachedRows.length
    ? await sb().storage.from('chat-attachments')
      .createSignedUrls(attachedRows.map((row) => row.attachment_path), 60 * 60 * 24)
    : null;
  if (signedUrls?.error) throw signedUrls.error;
  let attachmentIndex = 0;
  return rows.map((row) => {
    let attachment: Message['attachment'];
    if (row.attachment_path) {
      const known = knownById.get(row.id)?.attachment;
      if (known?.url && known.storagePath === row.attachment_path) {
        attachment = known;
      } else {
        const signed = signedUrls?.data[attachmentIndex++];
        if (!signed || signed.error || !signed.signedUrl) {
          throw new Error(signed?.error ?? 'Não foi possível gerar um link seguro para um anexo do chat.');
        }
        const mimeType = row.attachment_mime_type ?? 'application/octet-stream';
        attachment = {
          kind: row.attachment_kind ?? messageKind(mimeType),
          name: row.attachment_name ?? 'Anexo',
          mimeType,
          size: Number(row.attachment_size ?? 0),
          storagePath: row.attachment_path,
          url: signed.signedUrl,
        };
      }
    }
    return {
      id: row.id,
      studentId: row.student_id,
      from: row.sender_role === 'coach' ? 'Personal' : 'Aluno',
      senderRole: row.sender_role ?? 'student',
      text: row.body ?? '',
      ts: new Date(row.created_at).getTime(),
      deliveredAt: row.delivered_at ? new Date(row.delivered_at).getTime() : null,
      readAt: row.read_at ? new Date(row.read_at).getTime() : null,
      attachment,
    };
  });
}

export const remoteRepo: Repo = {
  mode: 'supabase',

  async loadStudents() {
    const cid = await coachId();
    const { data, error } = await sb()
      .from('students')
      .select('*, student_profile:profiles!students_profile_id_fkey(name, avatar_url)')
      .eq('coach_id', cid)
      .order('created_at', { ascending: false });
    if (error) throw error;

    return (data ?? []).map((row: any) => rowToStudent(
      row,
      row.student_profile?.name,
      row.student_profile?.avatar_url ?? null,
    ));
  },

  async load(): Promise<AppData> {
    const cid = await coachId();
    const base = emptyData();
    const { data: prof, error: profileError } = await sb().from('profiles').select('*').eq('id', cid).maybeSingle();
    if (profileError) throw profileError;

    if (prof?.role === 'student') {
      const { data: studentRow, error: studentError } = await sb()
        .from('students').select('*').eq('profile_id', cid).maybeSingle();
      if (studentError) throw studentError;
      if (!studentRow) throw new Error('Esta conta de aluno ainda não foi vinculada a um personal. Aceite o convite enviado pelo personal.');

      // O aluno precisa do nome e da foto do personal para o cabecalho da conversa.
      // RPC security definer: funciona mesmo quando o RLS de profiles e restritivo.
      let coachProfile: any = null;
      const { data: coachRows, error: coachRpcError } = await sb().rpc('get_coach_profile_for_student');
      if (!coachRpcError && Array.isArray(coachRows) && coachRows.length) {
        coachProfile = coachRows[0];
      } else if (studentRow.coach_id) {
        const { data: fallback } = await sb()
          .from('profiles').select('id, name, email, cref, avatar_url, brand_name, brand_logo_url, brand_primary_color, brand_secondary_color, subscription_tier, subscription_expires_at')
          .eq('id', studentRow.coach_id).maybeSingle();
        coachProfile = fallback ?? null;
      }

      const [wks, programs, sess, msgs, measurements, photos] = await Promise.all([
        sb().from('workouts').select('*, workout_items(*)').eq('student_id', studentRow.id).order('updated_at', { ascending: false }),
        sb().from('programs').select('*').eq('student_id', cid).order('created_at', { ascending: false }),
        sb().from('sessions').select('*, set_logs(*)').eq('student_id', studentRow.id).order('started_at', { ascending: false }).limit(120),
        sb().from('messages').select('*').eq('student_id', studentRow.id).order('created_at', { ascending: false }).limit(200),
        sb().from('progress_measurements').select('*').eq('student_id', studentRow.id).order('measured_on', { ascending: false }).limit(120),
        sb().from('progress_photos').select('*').eq('student_id', studentRow.id).order('measured_on', { ascending: false }).limit(120),
      ]);
      if (wks.error) throw wks.error;
      if (programs.error) throw programs.error;
      if (sess.error) throw sess.error;
      if (msgs.error) throw msgs.error;
      if (measurements.error) throw measurements.error;
      if (photos.error) throw photos.error;

      // Treinos de um programa podem existir sem student_id preenchido; a
      // vinculacao tambem e feita por program_id (equivalente ao join workouts(*)).
      const programIds = (programs.data ?? []).map((row: any) => row.id).filter(Boolean);
      let programWorkouts: any[] = [];
      if (programIds.length) {
        const linked = await sb()
          .from('workouts').select('*, workout_items(*)').in('program_id', programIds);
        if (linked.error) throw linked.error;
        programWorkouts = linked.data ?? [];
      }
      const byId = new Map<string, any>();
      [...(wks.data ?? []), ...programWorkouts].forEach((row: any) => byId.set(row.id, row));

      return {
        role: 'student',
        coach: {
          name: coachProfile?.name ?? 'Personal',
          email: coachProfile?.email ?? '',
          cref: coachProfile?.cref ?? '',
          avatarUrl: coachProfile?.avatar_url ?? null,
          brandName: coachProfile?.brand_name ?? null,
          brandLogoUrl: coachProfile?.brand_logo_url ?? null,
          brandPrimaryColor: coachProfile?.brand_primary_color ?? null,
          brandSecondaryColor: coachProfile?.brand_secondary_color ?? null,
          subscriptionTier: coachProfile?.subscription_tier ?? null,
          subscriptionExpiresAt: coachProfile?.subscription_expires_at ?? null,
        },
        students: [rowToStudent(studentRow, prof?.name, prof?.avatar_url ?? null)],
        programs: (programs.data ?? []).map(rowToProgram),
        workouts: Array.from(byId.values()).map(rowToWorkout),
        sessions: (sess.data ?? []).map(rowToSession),
        progressMeasurements: (measurements.data ?? []).map(rowToProgressMeasurement),
        progressPhotos: await signProgressPhotos(photos.data ?? []),
        messages: await loadMessages(msgs.data ?? []),
        settings: { ...base.settings, ...(prof?.settings as Settings | null) },
      };
    }

    const [studs, programs, wks, sess, msgs, measurements, photos] = await Promise.all([
      sb().from('students').select('*, student_profile:profiles!students_profile_id_fkey(name, avatar_url)').eq('coach_id', cid).order('created_at', { ascending: false }),
      sb().from('programs').select('*').eq('coach_id', cid).order('created_at', { ascending: false }),
      sb().from('workouts').select('*, workout_items(*)').eq('coach_id', cid).order('updated_at', { ascending: false }),
      sb().from('sessions').select('*, set_logs(*), students!inner(coach_id)').eq('students.coach_id', cid).order('started_at', { ascending: false }).limit(120),
      sb().from('messages').select('*, students!inner(name, coach_id)').eq('students.coach_id', cid).order('created_at', { ascending: false }).limit(400),
      sb().from('progress_measurements').select('*, students!inner(coach_id)').eq('students.coach_id', cid).order('measured_on', { ascending: false }).limit(600),
      sb().from('progress_photos').select('*, students!inner(coach_id)').eq('students.coach_id', cid).order('measured_on', { ascending: false }).limit(600),
    ]);

    if (studs.error) throw studs.error;
    if (programs.error) throw programs.error;
    if (wks.error) throw wks.error;
    if (sess.error) throw sess.error;
    if (msgs.error) throw msgs.error;
    if (measurements.error) throw measurements.error;
    if (photos.error) throw photos.error;

    const students = (studs.data ?? []).map((row: any) => rowToStudent(
      row,
      row.student_profile?.name,
      row.student_profile?.avatar_url ?? null,
    ));
    const workouts = (wks.data ?? []).map(rowToWorkout);
    const sessions = (sess.data ?? []).map(rowToSession);

    let settings = base.settings;
    try {
      const meta = prof?.settings as Settings | null;
      if (meta) settings = { ...settings, ...meta };
    } catch {}

    return {
      role: 'coach',
      coach: {
        name: prof?.name ?? 'Personal',
        email: prof?.email ?? '',
        cref: prof?.cref ?? '',
        avatarUrl: prof?.avatar_url ?? null,
        brandName: prof?.brand_name ?? null,
        brandLogoUrl: prof?.brand_logo_url ?? null,
        brandPrimaryColor: prof?.brand_primary_color ?? null,
        brandSecondaryColor: prof?.brand_secondary_color ?? null,
        subscriptionTier: prof?.subscription_tier ?? null,
        subscriptionExpiresAt: prof?.subscription_expires_at ?? null,
      },
      students,
      programs: (programs.data ?? []).map(rowToProgram),
      workouts, sessions,
      progressMeasurements: (measurements.data ?? []).map(rowToProgressMeasurement),
      progressPhotos: await signProgressPhotos(photos.data ?? []),
      messages: await loadMessages(msgs.data ?? []),
      settings,
    };
  },

  async loadStudentUpdates() {
    const profileId = await coachId();
    const { data: studentRow, error: studentError } = await sb()
      .from('students').select('id').eq('profile_id', profileId).maybeSingle();
    if (studentError) throw studentError;
    if (!studentRow) throw new Error('Esta conta de aluno ainda não está vinculada a um personal.');

    const [workoutResult, programResult] = await Promise.all([
      sb().from('workouts').select('*, workout_items(*)')
        .eq('student_id', studentRow.id).order('updated_at', { ascending: false }),
      sb().from('programs').select('*')
        .eq('student_id', profileId).order('created_at', { ascending: false }),
    ]);
    if (workoutResult.error) throw workoutResult.error;
    if (programResult.error) throw programResult.error;

    const programRows = programResult.data ?? [];
    const programIds = programRows.map((program: any) => program.id).filter(Boolean);
    let linkedWorkoutRows: any[] = [];
    if (programIds.length) {
      const { data, error } = await sb().from('workouts').select('*, workout_items(*)').in('program_id', programIds);
      if (error) throw error;
      linkedWorkoutRows = data ?? [];
    }

    const byId = new Map<string, any>();
    [...(workoutResult.data ?? []), ...linkedWorkoutRows].forEach((row: any) => byId.set(row.id, row));
    return {
      programs: programRows.map(rowToProgram),
      workouts: Array.from(byId.values()).map(rowToWorkout),
    };
  },

  async saveStudent(s) {
    console.log('💾 [remoteRepo] Salvando aluno:', s.name, 'ID:', s.id);
    try {
      const cid = await coachId();
      console.log('👤 [remoteRepo] coach_id obtido:', cid);
      
      const payload = {
        id: s.id,
        coach_id: cid,
        name: s.name,
        email: s.email,
        goal: s.goal,
        status: s.status,
        invite_code: s.code,
        adherence: s.adherence,
        notes: s.notes,
        guardian_consent_at: s.guardianConsentAt ?? null,
        guardian_consent_by: s.guardianConsentBy ?? (s.guardianConsentAt ? cid : null),
      };
      console.log('📦 [remoteRepo] Payload:', JSON.stringify(payload));
      
      const { data, error } = await sb().from('students').upsert(payload, { onConflict: 'id' });
      
      if (error) {
        console.error('❌ [remoteRepo] ERRO ao salvar aluno:', error);
        throw error;
      }
      console.log('✅ [remoteRepo] Aluno salvo com sucesso:', data);
    } catch (err) {
      console.error('💥 [remoteRepo] Exceção em saveStudent:', err);
      throw err;
    }
  },

  async removeStudents(ids) {
    const { error } = await sb().from('students').delete().in('id', ids);
    if (error) throw error;
  },

  async saveProgram(p) {
    const cid = await coachId();
    const { error } = await sb().from('programs').upsert({
      id: p.id,
      coach_id: cid,
      student_id: p.studentId,
      name: p.name,
      start_date: p.startDate,
      end_date: p.endDate,
      settings: p.settings,
      created_at: new Date(p.createdAt).toISOString(),
      published_at: p.studentId
        ? new Date(p.publishedAt ?? p.createdAt).toISOString()
        : null,
    }, { onConflict: 'id' });
    if (error) throw error;
  },

  async removeProgram(id) {
    const { error } = await sb().from('programs').delete().eq('id', id);
    if (error) throw error;
  },

  async saveWorkout(w) {
    // Validacao antes de QUALQUER escrita: workout_items.exercise_id tem FK
    // para exercises, nao para exercise_media. Ids de midia sem registro em
    // exercises gerariam Postgres 23503.
    const validIds = await loadExerciseIds();
    const invalid = w.items.filter((it) => (
      typeof it.exId !== 'string' || !it.exId.trim() || !validIds.has(it.exId)
    ));
    if (invalid.length) {
      const err: any = new Error('Exercício inválido detectado');
      err.code = 'INVALID_EXERCISE';
      throw err;
    }

    const cid = await coachId();
    const { error } = await sb().from('workouts').upsert({
      id: w.id, coach_id: cid, student_id: w.studentId, program_id: w.programId ?? null,
      title: w.title, focus: w.focus, day_of_week: w.dayOfWeek, description: w.desc,
      updated_at: new Date(w.updatedAt).toISOString(),
    });
    if (error) throw error;
    const { error: deleteError } = await sb().from('workout_items').delete().eq('workout_id', w.id);
    if (deleteError) throw deleteError;
    if (w.items.length) {
      const rows = w.items.map((it, i) => ({
        workout_id: w.id, position: i, exercise_id: it.exId, technique: it.tech, params: it,
      }));
      console.log('[SAVE DEBUG] IDs being sent:', rows.map((r) => r.exercise_id));
      const { error: e2 } = await sb().from('workout_items').insert(rows);
      if (e2) throw e2;
    }
  },

  async removeWorkout(id) {
    const { error } = await sb().from('workouts').delete().eq('id', id);
    if (error) throw error;
  },

  async addSession(s) {
    const { error } = await sb().from('sessions').insert({
      id: s.id, student_id: s.studentId, workout_id: s.workoutId || null, title: s.title,
      started_at: new Date(s.ts).toISOString(), duration_s: s.duration,
      volume_kg: s.volume, rpe_avg: s.rpeAvg, partial: s.partial,
    });
    if (error) throw error;
    if (s.logs.length) {
      const { error: e2 } = await sb().from('set_logs').insert(
        s.logs.map((l) => ({
          session_id: s.id, exercise_id: l.exId, ex_name: l.exName, ei: l.ei, label: l.label,
          reps: l.reps, load_kg: l.load, rpe: l.rpe, hold_s: l.secs ?? 0, technique: l.tech,
        })),
      );
      if (e2) throw e2;
    }
  },

  async addProgressMeasurement(m: ProgressMeasurement) {
    const { error } = await sb().from('progress_measurements').insert({
      id: m.id,
      student_id: m.studentId,
      measured_on: m.measuredOn,
      weight_kg: m.weightKg,
      waist_cm: m.waistCm,
      hip_cm: m.hipCm,
      target_weight_kg: m.targetWeightKg,
    });
    if (error) throw error;
  },

  async addProgressPhoto(photo: ProgressPhoto, localUri: string, mimeType: string) {
    const cid = await coachId();
    const extension = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    const storagePath = `${photo.studentId}/${photo.id}.${extension}`;
    const response = await fetch(localUri);
    if (!response.ok) throw new Error('Não foi possível ler a foto selecionada.');
    const file = await response.arrayBuffer();
    if (file.byteLength > 10 * 1024 * 1024) throw new Error('A foto otimizada excede o limite de 10 MB.');
    const { error: uploadError } = await sb().storage.from('progress-photos').upload(storagePath, file, {
      contentType: mimeType,
      upsert: false,
    });
    if (uploadError) {
      if (uploadError.message.toLowerCase().includes('bucket not found')) {
        throw new Error('O armazenamento de fotos não foi criado no Supabase. Execute novamente o arquivo supabase/schema.sql.');
      }
      if (uploadError.message.toLowerCase().includes('row-level security')) {
        throw new Error(`O Supabase bloqueou o envio do arquivo pela policy do Storage: ${uploadError.message}. Execute novamente o schema.sql atualizado.`);
      }
      throw uploadError;
    }

    const { error: insertError } = await sb().from('progress_photos').insert({
      id: photo.id,
      student_id: photo.studentId,
      measured_on: photo.measuredOn,
      storage_path: storagePath,
      recorded_by: cid,
    });
    if (insertError) {
      const { error: cleanupError } = await sb().storage.from('progress-photos').remove([storagePath]);
      if (cleanupError) {
        throw new Error(`Não foi possível registrar a foto (${insertError.message}) nem remover o arquivo enviado (${cleanupError.message}).`);
      }
      if (insertError.message.toLowerCase().includes('row-level security')) {
        throw new Error(`O arquivo foi enviado, mas a tabela progress_photos bloqueou o registro pela policy do banco: ${insertError.message}. Execute novamente o schema.sql atualizado.`);
      }
      throw insertError;
    }

    const { data: signed, error: signedError } = await sb().storage
      .from('progress-photos')
      .createSignedUrl(storagePath, 60 * 60 * 24);
    if (signedError) {
      const { error: rowCleanupError } = await sb().from('progress_photos').delete().eq('id', photo.id);
      const { error: fileCleanupError } = await sb().storage.from('progress-photos').remove([storagePath]);
      if (rowCleanupError || fileCleanupError) {
        throw new Error(`Não foi possível gerar link seguro para a foto (${signedError.message}); a limpeza também falhou${rowCleanupError ? ` no registro (${rowCleanupError.message})` : ''}${fileCleanupError ? ` no arquivo (${fileCleanupError.message})` : ''}.`);
      }
      throw signedError;
    }
    return { ...photo, storagePath, imageUrl: signed.signedUrl };
  },

  async removeProgressPhoto(photo: ProgressPhoto) {
    const { error: rowError } = await sb().from('progress_photos').delete().eq('id', photo.id);
    if (rowError) throw rowError;
    const { error: storageError } = await sb().storage.from('progress-photos').remove([photo.storagePath]);
    if (storageError) throw storageError;
  },

  async saveAvatar(profileId, localUri, _mimeType) {
    const ownerId = profileId ?? await coachId();
    // As telas otimizam a foto para JPEG antes de chamar este metodo.
    const storagePath = `${ownerId}/avatar.jpg`;
    const response = await fetch(localUri);
    if (!response.ok) throw new Error('Não foi possível ler a foto selecionada.');
    const file = await response.arrayBuffer();
    if (file.byteLength > 10 * 1024 * 1024) throw new Error('A foto otimizada excede o limite de 10 MB.');

    const { error: uploadError } = await sb().storage.from('avatars').upload(storagePath, file, {
      contentType: 'image/jpeg',
      upsert: true,
    });
    if (uploadError) {
      if (uploadError.message.toLowerCase().includes('bucket not found')) {
        throw new Error('O bucket avatars não existe. Crie-o no dashboard do Supabase.');
      }
      if (uploadError.message.toLowerCase().includes('row-level security')) {
        throw new Error('O Supabase bloqueou o upload da foto pela policy do Storage.');
      }
      throw uploadError;
    }

    const { data: publicUrl } = sb().storage.from('avatars').getPublicUrl(storagePath);
    const { error: profileError } = await sb().from('profiles').update({ avatar_url: publicUrl.publicUrl }).eq('id', ownerId);
    if (profileError) throw profileError;
    return publicUrl.publicUrl;
  },

  async saveBrandLogo(localUri, mimeType) {
    const cid = await coachId();
    const extension = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    const storagePath = `${cid}/brand-logo.${extension}`;
    const response = await fetch(localUri);
    if (!response.ok) throw new Error('Não foi possível ler o logo selecionado.');
    const file = await response.arrayBuffer();
    if (file.byteLength > 5 * 1024 * 1024) throw new Error('O logo otimizado excede o limite de 5 MB.');

    const { error: uploadError } = await sb().storage.from('brand-logos').upload(storagePath, file, {
      contentType: mimeType,
      upsert: true,
    });
    if (uploadError) {
      if (uploadError.message.toLowerCase().includes('bucket not found')) {
        throw new Error('O bucket brand-logos não existe. Execute a migration de branding do Supabase.');
      }
      if (uploadError.message.toLowerCase().includes('row-level security')) {
        throw new Error('O Supabase bloqueou o upload do logo pela policy do Storage.');
      }
      throw uploadError;
    }

    return sb().storage.from('brand-logos').getPublicUrl(storagePath).data.publicUrl;
  },

  async clearAvatar(profileId) {
    const ownerId = profileId ?? await coachId();
    const { error } = await sb().from('profiles').update({ avatar_url: null }).eq('id', ownerId);
    if (error) throw error;
    // Limpeza do arquivo e best-effort: o dado relevante e o avatar_url do perfil.
    await sb().storage.from('avatars').remove([`${ownerId}/avatar.jpg`]).then(() => undefined).catch(() => undefined);
  },

  async saveSettings(s) {
    const cid = await coachId();
    const { error } = await sb().from('profiles').update({ settings: s }).eq('id', cid);
    if (error) throw error;
  },

  async saveSubscription(cycle: BillingCycle) {
    // Somente o plano gratuito pode ser ativado pelo cliente. Planos pagos
    // continuam sendo liberados exclusivamente pelo webhook de pagamento.
    const { data, error } = await sb().rpc('select_subscription_plan', { p_tier: 'free', p_cycle: cycle });
    if (error) throw new Error(error.message || 'Não foi possível ativar o plano gratuito.');
    const row = Array.isArray(data) ? data[0] : data as any;
    if (!row || row.subscription_tier !== 'free') {
      throw new Error('Não foi possível confirmar o plano gratuito.');
    }
    return { tier: 'free' as const, expiresAt: (row.subscription_expires_at as string | null) ?? null };
  },

  async saveCoach(c) {
    const cid = await coachId();
    const { error } = await sb().from('profiles').update({
      name: c.name,
      email: c.email,
      cref: c.cref,
      brand_name: c.brandName ?? null,
      brand_logo_url: c.brandLogoUrl ?? null,
      brand_primary_color: c.brandPrimaryColor ?? null,
      brand_secondary_color: c.brandSecondaryColor ?? null,
    }).eq('id', cid);
    if (error) throw error;
  },

  async addMessage(message, localUri) {
    let storagePath: string | null = null;
    if (message.attachment) {
      if (!localUri) throw new Error('Arquivo do anexo não encontrado.');
      if (message.attachment.size > 25 * 1024 * 1024) throw new Error('Cada anexo pode ter no máximo 25 MB.');
      const response = await fetch(localUri);
      if (!response.ok) throw new Error('Não foi possível ler o arquivo selecionado.');
      const file = await response.arrayBuffer();
      if (file.byteLength > 25 * 1024 * 1024) throw new Error('Cada anexo pode ter no máximo 25 MB.');
      const extension = message.attachment.name.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'file';
      storagePath = `${message.studentId}/${message.id}.${extension}`;
      const { error: uploadError } = await sb().storage.from('chat-attachments').upload(storagePath, file, {
        contentType: message.attachment.mimeType,
        upsert: false,
      });
      if (uploadError) {
        if (uploadError.message.toLowerCase().includes('bucket not found')) {
          throw new Error('O armazenamento de anexos não foi criado no Supabase. Execute novamente o arquivo supabase/schema.sql.');
        }
        if (uploadError.message.toLowerCase().includes('row-level security')) {
          throw new Error(`O Supabase bloqueou o envio do anexo pela policy do Storage: ${uploadError.message}. Execute novamente o schema.sql atualizado.`);
        }
        throw uploadError;
      }
    }

    const { error } = await sb().from('messages').insert({
      id: message.id,
      student_id: message.studentId,
      body: message.text,
      sender_role: message.senderRole,
      attachment_path: storagePath,
      attachment_name: message.attachment?.name ?? null,
      attachment_mime_type: message.attachment?.mimeType ?? null,
      attachment_size: message.attachment?.size ?? null,
      attachment_kind: message.attachment?.kind ?? null,
    });
    if (error) {
      if (storagePath) {
        const { error: cleanupError } = await sb().storage.from('chat-attachments').remove([storagePath]);
        if (cleanupError) {
          throw new Error(`Não foi possível salvar a mensagem (${error.message}) nem remover o anexo enviado (${cleanupError.message}).`);
        }
      }
      if (error.message.toLowerCase().includes('row-level security')) {
        throw new Error(`O Supabase bloqueou a mensagem pela policy do banco: ${error.message}. Execute novamente o schema.sql atualizado.`);
      }
      throw error;
    }

    let attachment = message.attachment;
    if (attachment && storagePath) {
      const { data, error: signedError } = await sb().storage.from('chat-attachments')
        .createSignedUrl(storagePath, 60 * 60 * 24);
      if (signedError) {
        throw new Error(`A mensagem foi salva, mas não foi possível gerar um link seguro para o anexo: ${signedError.message}. Recarregue o chat.`);
      }
      attachment = { ...attachment, storagePath, url: data.signedUrl };
    }
    return { ...message, deliveredAt: null, readAt: null, attachment };
  },

  async loadThread(studentId, knownMessages) {
    const { data, error } = await sb().from('messages')
      .select('*')
      .eq('student_id', studentId)
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) throw error;
    return loadMessages(data ?? [], knownMessages);
  },

  async loadInbox(knownMessages) {
    const cid = await coachId();
    const [sess, msgs] = await Promise.all([
      sb().from('sessions').select('*, set_logs(*), students!inner(coach_id)')
        .eq('students.coach_id', cid).order('started_at', { ascending: false }).limit(120),
      sb().from('messages').select('*, students!inner(name, coach_id)')
        .eq('students.coach_id', cid).order('created_at', { ascending: false }).limit(400),
    ]);
    if (sess.error) throw sess.error;
    if (msgs.error) throw msgs.error;
    return {
      sessions: (sess.data ?? []).map(rowToSession),
      messages: await loadMessages(msgs.data ?? [], knownMessages),
    };
  },

  async markMessagesDelivered(studentId) {
    const { error } = await sb().rpc('mark_student_messages_delivered', { p_student_id: studentId });
    if (error) throw error;
  },

  async markMessagesRead(studentId) {
    const { error } = await sb().rpc('mark_student_messages_read', { p_student_id: studentId });
    if (error) throw error;
  },

  async markMyMessagesDelivered() {
    const { error } = await sb().rpc('mark_my_messages_delivered');
    if (error) throw error;
  },
};
