import { AppData, BillingCycle, Message, Program, ProgressMeasurement, ProgressPhoto, Session, Settings, Student, Workout } from '../domain/types';

export interface Repo {
  mode: 'supabase' | 'demo';
  load(): Promise<AppData>;
  loadStudents(): Promise<Student[]>;
  loadStudentUpdates(): Promise<Pick<AppData, 'programs' | 'workouts'>>;
  saveStudent(s: Student): Promise<void>;
  removeStudents(ids: string[]): Promise<void>;
  saveProgram(p: Program): Promise<void>;
  removeProgram(id: string): Promise<void>;
  saveWorkout(w: Workout): Promise<void>;
  removeWorkout(id: string): Promise<void>;
  addSession(s: Session): Promise<void>;
  addProgressMeasurement(m: ProgressMeasurement): Promise<void>;
  addProgressPhoto(photo: ProgressPhoto, localUri: string, mimeType: string): Promise<ProgressPhoto>;
  removeProgressPhoto(photo: ProgressPhoto): Promise<void>;
  /** Salva a foto de perfil e devolve a URL para re-renderizar o avatar. */
  saveAvatar(profileId: string | null, localUri: string, mimeType: string): Promise<string>;
  /** Remove a foto de perfil do Storage e limpa avatar_url no perfil. */
  clearAvatar(profileId: string | null): Promise<void>;
  /** Envia o logo publico da marca e devolve sua URL. */
  saveBrandLogo(localUri: string, mimeType: string): Promise<string>;
  saveSettings(s: Settings): Promise<void>;
  /** Ativa somente o plano gratuito; planos pagos dependem do webhook. */
  saveSubscription(cycle: BillingCycle): Promise<{ tier: 'free'; expiresAt: string | null }>;
  saveCoach(c: AppData['coach']): Promise<void>;
  addMessage(message: Message, localUri?: string): Promise<Message>;
  loadThread(studentId: string, knownMessages: Message[]): Promise<Message[]>;
  /** Recarrega mensagens e sessões do painel do personal sem repassar o app inteiro. */
  loadInbox(knownMessages: Message[]): Promise<{ messages: Message[]; sessions: Session[] }>;
  markMessagesDelivered(studentId: string): Promise<void>;
  markMessagesRead(studentId: string): Promise<void>;
  markMyMessagesDelivered(): Promise<void>;
}