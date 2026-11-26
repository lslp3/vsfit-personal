import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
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

export async function initNotifications() {
  if (Platform.OS === 'web') return;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({ shouldShowAlert: true, shouldPlaySound: true, shouldSetBadge: false }),
    });
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') await Notifications.requestPermissionsAsync();
    if (Platform.OS === 'android') {
          await Notifications.setNotificationChannelAsync('timers', {
            name: 'Cronômetros de treino',
            importance: Notifications.AndroidImportance.HIGH,
            vibrationPattern: [0, 180, 90, 180],
            lightColor: C.orange,
            sound: 'default',
          });
        }
  } catch {}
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