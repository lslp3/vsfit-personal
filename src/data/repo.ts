import { AppData, BillingCycle, Message, Program, ProgressMeasurement, ProgressPhoto, Session, Settings, Student, SubscriptionTier, Workout } from '../domain/types';

export interface Repo {
  mode: 'supabase' | 'demo';
  load(): Promise<AppData>;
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
  saveSettings(s: Settings): Promise<void>;
  /** Salva o plano escolhido no onboarding e devolve a data de expiração. */
  saveSubscription(tier: SubscriptionTier, cycle: BillingCycle): Promise<{ tier: SubscriptionTier; expiresAt: string | null }>;
  saveCoach(c: AppData['coach']): Promise<void>;
  addMessage(message: Message, localUri?: string): Promise<Message>;
  loadThread(studentId: string, knownMessages: Message[]): Promise<Message[]>;
  /** Recarrega mensagens e sessões do painel do personal sem repassar o app inteiro. */
  loadInbox(knownMessages: Message[]): Promise<{ messages: Message[]; sessions: Session[] }>;
  markMessagesDelivered(studentId: string): Promise<void>;
  markMessagesRead(studentId: string): Promise<void>;
  markMyMessagesDelivered(): Promise<void>;
  seedRemote(): Promise<void>;
}