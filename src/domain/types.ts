export type Role = 'coach' | 'student';
export type SubscriptionTier = 'free' | 'pro' | 'premium';
export type BillingCycle = 'monthly' | 'yearly';

/** Estado preparado para integração futura com Stripe/MercadoPago. */
export interface SubscriptionCheckout {
  provider: 'simulated' | 'stripe' | 'mercadopago';
  status: 'pending' | 'approved' | 'simulated';
  transactionId?: string;
  raw?: Record<string, unknown>;
}
export const WORKOUT_DAYS = [
  { value: 'monday', label: 'Segunda-feira' },
  { value: 'tuesday', label: 'Terça-feira' },
  { value: 'wednesday', label: 'Quarta-feira' },
  { value: 'thursday', label: 'Quinta-feira' },
  { value: 'friday', label: 'Sexta-feira' },
  { value: 'saturday', label: 'Sábado' },
  { value: 'sunday', label: 'Domingo' },
] as const;
export type WorkoutDay = typeof WORKOUT_DAYS[number]['value'];
export type StudentStatus = 'ativo' | 'pendente' | 'pausado';
export type Technique = 'normal' | 'drop' | 'rp' | 'bi' | 'iso' | 'amrap';
export type Tempo = [number, number, number, number]; // excêntrica, pausa, concêntrica, descanso

export interface Exercise {
  id: string;
  name: string;
  group: string;
  equip: string;
  rig: string;
  cue: string;
}

export interface WorkoutItem {
  eid: string;
  exId: string;
  tech: Technique;
  sets: number;
  repsMin: number;
  repsMax: number;
  load: number;
  rest: number;
  drops: number;
  dropPct: number;
  swap: number;
  pauses: number;
  pauseSec: number;
  miniMin: number;
  miniMax: number;
  partnerId: string;
  repsB: number;
  loadB: number;
  hold: number;
  dur: number;
  video: string;
  tempo: Tempo;
}

export interface Workout {
  id: string;
  title: string;
  focus: string;
  studentId: string | null;
  /** Programa ao qual o treino pertence. Opcional para treinos avulsos. */
  programId?: string | null;
  dayOfWeek: WorkoutDay | null;
  desc: string;
  updatedAt: number;
  items: WorkoutItem[];
}

export interface ProgramSettings {
  allow_pdf_download: boolean;
  auto_delete_expired: boolean;
}

export interface Program {
  id: string;
  coachId: string;
  /** profile.id do aluno; null quando o programa e um modelo. */
  studentId: string | null;
  name: string;
  startDate: string;
  endDate: string;
  settings: ProgramSettings;
  createdAt: number;
  publishedAt?: number | null;
}

export interface Student {
  id: string;
  coachId?: string;
  profileId?: string | null;
  name: string;
  email: string;
  goal: string;
  status: StudentStatus;
  adherence: number | null;
  code: string;
  notes: string;
  since: string;
  /** URL publica da foto de perfil (profiles.avatar_url). */
  avatarUrl?: string | null;
  guardianConsentAt?: string | null;
  guardianConsentBy?: string | null;
}

export interface SetLog {
  ei: number;
  exId: string;
  exName: string;
  tech: Technique;
  label: string;
  reps: number;
  load: number;
  rpe: number | null;
  secs?: number;
}

export interface Session {
  id: string;
  studentId: string;
  workoutId: string;
  title: string;
  date: string;
  ts: number;
  duration: number;
  volume: number;
  sets: number;
  rpeAvg: number | null;
  partial: boolean;
  logs: SetLog[];
}

export interface ProgressMeasurement {
  id: string;
  studentId: string;
  measuredOn: string;
  weightKg: number | null;
  waistCm: number | null;
  hipCm: number | null;
  targetWeightKg: number | null;
}

export interface ProgressPhoto {
  id: string;
  studentId: string;
  measuredOn: string;
  storagePath: string;
  imageUrl: string;
}

export interface Message {
  id: string;
  studentId: string;
  from: string;
  senderRole: Role;
  text: string;
  ts: number;
  deliveredAt?: number | null;
  readAt?: number | null;
  attachment?: MessageAttachment;
}

export interface MessageAttachment {
  kind: 'image' | 'video' | 'audio' | 'document';
  name: string;
  mimeType: string;
  size: number;
  storagePath: string;
  url: string;
}

export interface PendingMessageAttachment {
  kind: MessageAttachment['kind'];
  name: string;
  mimeType: string;
  size: number;
  uri: string;
}

export interface Coach {
  name: string;
  email: string;
  cref: string;
  /** URL publica da foto do personal (profiles.avatar_url). */
  avatarUrl?: string | null;
  brandName?: string | null;
  brandLogoUrl?: string | null;
  brandPrimaryColor?: string | null;
  brandSecondaryColor?: string | null;
  subscriptionTier?: SubscriptionTier | null;
  subscriptionExpiresAt?: string | null;
}

export interface Settings { sound: boolean; haptics: boolean; autoflow: boolean; keepAwake: boolean }

export interface AppData {
  role?: Role;
  coach: Coach;
  students: Student[];
  programs: Program[];
  workouts: Workout[];
  sessions: Session[];
  progressMeasurements: ProgressMeasurement[];
  progressPhotos: ProgressPhoto[];
  messages: Message[];
  settings: Settings;
}

export interface TechMeta {
  key: Technique;
  name: string;
  short: string;
  color: string;
  desc: string;
  prep: string;
  example: string;
}