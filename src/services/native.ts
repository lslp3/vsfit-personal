import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { hasSupabase, supabase } from '../data/client';
import { navigate, navigationRef } from '../navigationRef';
import { C } from '../theme';

let hapticsOn = true;
export const setHapticsEnabled = (v: boolean) => { hapticsOn = v; };

export const haptic = {
  tap: () => { if (hapticsOn && Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); },
  medium: () => { if (hapticsOn && Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); },
  heavy: () => { if (hapticsOn && Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {}); },
  success: () => { if (hapticsOn && Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); },
  warn: () => { if (hapticsOn && Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); },
  phase: () => { if (hapticsOn && Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {}); },
};

let notifId: string | null = null;

const PUSH_TOKEN_KEY = 'vsfit.push.token';
const PUSH_RESPONSE_KEY = 'vsfit.push.lastResponse';
const PUSH_PROJECT_ID = (
  process.env.EXPO_PUBLIC_EXPO_PROJECT_ID
  || Constants.expoConfig?.extra?.eas?.projectId
  || ''
).trim();

type PushData = {
  screen?: 'ChatRoom' | 'Messages' | 'StudentDetail' | 'Plans' | 'WorkoutDetail';
  studentId?: string;
  sessionId?: string;
  workoutId?: string;
};

let pushListenerStarted = false;
let initialPushChecked = false;
let pendingPush: PushData | null = null;
let currentPushToken: string | null = null;
let tokenRegisteredFor: string | null = null;

function openPush(data: PushData) {
  if (!navigationRef.isReady()) {
    pendingPush = data;
    return;
  }
  if (data.screen === 'ChatRoom' && data.studentId) {
    navigate('ChatRoom', { studentId: data.studentId });
  } else if (data.screen === 'StudentDetail' && data.studentId) {
    navigate('StudentDetail', { studentId: data.studentId, tab: 'overview' });
  } else if (data.screen === 'Messages') {
    navigate('Messages');
  } else if (data.screen === 'Plans') {
    navigate('Tabs', { screen: 'Plans' });
  } else if (data.screen === 'WorkoutDetail' && data.workoutId) {
    navigate('WorkoutDetail', { workoutId: data.workoutId });
  }
}

/** Chamado pelo NavigationContainer quando o navigator fica pronto. */
export function flushPendingPush() {
  if (!pendingPush || !navigationRef.isReady()) return;
  const data = pendingPush;
  pendingPush = null;
  openPush(data);
}

async function handlePushResponse(response: Notifications.NotificationResponse) {
  const id = response.notification.request.identifier;
  const previous = await AsyncStorage.getItem(PUSH_RESPONSE_KEY).catch(() => null);
  await AsyncStorage.setItem(PUSH_RESPONSE_KEY, id).catch(() => {});
  if (previous === id) return;
  openPush((response.notification.request.content.data ?? {}) as PushData);
}

function startPushListener() {
  if (pushListenerStarted || Platform.OS === 'web') return;
  pushListenerStarted = true;
  Notifications.addNotificationResponseReceivedListener((response) => {
    void handlePushResponse(response);
  });
}

export async function initNotifications() {
  if (Platform.OS === 'web') return;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({ shouldShowAlert: true, shouldPlaySound: true, shouldSetBadge: false }),
    });
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') await Notifications.requestPermissionsAsync();
    if (Platform.OS === 'android') {
      const channels = [
        { id: 'timers', name: 'Cronômetros de treino', importance: Notifications.AndroidImportance.HIGH },
        { id: 'messages', name: 'Mensagens', importance: Notifications.AndroidImportance.HIGH },
        { id: 'workouts', name: 'Treinos e programas', importance: Notifications.AndroidImportance.DEFAULT },
      ];
      await Promise.all(channels.map((channel) => Notifications.setNotificationChannelAsync(channel.id, {
        name: channel.name,
        importance: channel.importance,
        vibrationPattern: [0, 180, 90, 180],
        lightColor: C.orange,
        sound: 'default',
      })));
    }
  } catch {}
}

/**
 * Registra o token do Expo e abre notificações recebidas com o app fechado.
 * Chamado duas vezes: cedo para capturar o tap e depois do login para salvar o token.
 */
export async function initPushNotifications(userId?: string) {
  if (Platform.OS === 'web') return;
  startPushListener();

  if (!initialPushChecked) {
    initialPushChecked = true;
    try {
      const initial = await Notifications.getLastNotificationResponseAsync();
      if (initial) await handlePushResponse(initial);
    } catch {}
  }

  if (!userId || !hasSupabase || !supabase || !PUSH_PROJECT_ID || tokenRegisteredFor === userId) return;
  try {
    let permission = await Notifications.getPermissionsAsync();
    if (permission.status !== 'granted') permission = await Notifications.requestPermissionsAsync();
    if (permission.status !== 'granted') return;

    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: PUSH_PROJECT_ID });
    if (!token) return;

    const { error } = await supabase.rpc('save_push_token', {
      p_token: token,
      p_platform: Platform.OS === 'ios' ? 'ios' : 'android',
    });
    if (error) throw error;

    currentPushToken = token;
    tokenRegisteredFor = userId;
    await AsyncStorage.setItem(PUSH_TOKEN_KEY, token).catch(() => {});
  } catch (error) {
    console.warn('Não foi possível ativar as notificações push:', error);
  }
}

export async function unregisterPushNotifications() {
  if (!supabase) return;
  const token = currentPushToken ?? await AsyncStorage.getItem(PUSH_TOKEN_KEY).catch(() => null);
  if (token) {
    const { error } = await supabase.rpc('remove_push_token', { p_token: token });
    if (error) console.warn('Não foi possível remover o token de push:', error);
  }
  currentPushToken = null;
  tokenRegisteredFor = null;
  await AsyncStorage.removeItem(PUSH_TOKEN_KEY).catch(() => {});
}

/** Avisa o aluno que o descanso acabou mesmo com o app em segundo plano. */
export async function scheduleTimerEnd(seconds: number, title: string, body: string) {
  await cancelTimerEnd();
  if (Platform.OS === 'web' || seconds < 3) return;
  try {
    notifId = await Notifications.scheduleNotificationAsync({
      content: { title, body, sound: 'default', ...(Platform.OS === 'android' ? { channelId: 'timers' } : {}) },
      trigger: { seconds: Math.max(1, Math.round(seconds)), channelId: 'timers' } as any,
    });
  } catch {}
}

export async function cancelTimerEnd() {
  if (!notifId) return;
  try { await Notifications.cancelScheduledNotificationAsync(notifId); } catch {}
  notifId = null;
}
