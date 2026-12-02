import React from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { F, initials } from '../../theme';
import { useApp, last7 } from '../../state/appStore';
import { WORKOUT_DAYS } from '../../domain/types';
import { isUnlimitedStudents, SUBSCRIPTION_LIMITS } from '../../domain/subscriptions';
import { Screen } from '../../components/ui';
import { openModal } from '../../state/uiStore';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import {
  AgendaEntry,
  AttentionEntry,
  AttentionList,
  ConsistencyChart,
  MetricCard,
  NextStepsCard,
  TodaySchedule,
} from '../../components/dashboard';

const WEEK_FULL = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const WEEK_SHORT = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
const MONTH_FULL = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

/** Horários exibidos na agenda do dia (o treino guarda apenas o dia da semana). */
const AGENDA_TIMES = ['14:00', '16:30', '18:00', '19:30'];
/** Treinos sem atualização há N dias entram na fila de revisão. */
const REVIEW_STALE_DAYS = 5;

function fullDate() {
  const d = new Date();
  return `${WEEK_FULL[d.getDay()]}, ${d.getDate()} de ${MONTH_FULL[d.getMonth()]} de ${d.getFullYear()}`.toUpperCase();
}

function dateKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export default function Dashboard() {
  const nav = useNavigation<any>();
  const isDesktop = useIsDesktop();
  const { width } = useWindowDimensions();
  const { coach, students, workouts, sessions, messages, notificationSeenAt, mode } = useApp();
  const coachAvatarUri = useApp((s) => s.coachAvatarUri);
  const syncInbox = useApp((s) => s.syncInbox);
  const markSessionAlertsSeen = useApp((s) => s.markSessionAlertsSeen);

  const [query, setQuery] = React.useState('');
  const [searchFocused, setSearchFocused] = React.useState(false);
  const [metricsWidth, setMetricsWidth] = React.useState(0);

  // Tablet (768-1024) mantém as seções em 2 colunas; mobile (<768) empilha.
  const isWide = width >= 768;
  const metricColumns = width >= 1200 ? 4 : width >= 768 ? 2 : 1;
  const metricGap = 16;
  const metricWidth = metricsWidth > 0
    ? Math.floor((metricsWidth - metricGap * (metricColumns - 1)) / metricColumns)
    : undefined;
  const metricFallbackBasis = metricColumns === 4 ? '23%' : metricColumns === 2 ? '47%' : '100%';

  const activeStudents = students.filter((student) => student.status === 'ativo');
  const active = activeStudents.length;
  const weekTotal = last7(sessions).reduce((acc, day) => acc + day.n, 0);

  const withAdherence = students.filter((student) => student.adherence != null);
  const adherence = withAdherence.length
    ? Math.round(withAdherence.reduce((acc, student) => acc + (student.adherence ?? 0), 0) / withAdherence.length)
    : 0;

  // Consistência: % de alunos ativos que treinaram em algum momento da janela de 7 dias.
  const consistency = React.useMemo(() => {
    const activeIds = new Set(students.filter((student) => student.status === 'ativo').map((student) => student.id));
    const activeCount = activeIds.size;
    return Array.from({ length: 7 }, (_, index) => {
      const offset = 6 - index;
      const end = new Date();
      end.setDate(end.getDate() - offset);
      const start = new Date();
      start.setDate(start.getDate() - offset - 6);
      const startKey = dateKey(start);
      const endKey = dateKey(end);
      const trained = new Set(
        sessions
          .filter((session) => activeIds.has(session.studentId) && session.date >= startKey && session.date <= endKey)
          .map((session) => session.studentId),
      );
      return {
        label: WEEK_SHORT[end.getDay()],
        pct: activeCount ? Math.round((trained.size / activeCount) * 100) : 0,
        isToday: offset === 0,
      };
    });
  }, [students, sessions]);
  const consistencyAverage = Math.round(consistency.reduce((acc, day) => acc + day.pct, 0) / consistency.length);

  // Agenda de hoje. Sem treinos programados para hoje, mostra os próximos da semana.
  const todayDayIndex = (new Date().getDay() + 6) % 7;
  const todayDayValue = WORKOUT_DAYS[todayDayIndex]?.value;
  const workoutsToday = activeStudents.flatMap((student) => {
    const workout = workouts.find((item) => item.studentId === student.id && item.dayOfWeek === todayDayValue);
    return workout ? [{ student, workout }] : [];
  });

  const agendaSource = workoutsToday.length
    ? workoutsToday
    : (() => {
        const seen = new Set<string>();
        return activeStudents
          .flatMap((student) => workouts
            .filter((item) => item.studentId === student.id && !!item.dayOfWeek)
            .map((workout) => {
              const dayIndex = WORKOUT_DAYS.findIndex((day) => day.value === workout.dayOfWeek);
              return { student, workout, offset: ((dayIndex - todayDayIndex) + 7) % 7 };
            }))
          .sort((a, b) => a.offset - b.offset)
          .filter((item) => {
            if (seen.has(item.student.id)) return false;
            seen.add(item.student.id);
            return true;
          })
          .map(({ student, workout }) => ({ student, workout }));
      })();

  const agendaEntries: AgendaEntry[] = agendaSource.slice(0, 3).map(({ student, workout }, index) => ({
    id: `${student.id}-${workout.id}`,
    studentId: student.id,
    workoutId: workout.id,
    time: AGENDA_TIMES[index] ?? '19:30',
    name: student.name,
    workout: workout.title,
  }));

  const scheduleSubtitle = workoutsToday.length
    ? `${workoutsToday.length} ${workoutsToday.length === 1 ? 'aluno treina' : 'alunos treinam'} hoje`
    : agendaEntries.length
      ? `${agendaEntries.length} ${agendaEntries.length === 1 ? 'aluno na' : 'alunos na'} sua agenda`
      : 'Nenhum treino na agenda';

  // Fila de revisão: treinos ativos sem atualização recente.
  const pendingReviews: AttentionEntry[] = activeStudents
    .flatMap((student) => workouts
      .filter((workout) => workout.studentId === student.id)
      .map((workout) => ({ student, workout })))
    .filter(({ workout }) => Date.now() - workout.updatedAt >= REVIEW_STALE_DAYS * 864e5)
    .sort((a, b) => a.workout.updatedAt - b.workout.updatedAt)
    .map(({ student, workout }) => {
      const days = Math.max(1, Math.round((Date.now() - workout.updatedAt) / 864e5));
      return {
        id: workout.id,
        workoutId: workout.id,
        title: workout.title,
        meta: `${student.name} · Atualizado há ${days} ${days === 1 ? 'dia' : 'dias'}`,
      };
    });

  const tier = coach.subscriptionTier ?? (mode === 'demo' ? 'pro' : 'free');
  const studentLimit = SUBSCRIPTION_LIMITS[tier];
  const limitHint = isUnlimitedStudents(studentLimit)
    ? 'Alunos ilimitados no seu plano'
    : `${active} de ${studentLimit} vagas no seu plano`;
  const planLabel = tier === 'premium' ? 'PREMIUM' : tier === 'pro' ? 'PRO' : 'FREE';

  const firstName = coach.name.trim().split(/\s+/)[0];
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

  return (
    <View style={ss.root}>
      <Screen pad={false}>
        <SafeAreaView style={ss.safeArea} edges={['top']}>
          <View style={[ss.content, isDesktop && ss.contentDesktop]}>
            {/* 1. Barra superior */}
            <View style={[ss.topbar, isWide ? ss.topbarWide : ss.topbarMobile]}>
              <View style={ss.breadcrumb}>
                <Text style={ss.crumbMuted}>Workspace</Text>
                <Text style={ss.crumbSeparator}>/</Text>
                <Text style={ss.crumbActive}>Dashboard</Text>
              </View>

              <View style={ss.topbarActions}>
                <View style={[ss.search, searchFocused && ss.searchFocused, !isWide && ss.searchMobile]}>
                  <Ionicons name="search-outline" size={16} color="#6B7280" />
                  <TextInput
                    value={query}
                    onChangeText={setQuery}
                    onFocus={() => setSearchFocused(true)}
                    onBlur={() => setSearchFocused(false)}
                    placeholder="Buscar no workspace"
                    placeholderTextColor="#6B7280"
                    style={ss.searchInput}
                    accessibilityLabel="Buscar no workspace"
                  />
                </View>

                <View style={ss.topbarIcons}>
                  <Pressable
                    onPress={openNotifications}
                    accessibilityRole="button"
                    accessibilityLabel={notificationCount ? `Notificações, ${notificationCount} novas` : 'Notificações'}
                    style={({ pressed, hovered }: any) => [ss.iconButton, (pressed || hovered) && ss.iconButtonHover]}
                  >
                    <Ionicons name="notifications-outline" size={20} color="#9CA3AF" />
                    {!!notificationCount && (
                      <View style={ss.notificationBadge}>
                        <Text style={ss.notificationBadgeLabel}>
                          {notificationCount > 99 ? '99+' : notificationCount}
                        </Text>
                      </View>
                    )}
                  </Pressable>

                  <View style={ss.proBadge}>
                    <Text style={ss.proLabel}>{planLabel}</Text>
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

            {/* 2. Boas-vindas */}
            <View style={[ss.welcome, isWide && ss.welcomeWide]}>
              <View style={ss.welcomeCopy}>
                <Text style={ss.date}>{fullDate()}</Text>
                <Text style={[ss.greeting, isDesktop && ss.greetingDesktop]}>Vamos evoluir, {firstName}.</Text>
                <Text style={ss.welcomeSub}>Acompanhe seus alunos e organize o próximo passo.</Text>
              </View>

              <Pressable
                onPress={() => nav.navigate('Builder', {})}
                accessibilityRole="button"
                accessibilityLabel="Novo treino"
                style={({ pressed, hovered }: any) => [ss.newWorkout, (pressed || hovered) && ss.newWorkoutHover]}
              >
                <Ionicons name="add" size={18} color="#FFFFFF" />
                <Text style={ss.newWorkoutLabel}>Novo treino</Text>
              </Pressable>
            </View>

            {/* 3. Métricas */}
            <View
              style={ss.metrics}
              onLayout={(event) => setMetricsWidth(event.nativeEvent.layout.width)}
            >
              <MetricCard
                label="Alunos ativos"
                value={String(active).padStart(2, '0')}
                hint={limitHint}
                style={metricWidth ? { width: metricWidth, flexGrow: 0 } : { flexBasis: metricFallbackBasis, flexGrow: 1 }}
              />
              <MetricCard
                label="Treinos / semana"
                value={String(weekTotal).padStart(2, '0')}
                hint="Distribuídos na sua agenda"
                style={metricWidth ? { width: metricWidth, flexGrow: 0 } : { flexBasis: metricFallbackBasis, flexGrow: 1 }}
              />
              <MetricCard
                label="Adesão média"
                value={`${adherence}%`}
                hint="Consistência dos seus alunos"
                tone="green"
                style={metricWidth ? { width: metricWidth, flexGrow: 0 } : { flexBasis: metricFallbackBasis, flexGrow: 1 }}
              />
              <MetricCard
                label="Revisões pendentes"
                value={String(pendingReviews.length).padStart(2, '0')}
                hint="Treinos precisam da sua atenção"
                tone="red"
                style={metricWidth ? { width: metricWidth, flexGrow: 0 } : { flexBasis: metricFallbackBasis, flexGrow: 1 }}
              />
            </View>

            {/* 4. Meio: consistência + agenda do dia */}
            <View style={[ss.columns, !isWide && ss.columnsStack]}>
              <View style={[ss.mainColumn, !isWide && ss.columnFull]}>
                <ConsistencyChart
                  days={consistency}
                  average={consistencyAverage}
                  compact={!isWide}
                />
              </View>
              <View style={[ss.sideColumn, !isWide && ss.columnFull]}>
                <TodaySchedule
                  entries={agendaEntries}
                  subtitle={scheduleSubtitle}
                  compact={!isWide}
                  onOpen={(studentId) => nav.navigate('StudentDetail', { studentId, tab: 'overview' })}
                />
              </View>
            </View>

            {/* 5. Inferior: revisões + próximos passos */}
            <View style={[ss.columns, ss.columnsBottom, !isWide && ss.columnsStack]}>
              <View style={[ss.mainColumn, !isWide && ss.columnFull]}>
                <AttentionList
                  entries={pendingReviews.slice(0, 3)}
                  total={pendingReviews.length}
                  compact={!isWide}
                  onReview={(workoutId) => nav.navigate('Builder', { id: workoutId })}
                />
              </View>
              <View style={[ss.sideColumn, !isWide && ss.columnFull]}>
                <NextStepsCard
                  compact={!isWide}
                  onInvite={() => openModal({ type: 'studentForm' })}
                  onAgenda={() => nav.navigate('Agenda')}
                />
              </View>
            </View>
          </View>
        </SafeAreaView>
      </Screen>
    </View>
  );
}

