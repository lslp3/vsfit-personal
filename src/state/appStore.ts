import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { AppData, BillingCycle, Coach, PendingMessageAttachment, Program, ProgressMeasurement, ProgressPhoto, Session, Settings, Student, SubscriptionCheckout, Workout, WORKOUT_DAYS } from '../domain/types';
import { hasSupabase } from '../data/client';
import { localRepo } from '../data/local';
import { remoteRepo } from '../data/remote';
import { Repo } from '../data/repo';
import { emptyData, newInviteCode } from '../data/seed';
import { daysAgo, todayKey, uid } from '../domain/library';
import { checkProgramExpiration } from '../domain/programs';
import { SUBSCRIPTION_LIMITS, studentLimitLabel } from '../domain/subscriptions';
import { setSoundEnabled } from '../engine/audio';
import { setHapticsEnabled } from '../services/native';
import { toast } from './uiStore';

// Gerador de UUID v4 real para IDs de banco de dados (Supabase exige isso)
export function generateUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export const repo: Repo = hasSupabase ? remoteRepo : localRepo;

// Fallback da foto do coach no modo demo. No modo Supabase a fonte e profiles.avatar_url.
const COACH_AVATAR_KEY = 'vsfit.coach.avatar';
/** Marca ate quando os avisos de sessao finalizada ja foram vistos pelo personal. */
const NOTIFICATIONS_SEEN_KEY = 'vsfit.notifications.seenAt';
const DISMISSED_NOTIFICATIONS_KEY = 'vsfit.notifications.dismissed';
const READ_SESSION_ALERTS_KEY = 'vsfit.notifications.readSessions';

interface AppState extends AppData {
  ready: boolean;
  error: string | null;
  role: 'coach' | 'student';
  activeStudentId: string | null;
  /** Programa atual no contexto do Builder. */
  activeProgramId: string | null;
  mode: 'supabase' | 'demo';
  coachAvatarUri: string | null;
  /** Sessoes com ts maior que isso sao consideradas avisos novos para o personal. */
  notificationSeenAt: number;
  dismissedNotificationIds: string[];
  readSessionAlertIds: string[];
  /** Ultima resposta do gateway (hoje simulada) para futura integração de pagamento. */
  subscriptionCheckout: SubscriptionCheckout | null;
  bootstrap: () => Promise<void>;
  setRole: (r: 'coach' | 'student') => void;
  setActiveStudent: (id: string) => void;
  setActiveProgram: (id: string | null) => void;
  upsertStudent: (s: Partial<Student> & { name: string }) => Promise<Student>;
  deleteStudents: (ids: string[]) => Promise<void>;
  upsertProgram: (p: Program) => Promise<void>;
  deleteProgram: (id: string) => Promise<void>;
  duplicateProgram: (id: string) => Promise<void>;
  toggleStudentStatus: (id: string) => Promise<void>;
  saveNotes: (id: string, notes: string) => Promise<void>;
  upsertWorkout: (w: Workout) => Promise<void>;
  deleteWorkout: (id: string) => Promise<void>;
  duplicateWorkout: (id: string) => Promise<void>;
  recordSession: (s: Session) => Promise<void>;
  updateSettings: (p: Partial<Settings>) => Promise<void>;
  /** Ativa somente o plano gratuito; planos pagos dependem do webhook. */
  chooseSubscriptionPlan: (cycle: BillingCycle, checkout?: SubscriptionCheckout) => Promise<void>;
  /** Registra o checkout iniciado sem liberar o plano antes do webhook. */
  beginSubscriptionCheckout: (checkout: SubscriptionCheckout) => void;
  updateCoach: (c: Partial<Coach>) => Promise<void>;
  setCoachAvatar: (uri: string | null) => Promise<void>;
  uploadBrandLogo: (uri: string, mimeType: string) => Promise<void>;
  getBrandColors: () => { primary: string; secondary: string };
  sendMessage: (text: string, studentId?: string, attachment?: PendingMessageAttachment) => Promise<void>;
  syncThread: (studentId: string) => Promise<void>;
  syncStudents: () => Promise<void>;
  /** Atualiza mensagens/sessoes do painel e marca os avisos de sessao como vistos. */
  syncInbox: () => Promise<void>;
  syncStudentUpdates: () => Promise<void>;
  markSessionAlertsSeen: () => Promise<void>;
  markSessionAlertRead: (id: string) => Promise<void>;
  dismissNotifications: (ids: string[]) => Promise<void>;
  markMessagesDelivered: (studentId: string) => Promise<void>;
  markMessagesRead: (studentId: string) => Promise<void>;
  markMyMessagesDelivered: () => Promise<void>;
  addProgressMeasurement: (measurement: Omit<ProgressMeasurement, 'id'>) => Promise<void>;
  addProgressPhoto: (studentId: string, localUri: string, mimeType: string) => Promise<void>;
  removeProgressPhoto: (photo: ProgressPhoto) => Promise<void>;
  setStudentAvatar: (studentId: string, localUri: string) => Promise<void>;
}

