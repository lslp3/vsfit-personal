import React from 'react';
import {
  Image, Platform, Pressable, StyleProp, StyleSheet, Text, TextInput, View, ViewStyle, useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { F, initials } from '../theme';
import { useApp } from '../state/appStore';
import { openModal } from '../state/uiStore';
import { WEB } from './dashboard';

/**
 * Sincroniza a caixa de entrada enquanto existir uma topbar montada.
 * O contador evita dois intervalos quando Dashboard e Alunos ficam
 * montados ao mesmo tempo (as abas mantêm a tela anterior viva).
 */
let inboxSubscribers = 0;
let inboxTimer: ReturnType<typeof setInterval> | null = null;

function useInboxSync() {
  const syncInbox = useApp((s) => s.syncInbox);
  React.useEffect(() => {
    inboxSubscribers += 1;
    void syncInbox();
    if (!inboxTimer) {
      inboxTimer = setInterval(() => { void useApp.getState().syncInbox(); }, 30000);
    }
    return () => {
      inboxSubscribers -= 1;
      if (inboxSubscribers <= 0) {
        inboxSubscribers = 0;
        if (inboxTimer) {
          clearInterval(inboxTimer);
          inboxTimer = null;
        }
      }
    };
  }, [syncInbox]);
}

/**
 * Barra superior compartilhada pelas telas web (Dashboard, Alunos...).
 * Breadcrumb + busca global + notificações + plano + avatar.
 */
export function Topbar({ current, style }: { current: string; style?: StyleProp<ViewStyle> }) {
  const { width } = useWindowDimensions();
  const isWide = width >= 768;

  const coach = useApp((s) => s.coach);
  const coachAvatarUri = useApp((s) => s.coachAvatarUri);
  const messages = useApp((s) => s.messages);
  const sessions = useApp((s) => s.sessions);
  const notificationSeenAt = useApp((s) => s.notificationSeenAt);
  const readSessionAlertIds = useApp((s) => s.readSessionAlertIds);
  const dismissedNotificationIds = useApp((s) => s.dismissedNotificationIds);
  const mode = useApp((s) => s.mode);

  const [query, setQuery] = React.useState('');
  const [searchFocused, setSearchFocused] = React.useState(false);

  useInboxSync();

  const tier = coach.subscriptionTier ?? (mode === 'demo' ? 'pro' : 'free');
  const planLabel = tier === 'premium' ? 'PREMIUM' : tier === 'pro' ? 'PRO' : 'FREE';

  const unreadMessages = messages.filter((message) => message.senderRole === 'student'
    && !message.readAt && !dismissedNotificationIds.includes(`m-${message.id}`)).length;
  const newSessions = sessions.filter((session) => session.ts > notificationSeenAt
    && !readSessionAlertIds.includes(session.id)
    && !dismissedNotificationIds.includes(`s-${session.id}`)).length;
  const notificationCount = unreadMessages + newSessions;

  const openNotifications = () => {
    openModal({ type: 'notifications' });
    void useApp.getState().syncInbox();
  };

  return (
    <View style={[ss.topbar, isWide ? ss.topbarWide : ss.topbarMobile, style]}>
      <View style={ss.breadcrumb}>
        <Text style={ss.crumbMuted}>Workspace</Text>
        <Text style={ss.crumbSeparator}>/</Text>
        <Text style={ss.crumbActive}>{current}</Text>
      </View>

      <View style={ss.actions}>
        <View style={[ss.search, searchFocused && ss.searchFocused, !isWide && ss.searchMobile]}>
          <Ionicons name="search-outline" size={16} color={WEB.dim} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            placeholder="Buscar no workspace"
            placeholderTextColor={WEB.dim}
            style={ss.searchInput}
            accessibilityLabel="Buscar no workspace"
          />
        </View>

        <View style={ss.icons}>
          <Pressable
            onPress={openNotifications}
            accessibilityRole="button"
            accessibilityLabel={notificationCount ? `Notificações, ${notificationCount} novas` : 'Notificações'}
            style={({ pressed, hovered }: any) => [ss.iconButton, (pressed || hovered) && ss.iconButtonHover]}
          >
            <Ionicons name="notifications-outline" size={20} color={WEB.muted} />
            {!!notificationCount && (
              <View style={ss.notificationBadge}>
                <Text style={ss.notificationBadgeLabel}>
                  {notificationCount > 99 ? '99+' : notificationCount}
                </Text>
              </View>
            )}
          </Pressable>

          <View style={ss.planBadge}>
            <Text style={ss.planLabel}>{planLabel}</Text>
          </View>

          <View style={ss.avatar}>
            {coachAvatarUri ? (
              <Image key={coachAvatarUri} source={{ uri: coachAvatarUri }} style={ss.avatarImage} />
            ) : (
              <Text style={ss.avatarText}>{initials(coach.name)}</Text>
            )}
          </View>
        </View>
      </View>
    </View>
  );
}

const ss = StyleSheet.create({
  topbar: { borderBottomWidth: 1, borderBottomColor: WEB.border, paddingBottom: 16, gap: 14 },
  topbarWide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 64,
    gap: 24,
  },
  topbarMobile: { flexDirection: 'column', alignItems: 'stretch' },
  breadcrumb: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
  crumbMuted: { color: WEB.dim, fontFamily: F.body, fontSize: 12.5 },
  crumbSeparator: { color: '#4B5563', fontFamily: F.body, fontSize: 12.5 },
  crumbActive: { color: WEB.muted, fontFamily: F.bodyM, fontSize: 12.5 },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    width: 250,
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.card,
  },
  searchMobile: { flex: 1, width: 'auto', minWidth: 0 },
  searchFocused: { borderColor: 'rgba(225, 29, 72, 0.55)' },
  searchInput: {
    flex: 1,
    minWidth: 0,
    color: WEB.text,
    fontFamily: F.body,
    // Web: 16px evita o zoom automatico do iOS ao focar o campo.
    fontSize: Platform.select({ web: 16, default: 14 }),
    paddingVertical: 0,
    ...Platform.select({ web: { outlineStyle: 'none' } as any, default: {} }),
  },
  icons: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 0 },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  iconButtonHover: { backgroundColor: 'rgba(255, 255, 255, 0.04)', borderColor: WEB.border },
  notificationBadge: {
    position: 'absolute',
    top: 1,
    right: 1,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    backgroundColor: WEB.red,
    borderWidth: 2,
    borderColor: WEB.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificationBadgeLabel: { color: WEB.text, fontFamily: F.bodyS, fontSize: 8.5, fontWeight: '700' },
  planBadge: {
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 6,
    backgroundColor: 'rgba(225, 29, 72, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(225, 29, 72, 0.38)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  planLabel: { color: WEB.redSoft, fontFamily: F.bodyB, fontSize: 9.5, letterSpacing: 1 },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: WEB.border,
    borderWidth: 1,
    borderColor: '#2A2B30',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: { width: 34, height: 34, borderRadius: 17 },
  avatarText: { color: WEB.text, fontFamily: F.bodyB, fontSize: 12, fontWeight: '700' },
});
