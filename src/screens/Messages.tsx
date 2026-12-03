import React from 'react';
import {
  FlatList, Image, Pressable, StyleSheet, Text, TextInput, View,
  ListRenderItem,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../components/ui';
import { useApp } from '../state/appStore';
import { Message, Student } from '../domain/types';
import { F } from '../theme';
import { usePresence } from '../state/presenceStore';

const P = {
  bg: '#0A0B0E', surface: '#141519', surface2: '#1C1D22', border: '#2A2B30',
  red: '#E8112D', white: '#FFFFFF', muted: '#8E8E93', light: '#D1D5DB',
  green: '#22C55E', blue: '#3B82F6', dim: '#6B7280',
};

type Filter = 'unread' | 'all';

type ConversationItem = {
  student: Student;
  latest?: Message;
  unread: number;
  updatedAt: number;
};

const timeLabel = (timestamp: number) => {
  const date = new Date(timestamp);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) {
    return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Ontem';
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
};

function preview(message?: Message) {
  if (!message) return 'Comece uma conversa';
  if (message.text) return `${message.senderRole === 'coach' ? 'Você: ' : ''}${message.text}`;
  return message.attachment ? `📎 ${message.attachment.name}` : '';
}

export default function Messages() {
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const insets = useSafeAreaInsets();
  const params = (route.params as { targetUserId?: string; studentId?: string } | undefined) ?? {};
  const { role, coach, coachAvatarUri, students, messages, activeStudentId } = useApp();
  const [query, setQuery] = React.useState('');
  const [filter, setFilter] = React.useState<Filter>('all');

  /** Atalho da Home do aluno: entra direto na conversa com o personal. */
  React.useEffect(() => {
    if (role === 'student' && (params.targetUserId || params.studentId) && activeStudentId) {
      nav.navigate('ChatRoom', { studentId: activeStudentId });
      nav.setParams({ targetUserId: undefined, studentId: undefined });
    }
  }, [activeStudentId, nav, params.studentId, params.targetUserId, role]);

  /** Atalho da Home do personal: entra direto na conversa do aluno. */
  React.useEffect(() => {
    if (role === 'coach' && params.studentId) {
      nav.navigate('ChatRoom', { studentId: params.studentId });
      nav.setParams({ studentId: undefined });
    }
  }, [nav, params.studentId, role]);

  const inbox = React.useMemo<ConversationItem[]>(() => {
    const term = query.trim().toLocaleLowerCase('pt-BR');
    return students
      .filter((item) => role === 'coach' || item.id === activeStudentId)
      .map((item) => {
        const thread = messages
          .filter((message) => message.studentId === item.id)
          .sort((a, b) => b.ts - a.ts);
        const unread = thread.filter((message) => message.senderRole !== role && !message.readAt).length;
        return {
          student: item,
          latest: thread[0],
          unread,
          updatedAt: thread[0]?.ts ?? 0,
          matches: !term || item.name.toLocaleLowerCase('pt-BR').includes(term)
            || thread.some((message) => message.text.toLocaleLowerCase('pt-BR').includes(term)),
        };
      })
      .filter((item) => item.matches && (filter !== 'unread' || item.unread > 0))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [activeStudentId, filter, messages, query, role, students]);

  const unreadCount = React.useMemo(
    () => messages.filter((message) => message.senderRole !== role && !message.readAt).length,
    [messages, role],
  );

  const openConversation = (item: ConversationItem) => {
    nav.navigate('ChatRoom', { studentId: item.student.id });
  };

  const startConversation = () => {
    if (role === 'student') {
      if (activeStudentId) nav.navigate('ChatRoom', { studentId: activeStudentId });
      return;
    }
    nav.navigate('Students');
  };

  const renderItem: ListRenderItem<ConversationItem> = ({ item }) => (
    <ConversationRow item={item} role={role} onPress={() => openConversation(item)} />
  );

  return (
    <View style={ms.root}>
      <View style={[ms.header, { paddingTop: insets.top + 12 }]}>
        <Text style={ms.title}>Mensagens</Text>
        {role === 'coach' && !!unreadCount && (
          <View style={ms.headerBadge}>
            <Text style={ms.headerBadgeLabel}>{unreadCount} nova{unreadCount > 1 ? 's' : ''}</Text>
          </View>
        )}
      </View>

      <View style={ms.searchWrap}>
        <Ionicons name="search" size={17} color={P.muted} style={ms.searchIcon} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={role === 'coach' ? 'Buscar aluno ou mensagem...' : 'Buscar por nome ou mensagem...'}
          placeholderTextColor={P.muted}
          style={ms.searchInput}
          accessibilityLabel="Buscar conversas"
        />
      </View>

      {role === 'coach' && (
        <View style={ms.filters}>
          <Pressable
            onPress={() => setFilter('unread')}
            accessibilityRole="button"
            style={({ pressed }) => [ms.chip, filter === 'unread' && ms.chipActive, pressed && ms.pressed]}
          >
            <Text style={[ms.chipLabel, filter === 'unread' && ms.chipLabelActive]}>Não lidas</Text>
          </Pressable>
          <Pressable
            onPress={() => setFilter('all')}
            accessibilityRole="button"
            style={({ pressed }) => [ms.chip, filter === 'all' && ms.chipActive, pressed && ms.pressed]}
          >
            <Text style={[ms.chipLabel, filter === 'all' && ms.chipLabelActive]}>Todos</Text>
          </Pressable>
        </View>
      )}

      {inbox.length ? (
        <FlatList
          data={inbox}
          keyExtractor={(item) => item.student.id}
          renderItem={renderItem}
          contentContainerStyle={ms.list}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          ItemSeparatorComponent={() => <View style={ms.separator} />}
          ListEmptyComponent={() => (
            <View style={ms.emptyCard}>
              <Ionicons name="chatbubble-ellipses-outline" size={30} color={P.muted} />
              <Text style={ms.emptyTitle}>Nenhuma conversa por aqui.</Text>
              <Text style={ms.emptyBody}>
                {role === 'coach'
                  ? 'Seus alunos aparecerão aqui quando enviarem a primeira mensagem.'
                  : 'Converse com seu Personal sobre dúvidas, cargas ou motivação.'}
              </Text>
              <Pressable
                onPress={startConversation}
                accessibilityRole="button"
                style={({ pressed }) => [ms.emptyButton, pressed && ms.pressed]}
              >
                <Text style={ms.emptyButtonLabel}>Iniciar Conversa</Text>
              </Pressable>
            </View>
          )}
        />
      ) : (
        <View style={ms.emptyCard}>
          <Ionicons name="chatbubble-ellipses-outline" size={30} color={P.muted} />
          <Text style={ms.emptyTitle}>
            {filter === 'unread' && role === 'coach' ? 'Nenhuma mensagem não lida.' : 'Nenhuma conversa ainda.'}
          </Text>
          <Text style={ms.emptyBody}>
            {role === 'coach'
              ? 'Seus alunos aparecerão aqui quando enviarem a primeira mensagem.'
              : 'Converse com seu Personal sobre dúvidas, cargas ou motivação.'}
          </Text>
          <Pressable
            onPress={startConversation}
            accessibilityRole="button"
            style={({ pressed }) => [ms.emptyButton, pressed && ms.pressed]}
          >
            <Text style={ms.emptyButtonLabel}>Iniciar Conversa</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

function ConversationRow({
  item, role, onPress,
}: {
  item: ConversationItem;
  role: 'coach' | 'student';
  onPress: () => void;
}) {
  const presenceConnected = usePresence((state) => state.connected);
  const onlineStudentIds = usePresence((state) => state.onlineStudentIds);
  const coachOnline = usePresence((state) => state.coachOnline);
  const { coach, coachAvatarUri } = useApp();
  const { student, latest, unread } = item;
  const online = role === 'coach' ? onlineStudentIds.includes(student.id) : coachOnline;
  const avatarUri = role === 'coach' ? student.avatarUrl : (coach.brandLogoUrl ?? coach.avatarUrl ?? coachAvatarUri);
  const avatarName = role === 'coach' ? student.name : (coach.brandName || coach.name || 'Personal');

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${avatarName}, ${presenceConnected ? online ? 'online' : 'offline' : 'status indisponível'}`}
      style={({ pressed }) => [ms.row, pressed && ms.pressed]}
    >
      <View style={ms.avatarWrap}>
        {avatarUri ? (
          <Image key={avatarUri} source={{ uri: avatarUri }} style={ms.rowAvatarImage} />
        ) : (
          <Avatar name={avatarName} id={student.id} size={56} />
        )}
        <View style={[
          ms.presenceDot,
          !presenceConnected ? ms.dotUnknown : online ? ms.dotOnline : ms.dotOffline,
        ]} />
      </View>
      <View style={ms.rowInfo}>
        <View style={ms.rowNameRow}>
          <Text style={[ms.rowName, !!unread && ms.rowNameUnread]} numberOfLines={1}>{avatarName}</Text>
          {!!unread && <View style={ms.unreadDot} />}
        </View>
        <Text style={[ms.rowPreview, !!unread && ms.rowPreviewUnread]} numberOfLines={1}>
          {preview(latest)}
        </Text>
        <Text style={ms.rowTimeBelow}>{latest ? timeLabel(latest.ts) : ''}</Text>
      </View>
      {!!unread && (
        <View style={ms.unreadBadge}>
          <Text style={ms.unreadBadgeLabel}>{unread > 9 ? '9+' : unread}</Text>
        </View>
      )}
    </Pressable>
  );
}

const ms = StyleSheet.create({
  root: { flex: 1, backgroundColor: P.bg, paddingHorizontal: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 12 },
  title: { color: P.white, fontFamily: F.disp, fontSize: 24, fontWeight: '700' },
  headerBadge: {
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: P.red,
  },
  headerBadgeLabel: { color: P.white, fontFamily: F.bodyS, fontSize: 10, fontWeight: '700' },
  searchWrap: {
    height: 44, borderRadius: 12, backgroundColor: P.surface,
    borderWidth: 1, borderColor: P.border, justifyContent: 'center',
  },
  searchIcon: { position: 'absolute', left: 14 },
  searchInput: {
    height: 44, paddingLeft: 40, paddingRight: 14,
    color: P.white, fontFamily: F.body, fontSize: 14,
  },
  filters: { flexDirection: 'row', gap: 8, marginTop: 12 },
  chip: {
    minHeight: 32, borderRadius: 16, paddingHorizontal: 14,
    backgroundColor: P.surface, borderWidth: 1, borderColor: P.border,
    alignItems: 'center', justifyContent: 'center',
  },
  chipActive: { backgroundColor: P.red, borderColor: P.red },
  chipLabel: { color: P.muted, fontFamily: F.bodyS, fontSize: 12, fontWeight: '700' },
  chipLabelActive: { color: P.white },
  list: { paddingTop: 12, paddingBottom: 32 },
  separator: { height: 8 },
  row: {
    minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 10, paddingHorizontal: 4, borderRadius: 12,
  },
  pressed: { opacity: 0.78 },
  avatarWrap: { width: 56, height: 56 },
  rowAvatarImage: { width: 56, height: 56, borderRadius: 28, backgroundColor: P.surface2 },
  presenceDot: {
    position: 'absolute', right: 0, bottom: 0,
    width: 12, height: 12, borderRadius: 6,
    borderWidth: 2, borderColor: P.bg,
  },
  presenceDotSmall: { width: 6, height: 6, borderRadius: 3 },
  dotOnline: { backgroundColor: P.green },
  dotOffline: { backgroundColor: P.dim },
  dotUnknown: { backgroundColor: P.red },
  rowInfo: { flex: 1, minWidth: 0 },
  rowNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowName: { flex: 1, color: P.white, fontFamily: F.bodyB, fontSize: 16, fontWeight: '700' },
  rowNameUnread: { color: P.white },
  rowPreview: { color: P.muted, fontFamily: F.body, fontSize: 14, marginTop: 3 },
  rowPreviewUnread: { color: P.light },
  rowTimeBelow: { color: P.dim, fontFamily: F.body, fontSize: 12, marginTop: 3 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: P.red },
  unreadBadge: {
    minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6,
    backgroundColor: P.red, alignItems: 'center', justifyContent: 'center',
  },
  unreadBadgeLabel: { color: P.white, fontFamily: F.bodyS, fontSize: 11, fontWeight: '700' },
  emptyCard: {
    alignItems: 'center', marginTop: 32, paddingHorizontal: 24, paddingVertical: 40,
    backgroundColor: P.surface, borderWidth: 1, borderColor: P.border, borderRadius: 16,
  },
  emptyTitle: { color: P.white, fontFamily: F.bodyB, fontSize: 16, fontWeight: '700', marginTop: 16, textAlign: 'center' },
  emptyBody: { color: P.muted, fontFamily: F.body, fontSize: 13, textAlign: 'center', marginTop: 8, lineHeight: 19 },
  emptyButton: {
    minHeight: 40, borderRadius: 20, marginTop: 20, paddingHorizontal: 20,
    backgroundColor: P.red, alignItems: 'center', justifyContent: 'center',
  },
  emptyButtonLabel: { color: P.white, fontFamily: F.bodyS, fontSize: 13, fontWeight: '700' },
});
