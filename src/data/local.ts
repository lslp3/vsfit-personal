import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import { AppData, BillingCycle, Message, Program, Session, Settings, Student, Workout } from '../domain/types';
import { subscriptionExpiry } from '../domain/subscriptions';
import { emptyData, seedData } from './seed';
import { Repo } from './repo';

const KEY = 'forja.data.v2';
let mem: AppData = emptyData();

async function persist() {
  try { await AsyncStorage.setItem(KEY, JSON.stringify(mem)); } catch {}
}

export async function replaceLocalDemoData(data: AppData) {
  const next = { ...emptyData(), ...data };
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
  mem = next;
}

export const localRepo: Repo = {
  mode: 'demo',
  async load() {
    try {
      const raw = await AsyncStorage.getItem(KEY);
      if (raw) {
        const d = JSON.parse(raw) as AppData;
        if (d?.students && d?.workouts) {
          d.messages = (d.messages ?? []).map((message: any) => ({
            ...message,
            studentId: message.studentId ?? d.students.find((student) => student.name === message.from)?.id ?? d.students[0]?.id ?? '',
            senderRole: message.senderRole ?? 'student',
          }));
          d.programs = d.programs ?? [];
          d.progressMeasurements = d.progressMeasurements ?? [];
          d.progressPhotos = d.progressPhotos ?? [];
          d.workouts.forEach((w) => w.items.forEach((it) => {
            if (!it.tempo) it.tempo = [3, 1, 2, 0];
            if (it.video == null) it.video = '';
          }));
          mem = { ...emptyData(), ...d };
          return mem;
        }
      }
    } catch {}
    mem = seedData();
    await persist();
    return mem;
  },
  async loadStudentUpdates() {
    return { programs: mem.programs, workouts: mem.workouts };
  },
  async loadStudents() {
    return mem.students;
  },
  async saveStudent(s) {
    const i = mem.students.findIndex((x) => x.id === s.id);
    if (i >= 0) mem.students[i] = s; else mem.students.unshift(s);
    await persist();
  },
  async removeStudents(ids) {
    mem.students = mem.students.filter((s) => !ids.includes(s.id));
    mem.workouts = mem.workouts.map((w) => (w.studentId && ids.includes(w.studentId) ? { ...w, studentId: null } : w));
    await persist();
  },
  async saveProgram(p: Program) {
    const i = mem.programs.findIndex((x) => x.id === p.id);
    if (i >= 0) mem.programs[i] = p; else mem.programs.unshift(p);
    await persist();
  },
  async removeProgram(id) {
    mem.programs = mem.programs.filter((p) => p.id !== id);
    mem.workouts = mem.workouts.map((w) => (w.programId === id ? { ...w, programId: null } : w));
    await persist();
  },
  async saveWorkout(w) {
    const i = mem.workouts.findIndex((x) => x.id === w.id);
    if (i >= 0) mem.workouts[i] = w; else mem.workouts.unshift(w);
    await persist();
  },
  async removeWorkout(id) {
    mem.workouts = mem.workouts.filter((w) => w.id !== id);
    await persist();
  },
  async addSession(s) { mem.sessions.unshift(s); await persist(); },
  async addProgressMeasurement(m) { mem.progressMeasurements.unshift(m); await persist(); },
  async addProgressPhoto(photo, localUri, mimeType) {
    if (!FileSystem.documentDirectory) throw new Error('O armazenamento local de fotos não está disponível.');
    const extension = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    const destination = `${FileSystem.documentDirectory}progress-${photo.id}.${extension}`;
    await FileSystem.copyAsync({ from: localUri, to: destination });
    const saved = { ...photo, storagePath: destination, imageUrl: destination };
    mem.progressPhotos.unshift(saved);
    await persist();
    return saved;
  },
  async removeProgressPhoto(photo) {
    if (photo.storagePath) await FileSystem.deleteAsync(photo.storagePath, { idempotent: true });
    mem.progressPhotos = mem.progressPhotos.filter((item) => item.id !== photo.id);
    await persist();
  },
  async saveAvatar(_profileId, localUri, mimeType) {
    if (!FileSystem.documentDirectory) throw new Error('O armazenamento local de fotos não está disponível.');
    const extension = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    const destination = `${FileSystem.documentDirectory}student-avatar.${extension}`;
    await FileSystem.deleteAsync(destination, { idempotent: true });
    await FileSystem.copyAsync({ from: localUri, to: destination });
    return destination;
  },
  async saveBrandLogo(localUri, mimeType) {
    if (!FileSystem.documentDirectory) throw new Error('O armazenamento local do logo não está disponível.');
    const extension = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    const destination = `${FileSystem.documentDirectory}brand-logo.${extension}`;
    await FileSystem.copyAsync({ from: localUri, to: destination });
    return destination;
  },
  async clearAvatar() {
    if (!FileSystem.documentDirectory) return;
    await Promise.all(
      ['jpg', 'png', 'webp'].map((ext) =>
        FileSystem.deleteAsync(`${FileSystem.documentDirectory}student-avatar.${ext}`, { idempotent: true })),
    );
  },
  async saveSettings(s) { mem.settings = s; await persist(); },
  async saveSubscription(cycle: BillingCycle) {
    const expiresAt = subscriptionExpiry(cycle, 'free');
    mem.coach = { ...mem.coach, subscriptionTier: 'free', subscriptionExpiresAt: expiresAt };
    await persist();
    return { tier: 'free' as const, expiresAt };
  },
  async saveCoach(c) { mem.coach = c; await persist(); },
  async addMessage(message, localUri) {
    let savedMessage = message;
    if (message.attachment) {
      if (!localUri || !FileSystem.documentDirectory) {
        throw new Error('O armazenamento local de anexos não está disponível.');
      }
      const extension = message.attachment.name.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'file';
      const destination = `${FileSystem.documentDirectory}chat-${message.id}.${extension}`;
      await FileSystem.copyAsync({ from: localUri, to: destination });
      savedMessage = {
        ...message,
        attachment: { ...message.attachment, storagePath: destination, url: destination },
      };
    }
    mem.messages.unshift(savedMessage);
    await persist();
    return savedMessage;
  },
  async loadThread(studentId) {
    return mem.messages.filter((message) => message.studentId === studentId);
  },
  async loadInbox(_knownMessages: Message[]): Promise<{ messages: Message[]; sessions: Session[] }> {
    return { messages: mem.messages, sessions: mem.sessions };
  },
  async markMessagesDelivered(studentId) {
    const now = Date.now();
    mem.messages = mem.messages.map((message) => message.studentId === studentId
      && message.senderRole !== mem.role && !message.deliveredAt
      ? { ...message, deliveredAt: now }
      : message);
    await persist();
  },
  async markMessagesRead(studentId) {
    const now = Date.now();
    mem.messages = mem.messages.map((message) => message.studentId === studentId && message.senderRole !== mem.role
      ? { ...message, deliveredAt: message.deliveredAt ?? now, readAt: message.readAt ?? now }
      : message);
    await persist();
  },
  async markMyMessagesDelivered() {
    const now = Date.now();
    mem.messages = mem.messages.map((message) => message.senderRole !== mem.role && !message.deliveredAt
      ? { ...message, deliveredAt: now }
      : message);
    await persist();
  },
};