const ss = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0A0B0E' },
  safeArea: { flex: 1, backgroundColor: '#0A0B0E' },
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 40 },
  contentDesktop: { paddingHorizontal: 32, paddingTop: 12, paddingBottom: 48 },

  /* Barra superior -------------------------------------------------------- */
  topbar: { borderBottomWidth: 1, borderBottomColor: '#1E2128', paddingBottom: 16, gap: 14 },
  topbarWide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 64,
    gap: 24,
  },
  topbarMobile: { flexDirection: 'column', alignItems: 'stretch' },
  breadcrumb: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
  crumbMuted: { color: '#6B7280', fontFamily: F.body, fontSize: 12.5 },
  crumbSeparator: { color: '#4B5563', fontFamily: F.body, fontSize: 12.5 },
  crumbActive: { color: '#9CA3AF', fontFamily: F.bodyM, fontSize: 12.5 },
  topbarActions: {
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
    borderColor: '#1E2128',
    backgroundColor: '#13151A',
  },
  searchMobile: { flex: 1, width: 'auto', minWidth: 0 },
  searchFocused: { borderColor: 'rgba(225, 29, 72, 0.55)' },
  searchInput: {
    flex: 1,
    minWidth: 0,
    color: '#FFFFFF',
    fontFamily: F.body,
    // Web: 16px evita o zoom automatico do iOS ao focar o campo.
    fontSize: Platform.select({ web: 16, default: 14 }),
    paddingVertical: 0,
    ...Platform.select({ web: { outlineStyle: 'none' } as any, default: {} }),
  },
  topbarIcons: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 0 },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  iconButtonHover: { backgroundColor: 'rgba(255, 255, 255, 0.04)', borderColor: '#1E2128' },
  notificationBadge: {
    position: 'absolute',
    top: 1,
    right: 1,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    backgroundColor: '#E11D48',
    borderWidth: 2,
    borderColor: '#0A0B0E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificationBadgeLabel: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 8.5, fontWeight: '700' },
  proBadge: {
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 6,
    backgroundColor: 'rgba(225, 29, 72, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(225, 29, 72, 0.38)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  proLabel: { color: '#FB7185', fontFamily: F.bodyB, fontSize: 9.5, letterSpacing: 1 },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#1E2128',
    borderWidth: 1,
    borderColor: '#2A2B30',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: { width: 34, height: 34, borderRadius: 17 },
  avatarText: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 12, fontWeight: '700' },

  /* Boas-vindas ----------------------------------------------------------- */
  welcome: { marginTop: 24, gap: 18 },
  welcomeWide: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 24, marginTop: 28 },
  welcomeCopy: { flex: 1, minWidth: 0 },
  date: {
    color: '#9CA3AF',
    fontFamily: F.bodyB,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  greeting: {
    color: '#FFFFFF',
    fontFamily: F.disp,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '700',
    letterSpacing: -0.4,
    marginTop: 8,
  },
  greetingDesktop: { fontSize: 34, lineHeight: 40, marginTop: 10 },
  welcomeSub: {
    color: '#9CA3AF',
    fontFamily: F.body,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  newWorkout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 10,
    backgroundColor: '#E11D48',
  },
  newWorkoutHover: { backgroundColor: '#BE123C' },
  newWorkoutLabel: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 13.5 },

  /* Métricas -------------------------------------------------------------- */
  metrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    marginTop: 24,
  },

  /* Colunas --------------------------------------------------------------- */
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 20, marginTop: 20 },
  columnsBottom: { marginTop: 20 },
  columnsStack: { flexDirection: 'column', alignItems: 'stretch' },
  mainColumn: { flexGrow: 65, flexBasis: 0, minWidth: 0 },
  sideColumn: { flexGrow: 35, flexBasis: 0, minWidth: 0 },
  columnFull: { flexGrow: 0, flexBasis: 'auto', width: '100%' },
});
