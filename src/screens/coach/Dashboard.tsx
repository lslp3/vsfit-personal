import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { F, initials } from '../../theme';
import { useApp, last7, workoutsOf } from '../../state/appStore';
import { todayKey } from '../../domain/library';
import { WORKOUT_DAYS } from '../../domain/types';
import { Screen } from '../../components/ui';
import { openModal } from '../../state/uiStore';
import { useIsDesktop } from '../../hooks/useIsDesktop';

const LOGO = require('../../../assets/logo.png');

const WD_FULL = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const MO_FULL = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

function fullDate() {
  const d = new Date();
  return `${WD_FULL[d.getDay()]}, ${d.getDate()} ${MO_FULL[d.getMonth()]}`.toUpperCase();
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

export default function Dashboard() {
  const nav = useNavigation<any>();
  const isDesktop = useIsDesktop();
  const { coach, students, workouts, sessions, messages, notificationSeenAt } = useApp();
  const coachAvatarUri = useApp((s) => s.coachAvatarUri);
  const syncInbox = useApp((s) => s.syncInbox);
  const markSessionAlertsSeen = useApp((s) => s.markSessionAlertsSeen);

  const active = students.filter((s) => s.status === 'ativo').length;
  const week = last7(sessions);
  const wk = week.reduce((a, x) => a + x.n, 0);
  const withAdh = students.filter((s) => s.adherence != null);
  const adh = withAdh.length
    ? Math.round(withAdh.reduce((a, s) => a + (s.adherence ?? 0), 0) / withAdh.length)
    : 0;

  const todayDay = WORKOUT_DAYS[(new Date().getDay() + 6) % 7];
  const agenda = students.filter((s) => s.status === 'ativo').flatMap((s) => {
    const w = workoutsOf(s.id).find((workout) => workout.dayOfWeek === todayDay.value);
    return w ? [{
      s,
      w,
      done: sessions.some((x) => x.studentId === s.id && x.workoutId === w.id && x.date === todayKey()),
    }] : [];
  });
  const pendingReviews = agenda.filter((item) => !item.done).length;
  const firstName = coach.name.split(' ')[0];

  const unreadMessages = messages.filter((message) => message.senderRole === 'student' && !message.readAt).length;
  const newSessions = sessions.filter((session) => session.ts > notificationSeenAt).length;
  const notificationCount = unreadMessages + newSessions;

  const openNotifications = () => {
    void syncInbox().finally(() => { void markSessionAlertsSeen(); });
    openModal({ type: 'notifications' });
  };

  React.useEffect(() => {
    void syncInbox();
    const timer = setInterval(() => { void syncInbox(); }, 30000);
    return () => clearInterval(timer);
  }, [syncInbox]);

  const recentMessages = React.useMemo(() => {
    const byStudent = new Map<string, { studentId: string; latest: number; preview: string; unread: number }>();
    for (const message of messages) {
      const current = byStudent.get(message.studentId);
      const unread = message.senderRole === 'student' && !message.readAt ? 1 : 0;
      if (!current) {
        byStudent.set(message.studentId, {
          studentId: message.studentId,
          latest: message.ts,
          preview: message.text || (message.attachment ? `📎 ${message.attachment.name}` : ''),
          unread,
        });
        continue;
      }
      if (message.ts > current.latest) {
        current.latest = message.ts;
        current.preview = message.text || (message.attachment ? `📎 ${message.attachment.name}` : '');
      }
      current.unread += unread;
    }
    return Array.from(byStudent.values())
      .sort((a, b) => b.latest - a.latest)
      .slice(0, 3)
      .map((item) => ({ ...item, student: students.find((s) => s.id === item.studentId) }))
      .filter((item): item is { studentId: string; latest: number; preview: string; unread: number; student: typeof students[number] } => !!item.student);
  }, [messages, students]);

  return (
    <View style={ss.root}>
      <Screen pad={false}>
        <SafeAreaView style={ss.safeArea} edges={['top']}>
          <View style={[ss.content, isDesktop && ss.contentDesktop]}>
            <View style={ss.header}>
              {isDesktop ? (
                <Text style={ss.pageTitle}>Painel</Text>
              ) : (
                <View style={ss.brand}>
                  <Image source={LOGO} resizeMode="contain" style={ss.logoMark} />
                  <Text style={ss.brandText}>VSFIT</Text>
                </View>
              )}
              <View style={ss.headerRight}>
                <Pressable
                  onPress={openNotifications}
                  accessibilityRole="button"
                  accessibilityLabel={notificationCount ? `Notificações, ${notificationCount} novas` : 'Notificações'}
                  style={({ pressed }) => [ss.bell, pressed && ss.pressed]}
                >
                  <Ionicons name="notifications-outline" size={22} color="#8E8E93" />
                  {!!notificationCount && (
                    <View style={ss.notificationBadge}>
                      <Text style={ss.notificationBadgeLabel}>
                        {notificationCount > 99 ? '99+' : notificationCount}
                      </Text>
                    </View>
                  )}
                </Pressable>
                <View style={ss.avatar}>
                  {coachAvatarUri ? (
                    <Image key={coachAvatarUri} source={{ uri: coachAvatarUri }} style={ss.avatarImage} />
                  ) : (
                    <Text style={ss.avatarText}>{initials(coach.name)}</Text>
                  )}
                </View>
              </View>
            </View>

            <Text style={ss.date}>{fullDate()}</Text>
            <Text style={[ss.greeting, isDesktop && ss.greetingDesktop]}>Vamos evoluir, {firstName}.</Text>

            <View style={ss.summaryCard}>
              <Text style={ss.summaryBadge}>SEU DIA EM MOVIMENTO</Text>
              <Text style={ss.summaryTitle}>
                {agenda.length
                  ? `${plural(agenda.length, 'aluno treina', 'alunos treinam')} hoje`
                  : 'Nenhum aluno treina hoje'}
              </Text>
              <Text style={ss.summarySubtitle}>
                {pendingReviews
                  ? `${plural(pendingReviews, 'treino pendente', 'treinos pendentes')} de revisão`
                  : 'Nenhum treino pendente de revisão'}
              </Text>
            </View>

            <View style={[ss.metricGrid, isDesktop && ss.metricGridDesktop]}>
              <View style={[ss.metricCard, isDesktop && ss.metricCardDesktop]}>
                <Text style={[ss.metricValue, isDesktop && ss.metricValueDesktop]}>{String(active).padStart(2, '0')}</Text>
                <Text style={[ss.metricLabel, isDesktop && ss.metricLabelDesktop]}>Alunos ativos</Text>
              </View>
              <View style={[ss.metricCard, isDesktop && ss.metricCardDesktop]}>
                <Text style={[ss.metricValue, isDesktop && ss.metricValueDesktop]}>{String(wk).padStart(2, '0')}</Text>
                <Text style={[ss.metricLabel, isDesktop && ss.metricLabelDesktop]}>Treinos / semana</Text>
              </View>
              <View style={[ss.metricCard, isDesktop && ss.metricCardDesktop]}>
                <Text style={[ss.metricValue, isDesktop && ss.metricValueDesktop]}>{adh}%</Text>
                <Text style={[ss.metricLabel, isDesktop && ss.metricLabelDesktop]}>Adesão média</Text>
              </View>
            </View>

            <View style={isDesktop ? ss.columns : undefined}>
              <View style={isDesktop ? ss.column : undefined}>
                <View style={ss.sectionHeader}>
                  <Text style={ss.sectionTitle}>Mensagens Recentes</Text>
                  <Pressable
                    onPress={() => nav.navigate('Messages')}
                    accessibilityRole="button"
                    hitSlop={8}
                  >
                    <Text style={ss.sectionLink}>Ver mensagens</Text>
                  </Pressable>
                </View>

                {recentMessages.length ? (
                  <View style={ss.messageList}>
                    {recentMessages.map(({ student, preview, unread }) => (
                      <View key={student.id} style={ss.messageCard}>
                        <View style={ss.messageAvatar}>
                          {student.avatarUrl ? (
                            <Image key={student.avatarUrl} source={{ uri: student.avatarUrl }} style={ss.messageAvatarImage} />
                          ) : (
                            <Text style={ss.messageAvatarText}>{initials(student.name)}</Text>
                          )}
                        </View>
                        <View style={ss.messageBody}>
                          <View style={ss.messageNameRow}>
                            <Text style={ss.messageName} numberOfLines={1}>{student.name}</Text>
                            {!!unread && <View style={ss.messageUnreadDot} />}
                          </View>
                          <Text style={ss.messagePreview} numberOfLines={1}>{preview}</Text>
                        </View>
                        <Pressable
                          onPress={() => nav.navigate('ChatRoom', { studentId: student.id })}
                          accessibilityRole="button"
                          accessibilityLabel={`Responder ${student.name}`}
                          style={({ pressed }) => [ss.replyButton, pressed && ss.pressed]}
                        >
                          <Text style={ss.replyLabel}>Responder</Text>
                        </Pressable>
                      </View>
                    ))}
                  </View>
                ) : (
                  <View style={ss.emptyCard}>
                    <Ionicons name="chatbubble-ellipses-outline" size={26} color="#8E8E93" />
                    <Text style={ss.emptyTitle}>Nenhuma conversa ainda.</Text>
                    <Text style={ss.emptyBody}>
                      Seus alunos aparecerão aqui quando enviarem a primeira mensagem.
                    </Text>
                  </View>
                )}
              </View>

              <View style={isDesktop ? ss.column : undefined}>
                <View style={ss.sectionHeader}>
                  <Text style={ss.sectionTitle}>Próximos treinos</Text>
                  <Pressable
                    onPress={() => nav.navigate('Agenda')}
                    accessibilityRole="button"
                    hitSlop={8}
                  >
                    <Text style={ss.sectionLink}>Ver agenda</Text>
                  </Pressable>
                </View>

                {agenda.length ? (
                  <View style={ss.agendaList}>
                    {agenda.map(({ s, w, done }) => (
                      <Pressable
                        key={s.id}
                        onPress={() => nav.navigate('StudentDetail', { studentId: s.id, tab: 'overview' })}
                        accessibilityRole="button"
                        style={({ pressed }) => [ss.agendaCard, pressed && ss.pressed]}
                      >
                        <View style={ss.timeColumn}>
                          <View style={ss.timeLine} />
                          <Text style={ss.timeText}>{todayDay.label.slice(0, 3).toUpperCase()}</Text>
                        </View>
                        <View style={ss.agendaBody}>
                          <Text style={ss.studentName} numberOfLines={1}>{s.name}</Text>
                          <Text style={ss.workoutName} numberOfLines={1}>{w.title}</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color="#6B7280" />
                      </Pressable>
                    ))}
                  </View>
                ) : (
                  <View style={ss.emptyCard}>
                    <Ionicons name="calendar-outline" size={26} color="#8E8E93" />
                    <Text style={ss.emptyTitle}>Nenhum treino programado para hoje</Text>
                    <Text style={ss.emptyBody}>
                      Defina o dia da semana nos treinos para montar a agenda.
                    </Text>
                  </View>
                )}
              </View>
            </View>
          </View>
        </SafeAreaView>
      </Screen>

      <Pressable
        onPress={() => nav.navigate('Builder', {})}
        accessibilityRole="button"
        accessibilityLabel="Novo treino"
        style={({ pressed }) => [ss.fab, isDesktop && ss.fabDesktop, pressed && ss.fabPressed]}
      >
        <Ionicons name="add" size={26} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}

const ss = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0A0B0E' },
  safeArea: { flex: 1, backgroundColor: '#0A0B0E' },
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 90 },
  contentDesktop: {
    maxWidth: 1400,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: 32,
    paddingTop: 24,
    paddingBottom: 48,
  },
  pageTitle: {
    color: '#FFFFFF',
    fontFamily: F.disp,
    fontSize: 26,
    fontWeight: '700',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  logoMark: { width: 34, height: 22 },
  brandText: {
    color: '#E8112D',
    fontFamily: F.disp,
    fontSize: 18,
    fontWeight: '700',
  },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  bell: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  notificationBadge: {
    position: 'absolute', top: -4, right: -6,
    minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4,
    backgroundColor: '#E8112D', borderWidth: 2, borderColor: '#0A0B0E',
    alignItems: 'center', justifyContent: 'center',
  },
  notificationBadgeLabel: {
    color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 9, fontWeight: '700',
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#2A2B30',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: { width: 36, height: 36, borderRadius: 18 },
  avatarText: {
    color: '#FFFFFF',
    fontFamily: F.bodyB,
    fontSize: 13,
    fontWeight: '700',
  },
  date: {
    color: '#8E8E93',
    fontFamily: F.bodyB,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginTop: 24,
  },
  greeting: {
    color: '#FFFFFF',
    fontFamily: F.disp,
    fontSize: 28,
    fontWeight: '700',
    marginTop: 4,
  },
  greetingDesktop: { fontSize: 34, marginTop: 6 },
  summaryCard: {
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 16,
    padding: 20,
    marginTop: 24,
  },
  summaryBadge: {
    color: '#E8112D',
    fontFamily: F.bodyB,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  summaryTitle: {
    color: '#FFFFFF',
    fontFamily: F.disp,
    fontSize: 20,
    fontWeight: '700',
    marginTop: 12,
  },
  summarySubtitle: {
    color: '#8E8E93',
    fontFamily: F.body,
    fontSize: 14,
    marginTop: 4,
  },
  metricGrid: { flexDirection: 'row', gap: 12, marginTop: 24 },
  metricGridDesktop: { flexWrap: 'wrap', gap: 16, marginTop: 32 },
  metricCard: {
    flex: 1,
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 12,
    padding: 16,
  },
  metricCardDesktop: { minWidth: 200, padding: 22 },
  metricValueDesktop: { fontSize: 32 },
  metricLabelDesktop: { fontSize: 14, marginTop: 8 },
  columns: { flexDirection: 'row', gap: 24, alignItems: 'flex-start' },
  column: { flex: 1, minWidth: 0 },
  metricValue: {
    color: '#FFFFFF',
    fontFamily: F.disp,
    fontSize: 24,
    fontWeight: '700',
  },
  metricLabel: {
    color: '#8E8E93',
    fontFamily: F.body,
    fontSize: 12,
    marginTop: 6,
  },
  messageList: { gap: 10 },
  messageCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 12, padding: 14,
  },
  messageAvatar: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: '#2A2B30',
    alignItems: 'center', justifyContent: 'center',
  },
  messageAvatarImage: { width: 44, height: 44, borderRadius: 22 },
  messageAvatarText: {
    color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 14, fontWeight: '700',
  },
  messageBody: { flex: 1, minWidth: 0 },
  messageNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  messageName: {
    flex: 1, color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 15, fontWeight: '700',
  },
  messageUnreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#E8112D' },
  messagePreview: { color: '#8E8E93', fontFamily: F.body, fontSize: 13, marginTop: 3 },
  replyButton: {
    minHeight: 34, paddingHorizontal: 12, borderRadius: 17,
    backgroundColor: '#E8112D', alignItems: 'center', justifyContent: 'center',
  },
  replyLabel: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 12, fontWeight: '700' },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 32,
    marginBottom: 12,
  },
  sectionTitle: {
    color: '#FFFFFF',
    fontFamily: F.disp,
    fontSize: 18,
    fontWeight: '700',
  },
  sectionLink: {
    color: '#E8112D',
    fontFamily: F.bodyM,
    fontSize: 14,
  },
  agendaList: { gap: 12 },
  agendaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 12,
    padding: 16,
  },
  timeColumn: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  timeLine: { width: 2, height: 30, backgroundColor: '#E8112D', borderRadius: 1 },
  timeText: {
    color: '#E8112D',
    fontFamily: F.bodyB,
    fontSize: 14,
    fontWeight: '700',
    minWidth: 34,
  },
  agendaBody: { flex: 1, minWidth: 0 },
  studentName: {
    color: '#FFFFFF',
    fontFamily: F.bodyB,
    fontSize: 16,
    fontWeight: '700',
  },
  workoutName: {
    color: '#8E8E93',
    fontFamily: F.body,
    fontSize: 14,
    marginTop: 2,
  },
  emptyCard: {
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontFamily: F.bodyB,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 10,
    textAlign: 'center',
  },
  emptyBody: {
    color: '#8E8E93',
    fontFamily: F.body,
    fontSize: 12,
    marginTop: 6,
    textAlign: 'center',
  },
  fab: {
    position: 'absolute',
    bottom: 90,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#E8112D',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#E8112D',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 8,
  },
  fabPressed: { opacity: 0.88 },
  fabDesktop: { bottom: 32, right: 40 },
  pressed: { opacity: 0.82 },
});
