import { AppData, Message, ProgressMeasurement, ProgressPhoto, Session, Settings, Student, Workout } from '../domain/types';

export interface Repo {
  mode: 'supabase' | 'demo';
  load(): Promise<AppData>;
  saveStudent(s: Student): Promise<void>;
  removeStudents(ids: string[]): Promise<void>;
  saveWorkout(w: Workout): Promise<void>;
  removeWorkout(id: string): Promise<void>;
  addSession(s: Session): Promise<void>;
  addProgressMeasurement(m: ProgressMeasurement): Promise<void>;
  addProgressPhoto(photo: ProgressPhoto, localUri: string, mimeType: string): Promise<ProgressPhoto>;
  removeProgressPhoto(photo: ProgressPhoto): Promise<void>;
  saveSettings(s: Settings): Promise<void>;
  saveCoach(c: AppData['coach']): Promise<void>;
  addMessage(message: Message, localUri?: string): Promise<Message>;
  loadThread(studentId: string, knownMessages: Message[]): Promise<Message[]>;
  markMessagesDelivered(studentId: string): Promise<void>;
  markMessagesRead(studentId: string): Promise<void>;
  markMyMessagesDelivered(): Promise<void>;
  seedRemote(): Promise<void>;
}