const blank = emptyData();
let bootstrapAttempt = 0;

/** Evita keys duplicadas no React quando o mesmo id entra duas vezes no store. */
function uniqueById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

function parseStoredIds(value: string | null, label: string): string[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.filter((id): id is string => typeof id === 'string');
    console.warn(`O estado salvo de ${label} é inválido.`);
  } catch (error) {
    console.warn(`Não foi possível ler ${label}:`, error);
  }
  return [];
}

export const useApp = create<AppState>((set, get) => ({
  ...blank,
  ready: false,
  error: null,
  role: 'coach',
  activeStudentId: null,
  activeProgramId: null,
  mode: hasSupabase ? 'supabase' : 'demo',
  coachAvatarUri: null,
  notificationSeenAt: Date.now(),
  dismissedNotificationIds: [],
  readSessionAlertIds: [],
  subscriptionCheckout: null,
  getBrandColors: () => ({
    primary: get().coach.brandPrimaryColor || '#E11D48',
    secondary: get().coach.brandSecondaryColor || '#0A0B0E',
  }),

  async bootstrap() {
    const attempt = ++bootstrapAttempt;
    try {
      const d = await repo.load();
      if (attempt !== bootstrapAttempt) return;
      d.workouts = uniqueById(d.workouts ?? []);
      d.students = uniqueById(d.students ?? []);
      d.programs = uniqueById(d.programs ?? []);
      d.sessions = uniqueById(d.sessions ?? []);

      // Programas vencidos com exclusao automatica: remove os treinos do programa.
      const expiredIds = new Set(
        checkProgramExpiration(d.programs ?? [])
          .filter((view) => view.status === 'expirado' && view.program.settings.auto_delete_expired)
          .map((view) => view.program.id),
      );
      const expiredWorkouts = (d.workouts ?? []).filter((w) => !!w.programId && expiredIds.has(w.programId));
      if (expiredWorkouts.length) {
        d.workouts = d.workouts.filter((w) => !expiredIds.has(w.programId ?? ''));
        await Promise.all(expiredWorkouts.map((w) => repo.removeWorkout(w.id).catch(() => {})));
      }

      setSoundEnabled(d.settings.sound);
      setHapticsEnabled(d.settings.haptics);
      const first = d.students.find((s) => d.workouts.some((w) => w.studentId === s.id)) ?? d.students[0];
      const storedAvatar = await AsyncStorage.getItem(COACH_AVATAR_KEY).catch(() => null);
      // No modo Supabase o perfil ja traz avatar_url; o storage local so e fallback demo.
      const coachAvatarUri = d.coach?.avatarUrl ?? (repo.mode === 'demo' ? storedAvatar : null);
      const storedSeenAt = await AsyncStorage.getItem(NOTIFICATIONS_SEEN_KEY).catch(() => null);
      const notificationSeenAt = storedSeenAt ? Number(storedSeenAt) || Date.now() : Date.now();
      if (!storedSeenAt) {
        await AsyncStorage.setItem(NOTIFICATIONS_SEEN_KEY, String(notificationSeenAt)).catch(() => {});
      }
      const [storedDismissedNotifications, storedReadSessions] = await Promise.all([
        AsyncStorage.getItem(DISMISSED_NOTIFICATIONS_KEY).catch(() => null),
        AsyncStorage.getItem(READ_SESSION_ALERTS_KEY).catch(() => null),
      ]);
      const dismissedNotificationIds = parseStoredIds(storedDismissedNotifications, 'notificações dispensadas');
      const readSessionAlertIds = parseStoredIds(storedReadSessions, 'sessões lidas');
      set({
        ...d, role: d.role ?? 'coach', ready: true, error: null,
        activeStudentId: first?.id ?? null, coachAvatarUri, notificationSeenAt,
        dismissedNotificationIds, readSessionAlertIds,
      });
    } catch (e: any) {
      if (attempt !== bootstrapAttempt) return;
      set({ ready: true, error: e?.message ?? 'Falha ao carregar dados' });
    }
  },

  setRole(r) { set({ role: r }); },
  setActiveStudent(id) { set({ activeStudentId: id }); },
  setActiveProgram(id) { set({ activeProgramId: id }); },

  async upsertStudent(input) {
    const existing = input.id ? get().students.find((s) => s.id === input.id) : undefined;
    const notesLocked = get().coach.subscriptionTier === 'free' && get().mode === 'supabase' && get().role === 'coach';
    if (notesLocked) input = { ...input, notes: existing?.notes ?? '' };
    if (!existing && get().mode === 'supabase' && get().role === 'coach') {
      const tier = get().coach.subscriptionTier ?? 'free';
      const limit = SUBSCRIPTION_LIMITS[tier];
      const studentCount = get().students.length;
      if (studentCount >= limit) {
        throw new Error(`Seu plano ${tier.toUpperCase()} permite ${studentLimitLabel(limit).toLocaleLowerCase('pt-BR')}. Faça upgrade para adicionar mais.`);
      }
    }
    const s: Student = existing
      ? { ...existing, ...input } as Student
      : {
          // AQUI ESTAVA O BUG: Agora usa generateUUID() em vez de uid()
          id: generateUUID(), 
          name: input.name, 
          email: input.email ?? '', 
          goal: input.goal ?? 'Hipertrofia',
          status: 'pendente',
          adherence: null,
          code: newInviteCode(input.name), 
          notes: input.notes ?? '', 
          since: todayKey(),
          guardianConsentAt: input.guardianConsentAt ?? null,
          guardianConsentBy: input.guardianConsentBy ?? null,
        };
    const list = existing ? get().students.map((x) => (x.id === s.id ? s : x)) : [s, ...get().students];
    set({ students: list });
    try { await repo.saveStudent(s); } catch (e: any) { toast(e.message ?? 'Erro ao salvar', 'err'); }
    return s;
  },

  async deleteStudents(ids) {
    const removed = get().students.filter((s) => ids.includes(s.id));
    const orphan = get().workouts.filter((w) => w.studentId && ids.includes(w.studentId));
    set({
      students: get().students.filter((s) => !ids.includes(s.id)),
      workouts: get().workouts.map((w) => (w.studentId && ids.includes(w.studentId) ? { ...w, studentId: null } : w)),
    });
    try { await repo.removeStudents(ids); } catch (e: any) { toast(e.message ?? 'Erro', 'err'); }
    toast(`${removed.length} aluno(s) excluído(s).`, 'warn', {
      label: 'Desfazer',
      fn: async () => {
        set({
          students: [...removed, ...get().students],
          workouts: get().workouts.map((w) => {
            const o = orphan.find((x) => x.id === w.id);
            return o ? { ...w, studentId: o.studentId } : w;
          }),
        });
        for (const s of removed) await repo.saveStudent(s);
        for (const w of orphan) await repo.saveWorkout(w);
        toast('Exclusão desfeita.', 'ok');
      },
    });
  },

  async upsertProgram(p) {
    const exists = get().programs.some((x) => x.id === p.id);
    await repo.saveProgram(p);
    set({ programs: exists ? get().programs.map((x) => (x.id === p.id ? p : x)) : [p, ...get().programs] });
  },

  async deleteProgram(id) {
    const p = get().programs.find((x) => x.id === id);
    if (!p) return;
    const removed = get().workouts.filter((w) => w.programId === id);
    set({
      programs: get().programs.filter((x) => x.id !== id),
      workouts: get().workouts.map((w) => (w.programId === id ? { ...w, programId: null } : w)),
    });
    await repo.removeProgram(id);
    toast('Programa excluído.', 'warn', {
      label: 'Desfazer',
      fn: async () => {
        set({
          programs: [p, ...get().programs],
          workouts: get().workouts.map((w) => {
            const original = removed.find((x) => x.id === w.id);
            return original ? { ...w, programId: id } : w;
          }),
        });
        await repo.saveProgram(p);
        for (const w of removed) await repo.saveWorkout(w);
        toast('Programa restaurado.', 'ok');
      },
    });
  },

  async duplicateProgram(id) {
    const p = get().programs.find((x) => x.id === id);
    if (!p) return;
    const copy: Program = {
      ...p,
      id: generateUUID(),
      name: `${p.name} (cópia)`,
      studentId: null,
      createdAt: Date.now(),
    };
    const copies = get().workouts
      .filter((w) => w.programId === id)
      .map((w): Workout => ({
        ...w,
        id: generateUUID(),
        programId: copy.id,
        updatedAt: Date.now(),
        items: w.items.map((item) => ({ ...item, eid: uid() })),
      }));
    set({ programs: uniqueById([copy, ...get().programs]), workouts: uniqueById([...copies, ...get().workouts]) });
    await repo.saveProgram(copy);
    for (const w of copies) await repo.saveWorkout(w);
    toast(`Programa duplicado como modelo com ${copies.length} treino(s).`, 'ok');
  },

  async toggleStudentStatus(id) {
    const s = get().students.find((x) => x.id === id);
    if (!s || s.status === 'pendente') return;
    const next = { ...s, status: (s.status === 'pausado' ? 'ativo' : 'pausado') as Student['status'] };
    set({ students: get().students.map((x) => (x.id === id ? next : x)) });
    await repo.saveStudent(next);
    toast(`${next.name.split(' ')[0]} ${next.status === 'pausado' ? 'pausado(a)' : 'reativado(a)'}.`, 'info');
  },

  async saveNotes(id, notes) {
    const s = get().students.find((x) => x.id === id);
    if (!s) return;
    const tier = get().coach.subscriptionTier ?? 'free';
    if (tier === 'free' && get().mode === 'supabase' && get().role === 'coach') {
      throw new Error('Notas técnicas exclusivas do Pro. Faça upgrade para desbloquear.');
    }
    const next = { ...s, notes };
    set({ students: get().students.map((x) => (x.id === id ? next : x)) });
    await repo.saveStudent(next);
    toast('Notas salvas.', 'ok');
  },

  async upsertWorkout(w) {
    const exists = get().workouts.some((x) => x.id === w.id);
    const tier = get().coach.subscriptionTier;
    const notesLocked = tier !== 'pro' && tier !== 'premium' && get().mode === 'supabase' && get().role === 'coach';
    const safe = notesLocked
      ? { ...w, desc: get().workouts.find((x) => x.id === w.id)?.desc ?? '' }
      : w;
    await repo.saveWorkout(safe);
    set({ workouts: uniqueById(exists ? get().workouts.map((x) => (x.id === w.id ? safe : x)) : [safe, ...get().workouts]) });
  },

  async deleteWorkout(id) {
    const w = get().workouts.find((x) => x.id === id);
    if (!w) return;
    set({ workouts: get().workouts.filter((x) => x.id !== id) });
    await repo.removeWorkout(id);
    toast('Treino excluído.', 'warn', {
      label: 'Desfazer',
      fn: async () => { set({ workouts: uniqueById([w, ...get().workouts]) }); await repo.saveWorkout(w); toast('Treino restaurado.', 'ok'); },
    });
  },

  async duplicateWorkout(id) {
    const w = get().workouts.find((x) => x.id === id);
    if (!w) return;
    const copy: Workout = { ...w, id: generateUUID(), title: `${w.title} (cópia)`, updatedAt: Date.now(), items: w.items.map((i) => ({ ...i, eid: uid() })) };
    set({ workouts: uniqueById([copy, ...get().workouts]) });
    await repo.saveWorkout(copy);
    toast('Treino duplicado.', 'ok');
  },

  async recordSession(s) {
    await repo.addSession(s);
    set({ sessions: [s, ...get().sessions] });
    const st = get().students.find((x) => x.id === s.studentId);
    if (st && st.adherence != null) {
      const next = { ...st, adherence: Math.min(100, st.adherence + 1) };
      set({ students: get().students.map((x) => (x.id === st.id ? next : x)) });
      await repo.saveStudent(next).catch(() => {});
    }
  },

  async addProgressMeasurement(measurement) {
    const record = { ...measurement, id: generateUUID() };
    await repo.addProgressMeasurement(record);
    set({ progressMeasurements: [record, ...get().progressMeasurements] });
  },

  async addProgressPhoto(studentId, localUri, mimeType) {
    const photo: ProgressPhoto = {
      id: generateUUID(),
      studentId,
      measuredOn: todayKey(),
      storagePath: '',
      imageUrl: '',
    };
    const saved = await repo.addProgressPhoto(photo, localUri, mimeType);
    set({ progressPhotos: [saved, ...get().progressPhotos] });
  },

  async removeProgressPhoto(photo) {
    await repo.removeProgressPhoto(photo);
    set({ progressPhotos: get().progressPhotos.filter((item) => item.id !== photo.id) });
  },

  async setStudentAvatar(studentId, localUri) {
    const student = get().students.find((s) => s.id === studentId);
    if (!student) return;
    // No Supabase o path do Storage usa o uid do perfil do aluno (RLS do bucket avatars).
    if (repo.mode === 'supabase' && !student.profileId) {
      throw new Error('Este aluno ainda não tem perfil vinculado ao app. Convide-o antes de adicionar a foto.');
    }

    const avatarUrl = await repo.saveAvatar(student.profileId ?? null, localUri, 'image/jpeg');
    // Somente apos o upload e o UPDATE em profiles atualizamos o estado local.
    const next = { ...student, avatarUrl };
    set({ students: get().students.map((s) => (s.id === studentId ? next : s)) });
  },

  async updateSettings(p) {
    const next = { ...get().settings, ...p };
    set({ settings: next });
    setSoundEnabled(next.sound);
    setHapticsEnabled(next.haptics);
    await repo.saveSettings(next).catch(() => {});
  },

  async chooseSubscriptionPlan(cycle, checkout) {
    const saved = await repo.saveSubscription(cycle);
    set({
      coach: {
        ...get().coach,
        subscriptionTier: saved.tier,
        subscriptionExpiresAt: saved.expiresAt,
      },
      subscriptionCheckout: checkout ?? { provider: 'simulated', status: 'simulated' },
    });
  },

  beginSubscriptionCheckout(checkout) {
    set({ subscriptionCheckout: checkout });
  },

  async updateCoach(c) {
    const hasBrandingChange = ['brandName', 'brandLogoUrl', 'brandPrimaryColor', 'brandSecondaryColor']
      .some((key) => Object.prototype.hasOwnProperty.call(c, key));
    if (hasBrandingChange && get().coach.subscriptionTier !== 'premium') {
      throw new Error('A identidade visual é exclusiva do plano Premium.');
    }
    const next = { ...get().coach, ...c };
    await repo.saveCoach(next);
    set({ coach: next });
  },

  async uploadBrandLogo(uri, mimeType) {
    if (get().coach.subscriptionTier !== 'premium') {
      throw new Error('O upload de logo é exclusivo do plano Premium.');
    }
    const brandLogoUrl = await repo.saveBrandLogo(uri, mimeType);
    const next = { ...get().coach, brandLogoUrl };
    await repo.saveCoach(next);
    set({ coach: next });
  },

  async setCoachAvatar(uri) {
    // Persiste primeiro (Storage + profiles.avatar_url) e só depois atualiza o estado.
    if (uri) {
      const avatarUrl = await repo.saveAvatar(null, uri, 'image/jpeg');
      await AsyncStorage.setItem(COACH_AVATAR_KEY, avatarUrl).catch(() => {});
      set({ coach: { ...get().coach, avatarUrl }, coachAvatarUri: avatarUrl });
    } else {
      await repo.clearAvatar(null);
      await AsyncStorage.removeItem(COACH_AVATAR_KEY).catch(() => {});
      set({ coach: { ...get().coach, avatarUrl: null }, coachAvatarUri: null });
    }
  },

  async sendMessage(text, studentId, attachment) {
    const state = get();
    const targetId = studentId ?? state.activeStudentId;
    const st = state.students.find((s) => s.id === targetId);
    if (!st) throw new Error('Selecione um aluno antes de enviar a mensagem.');
    if (!text.trim() && !attachment) throw new Error('Escreva uma mensagem ou selecione um anexo.');
    const senderRole = state.role;
    const from = senderRole === 'coach' ? state.coach.name : st.name;
    const message = {
      id: generateUUID(),
      studentId: st.id,
      from,
      senderRole,
      text: text.trim(),
      ts: Date.now(),
      attachment: attachment ? {
        kind: attachment.kind,
        name: attachment.name,
        mimeType: attachment.mimeType,
        size: attachment.size,
        storagePath: '',
        url: '',
      } : undefined,
    };
    const savedMessage = await repo.addMessage(message, attachment?.uri);
    set({ messages: [savedMessage, ...get().messages] });
  },

  async syncThread(studentId) {
    const knownMessages = get().messages;
    const thread = await repo.loadThread(studentId, knownMessages);
    const currentMessages = get().messages;
    const threadIds = new Set(thread.map((message) => message.id));
    set({
      messages: [
        ...thread,
        ...currentMessages.filter((message) => message.studentId !== studentId && !threadIds.has(message.id)),
      ],
    });
  },

  async syncStudents() {
    if (get().role !== 'coach') return;
    try {
      const students = await repo.loadStudents();
      if (get().role !== 'coach') return;
      set({ students: uniqueById(students) });
    } catch (error) {
      console.warn('Não foi possível atualizar os alunos:', error);
      toast(error instanceof Error ? error.message : 'Não foi possível atualizar os alunos.', 'err');
    }
  },

  async syncInbox() {
    const state = get();
    try {
      if (state.role === 'coach') {
        const { messages: incoming, sessions: incomingSessions } = await repo.loadInbox(get().messages);
        const current = get();
        const knownMessages = new Map(current.messages.map((message) => [message.id, message]));
        const incomingIds = new Set(incoming.map((message) => message.id));
        const mergedMessages = [
          ...incoming.map((message) => {
            const known = knownMessages.get(message.id);
            if (!known) return message;
            return {
              ...message,
              deliveredAt: known.deliveredAt ?? message.deliveredAt,
              readAt: known.readAt ?? message.readAt,
              attachment: message.attachment ?? known.attachment,
            };
          }),
          ...current.messages.filter((message) => !incomingIds.has(message.id)),
        ];
        const incomingSessionIds = new Set(incomingSessions.map((session) => session.id));
        const mergedSessions = [
          ...incomingSessions,
          ...current.sessions.filter((session) => !incomingSessionIds.has(session.id)),
        ].sort((a, b) => b.ts - a.ts);
        set({ messages: mergedMessages, sessions: mergedSessions });
        return;
      }

      if (state.activeStudentId) await get().syncThread(state.activeStudentId);
    } catch (error) {
      console.warn('Não foi possível sincronizar a caixa de entrada:', error);
    }
  },

  async syncStudentUpdates() {
    if (get().role !== 'student') return;
    try {
      const updates = await repo.loadStudentUpdates();
      if (get().role !== 'student') return;
      set({
        programs: uniqueById(updates.programs),
        workouts: uniqueById(updates.workouts),
      });
    } catch (error) {
      console.warn('Não foi possível sincronizar os treinos e programas do aluno:', error);
    }
  },

  async markSessionAlertsSeen() {
    const now = Date.now();
    await Promise.all([
      AsyncStorage.setItem(NOTIFICATIONS_SEEN_KEY, String(now)),
      AsyncStorage.setItem(READ_SESSION_ALERTS_KEY, '[]'),
    ]);
    set({ notificationSeenAt: now, readSessionAlertIds: [] });
  },

  async markSessionAlertRead(id) {
    const readSessionAlertIds = Array.from(new Set([...get().readSessionAlertIds, id]));
    await AsyncStorage.setItem(READ_SESSION_ALERTS_KEY, JSON.stringify(readSessionAlertIds));
    set({ readSessionAlertIds });
  },

  async dismissNotifications(ids) {
    if (!ids.length) return;
    const dismissedNotificationIds = Array.from(new Set([
      ...get().dismissedNotificationIds,
      ...ids,
    ]));
    await AsyncStorage.setItem(DISMISSED_NOTIFICATIONS_KEY, JSON.stringify(dismissedNotificationIds));
    set({ dismissedNotificationIds });
  },

  async markMessagesDelivered(studentId) {
    await repo.markMessagesDelivered(studentId);
    const state = get();
    const deliveredAt = Date.now();
    set({
      messages: state.messages.map((message) => message.studentId === studentId
        && message.senderRole !== state.role
        ? { ...message, deliveredAt: message.deliveredAt ?? deliveredAt }
        : message),
    });
  },

  async markMessagesRead(studentId) {
    const state = get();
    if (!state.messages.some((message) => message.studentId === studentId
      && message.senderRole !== state.role && !message.readAt)) return;
    await repo.markMessagesRead(studentId);
    const current = get();
    const readAt = Date.now();
    set({
      messages: current.messages.map((message) => message.studentId === studentId
        && message.senderRole !== current.role
        ? { ...message, deliveredAt: message.deliveredAt ?? readAt, readAt: message.readAt ?? readAt }
        : message),
    });
  },

  async markMyMessagesDelivered() {
    await repo.markMyMessagesDelivered();
    const state = get();
    const deliveredAt = Date.now();
    set({
      messages: state.messages.map((message) => message.senderRole !== state.role && !message.deliveredAt
        ? { ...message, deliveredAt }
        : message),
    });
  },

}));

export const workoutsOf = (sid: string | null) => useApp.getState().workouts.filter((w) => w.studentId === sid);
export const sessionsOf = (sid: string | null) => useApp.getState().sessions.filter((s) => s.studentId === sid);

export function streakOf(sid: string | null, sessions: Session[]) {
  const set = new Set(sessions.filter((s) => s.studentId === sid).map((s) => s.date));
  const off = set.has(todayKey()) ? 0 : set.has(daysAgo(1)) ? 1 : null;
  if (off === null) return 0;
  let n = 0;
  while (set.has(daysAgo(off + n))) n++;
  return n;
}

export function workoutForToday(sid: string | null, workouts: Workout[], date = new Date()) {
  const dayIndex = (date.getDay() + 6) % 7;
  const day = WORKOUT_DAYS[dayIndex]?.value;
  return workouts.find((workout) => workout.studentId === sid && workout.dayOfWeek === day) ?? null;
}

export function last7(sessions: Session[]) {
  const out: { key: string; n: number; d: Date }[] = [];
  for (let i = 6; i >= 0; i--) {
    const key = daysAgo(i);
    out.push({ key, n: sessions.filter((s) => s.date === key).length, d: new Date(Date.now() - i * 864e5) });
  }
  return out;
}
