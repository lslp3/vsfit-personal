import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { F } from '../../theme';
import { useBrandTheme } from '../../hooks/useBrandTheme';
import { useApp, last7 } from '../../state/appStore';
import { Message, WORKOUT_DAYS } from '../../domain/types';
import { buildAttentionEntries, type AttentionEntry } from '../../domain/attention';
import { Screen } from '../../components/ui';
import { LinearGradient } from '../../components/LinearGradient';
import { RightAlignedCoverImage } from '../../components/RightAlignedCoverImage';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { Topbar } from '../../components/Topbar';
import {
  AgendaEntry,
  AttentionList,
  CoachChatCard,
  ConsistencyChart,
  MetricCard,
  TodaySchedule,
} from '../../components/dashboard';

const WEEK_FULL = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const WEEK_SHORT = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
const MONTH_FULL = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];
const PERSONAL_BANNER = require('../../../assets/images/banner/banner-personal.png');

/** Horários exibidos na agenda do dia (o treino guarda apenas o dia da semana). */
const AGENDA_TIMES = ['14:00', '16:30', '18:00', '19:30'];

function fullDate() {
  const d = new Date();
  return `${WEEK_FULL[d.getDay()]}, ${d.getDate()} de ${MONTH_FULL[d.getMonth()]} de ${d.getFullYear()}`.toUpperCase();
}

function greetingForHour(hour: number) {
  if (hour < 5 || hour >= 18) return 'Boa noite';
  if (hour < 12) return 'Bom dia';
  return 'Boa tarde';
}

function dateKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function AndroidTodaySchedule({
  entries, subtitle, onOpen,
}: {
  entries: AgendaEntry[];
  subtitle: string;
  onOpen: (studentId: string) => void;
}) {
  const { primary } = useBrandTheme();
  return (
    <View style={ss.nativeCard}>
      <Text style={[ss.scheduleKicker, { color: primary }]}>SEU DIA EM MOVIMENTO</Text>
      <Text style={ss.nativeCardTitle}>Seu dia em movimento</Text>
      <Text style={ss.nativeCardSub}>{subtitle}</Text>
      <View style={ss.scheduleRows}>
        {entries.map((entry) => (
          <Pressable
            key={entry.id}
            onPress={() => onOpen(entry.studentId)}
            accessibilityRole="button"
            accessibilityLabel={`Abrir ${entry.name}`}
            style={({ pressed }) => [ss.scheduleRow, pressed && ss.rowPressed]}
          >
            <Text style={[ss.scheduleTime, { color: primary }]}>{entry.time}</Text>
            <View style={ss.scheduleCopy}>
              <Text style={ss.scheduleName} numberOfLines={1}>{entry.name}</Text>
              <Text style={ss.scheduleWorkout} numberOfLines={1}>{entry.workout}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color="#6B7280" />
          </Pressable>
        ))}
        {!entries.length && (
          <View style={ss.nativeEmpty}>
            <Ionicons name="calendar-outline" size={22} color="#6B7280" />
            <Text style={ss.nativeEmptyText}>Nenhum treino na agenda de hoje.</Text>
          </View>
        )}
      </View>
    </View>
  );
}

function AndroidAttentionList({
  entries, total, onReview,
}: {
  entries: AttentionEntry[];
  total: number;
  onReview: (studentId: string) => void;
}) {
  const { primary } = useBrandTheme();
  return (
    <View style={ss.nativeCard}>
      <View style={ss.nativeAttentionHead}>
        <Text style={ss.nativeAttentionTitle}>Precisando da sua atenção</Text>
        {total > 0 && (
          <View style={ss.revisionBadge}>
            <Text style={ss.revisionBadgeText}>{total} {total === 1 ? 'revisão' : 'revisões'}</Text>
          </View>
        )}
      </View>
      <View style={ss.attentionRows}>
        {entries.map((entry, index) => (
          <Pressable
            key={entry.id}
            onPress={() => onReview(entry.studentId)}
            accessibilityRole="button"
            accessibilityLabel={`Ver ${entry.studentName}: ${entry.meta}`}
            style={({ pressed }) => [ss.nativeAttentionRow, pressed && ss.rowPressed]}
          >
            <Text style={ss.attentionIndex}>{String(index + 1).padStart(2, '0')}</Text>
            <View style={ss.attentionCopy}>
              <Text style={ss.attentionStudent} numberOfLines={1}>{entry.studentName}</Text>
              <Text style={ss.attentionMeta} numberOfLines={1}>{entry.meta}</Text>
            </View>
            <Text style={[ss.attentionAction, { color: primary }]}>Ver aluno →</Text>
          </Pressable>
        ))}
        {!entries.length && (
          <View style={ss.nativeEmpty}>
            <Text style={ss.nativeEmptyText}>Nenhum treino previsto ficou pendente nos últimos 7 dias.</Text>
          </View>
        )}
      </View>
    </View>
  );
}

function AndroidConsistencyBars({
  days, average,
}: {
  days: { label: string; pct: number; isToday: boolean }[];
  average: number;
}) {
  const { primary } = useBrandTheme();
  return (
    <View style={ss.nativeCard}>
      <View style={ss.chartHead}>
        <View style={ss.chartHeadCopy}>
          <Text style={ss.nativeCardTitle}>Consistência que vira resultado</Text>
          <Text style={ss.nativeCardSub}>Adesão média dos alunos · semana atual</Text>
        </View>
        <View>
          <Text style={ss.chartAverage}>{average}%</Text>
          <Text style={ss.chartAverageLabel}>média no período</Text>
        </View>
      </View>
      <View style={ss.barsRow}>
        {days.map((day, index) => {
          const pct = Math.max(0, Math.min(100, day.pct));
          const height = Math.max(6, Math.round((pct / 100) * 74));
          return (
            <View
              key={`${day.label}-${index}`}
              style={ss.barColumn}
              accessibilityLabel={`${day.label}: ${pct}%`}
            >
              <View style={ss.barTrack}>
                <View style={[ss.barFill, { height }, day.isToday && { backgroundColor: primary }]} />
              </View>
              <Text style={ss.barPct}>{pct}%</Text>
              <Text style={[ss.barLabel, day.isToday && { color: primary }]} numberOfLines={1}>
                {day.label}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

export default function Dashboard() {
  const nav = useNavigation<any>();
  const isDesktop = useIsDesktop();
  const { width } = useWindowDimensions();
  const { coach, students, workouts, sessions, programs, messages } = useApp();
  const { primary } = useBrandTheme();

  // Tablet (768-1024) mantém as seções em 2 colunas; mobile (<768) empilha.
  const isWide = width >= 768;

  const activeStudents = students.filter((student) => student.status === 'ativo');
  const active = activeStudents.length;
  const weekTotal = last7(sessions).reduce((acc, day) => acc + day.n, 0);

  const withAdherence = students.filter((student) => student.adherence != null);
  const adherence = withAdherence.length
    ? Math.round(withAdherence.reduce((acc, student) => acc + (student.adherence ?? 0), 0) / withAdherence.length)
    : 0;

  // Consistência: % de alunos ativos que treinaram em cada dia da semana atual.
  const consistency = React.useMemo(() => {
    const activeIds = new Set(students.filter((student) => student.status === 'ativo').map((student) => student.id));
    const activeCount = activeIds.size;
    const today = new Date();
    const todayDay = today.getDay();
    const startOfWeek = new Date(today);
    startOfWeek.setDate(today.getDate() - todayDay);

    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(startOfWeek);
      date.setDate(startOfWeek.getDate() + index);
      const key = dateKey(date);
      const trained = new Set(
        sessions
          .filter((session) => activeIds.has(session.studentId) && session.date === key)
          .map((session) => session.studentId),
      );
      return {
        label: WEEK_SHORT[index],
        pct: activeCount ? Math.round((trained.size / activeCount) * 100) : 0,
        isToday: index === todayDay,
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

  const pendingReviews = React.useMemo(
    () => buildAttentionEntries(students, workouts, sessions, programs),
    [students, workouts, sessions, programs],
  );
  const latestChatMessage = React.useMemo(
    () => messages.reduce<Message | undefined>(
      (latest, message) => !latest || message.ts > latest.ts ? message : latest,
      undefined,
    ),
    [messages],
  );
  const chatStudent = students.find((student) => student.id === latestChatMessage?.studentId) ?? students[0] ?? null;
  const chatMessage = latestChatMessage?.studentId === chatStudent?.id ? latestChatMessage : undefined;
  const unreadChatCount = messages.filter((message) => message.senderRole === 'student' && !message.readAt).length;
  const openStudentChat = (studentId: string) => nav.navigate('ChatRoom', { studentId });
  const openMessages = () => nav.navigate('Messages');

  const firstName = coach.name.trim().split(/\s+/)[0];
  const greeting = greetingForHour(new Date().getHours());
  const isAndroid = Platform.OS === 'android';
  const compactMetrics = isAndroid || !isWide;
  const stackPriorities = isAndroid || !isWide;
  const metricCardStyle = compactMetrics ? ss.metricSingleRow : { flexBasis: '48%' as const, flexGrow: 1 };
  const metrics = (
    <View style={[
      ss.metrics,
      compactMetrics && ss.metricsSingleRow,
      stackPriorities && ss.metricsStacked,
      isAndroid && ss.metricsAndroid,
    ]}>
      <MetricCard
        label="Alunos ativos"
        value={String(active)}
        compact={compactMetrics}
        centered
        dense={compactMetrics}
        style={metricCardStyle}
      />
      <MetricCard
        label="Treinos / semana"
        value={String(weekTotal)}
        compact={compactMetrics}
        centered
        dense={compactMetrics}
        style={metricCardStyle}
      />
      <MetricCard
        label="Adesão média"
        value={`${adherence}%`}
        tone="green"
        compact={compactMetrics}
        centered
        dense={compactMetrics}
        style={metricCardStyle}
      />
      <MetricCard
        label="Revisões pendentes"
        value={String(pendingReviews.length)}
        tone="red"
        compact={compactMetrics}
        centered
        dense={compactMetrics}
        style={metricCardStyle}
      />
    </View>
  );

  const renderNewWorkoutButton = (inline: boolean) => (
    <Pressable
      onPress={() => nav.navigate('Builder', {})}
      accessibilityRole="button"
      accessibilityLabel="Novo treino"
      style={({ pressed, hovered }: any) => [
        ss.newWorkout,
        { backgroundColor: primary },
        isAndroid && (inline ? ss.newWorkoutAndroidInline : ss.newWorkoutAndroidBelow),
        (pressed || hovered) && ss.newWorkoutHover,
      ]}
    >
      {isAndroid ? (
        <Text style={ss.newWorkoutAndroidLabel}>+ Novo treino</Text>
      ) : (
        <>
          <Ionicons name="add" size={18} color="#FFFFFF" />
          <Text style={ss.newWorkoutLabel}>Novo treino</Text>
        </>
      )}
    </Pressable>
  );
  const inlineWorkoutButton = isAndroid && width >= 480;

  return (
    <View style={ss.root}>
      <Screen pad={false}>
        <SafeAreaView style={ss.safeArea} edges={['top']}>
          <View style={[ss.content, isDesktop && ss.contentDesktop]}>
            {/* 1. Barra superior */}
            <Topbar current="Dashboard" />

            {/* 2. Boas-vindas */}
            <View style={[
              ss.welcome,
              (isAndroid || !isWide) && ss.welcomeMobile,
              isWide && ss.welcomeWide,
            ]}>
              <RightAlignedCoverImage source={PERSONAL_BANNER} sourceAspectRatio={8 / 3} />
              <LinearGradient
                colors={['rgba(10,11,14,0.62)', 'rgba(10,11,14,0.38)', 'rgba(10,11,14,0.16)']}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={StyleSheet.absoluteFill}
              />
              <View style={[ss.welcomeCopy, isAndroid && ss.welcomeCopyAndroid]}>
                {isAndroid ? (
                  <View style={ss.welcomeHeader}>
                    <Text style={[ss.date, ss.dateInline]} numberOfLines={1}>{fullDate()}</Text>
                    {inlineWorkoutButton && renderNewWorkoutButton(true)}
                  </View>
                ) : (
                  <Text style={ss.date}>{fullDate()}</Text>
                )}
                <Text style={[ss.greeting, isDesktop && ss.greetingDesktop]}>{greeting}, {firstName}! 👋</Text>
                {isAndroid && !inlineWorkoutButton ? (
                  <View style={ss.welcomeSubRow}>
                    <Text style={[ss.welcomeSub, ss.welcomeSubInRow]}>
                      Acompanhe seus alunos e organize o próximo passo.
                    </Text>
                    {renderNewWorkoutButton(false)}
                  </View>
                ) : (
                  <Text style={ss.welcomeSub}>Acompanhe seus alunos e organize o próximo passo.</Text>
                )}
              </View>

              {!isAndroid && renderNewWorkoutButton(false)}
            </View>

            {/* 3. Prioridades: agenda e revisões */}
            <View style={[
              ss.columns,
              stackPriorities && ss.columnsStack,
              isAndroid && ss.columnsAndroidStack,
            ]}>
              <View style={[ss.mainColumn, stackPriorities && ss.columnFull]}>
                {isAndroid ? (
                  <AndroidTodaySchedule
                    entries={agendaEntries}
                    subtitle={scheduleSubtitle}
                    onOpen={(studentId) => nav.navigate('StudentDetail', { studentId, tab: 'overview' })}
                  />
                ) : (
                  <TodaySchedule
                    entries={agendaEntries}
                    subtitle={scheduleSubtitle}
                    compact={!isWide}
                    onOpen={(studentId) => nav.navigate('StudentDetail', { studentId, tab: 'overview' })}
                  />
                )}
              </View>
              {stackPriorities && metrics}
              <View style={[ss.sideColumn, stackPriorities && ss.columnFull]}>
                {isAndroid ? (
                  <AndroidAttentionList
                    entries={pendingReviews.slice(0, 3)}
                    total={pendingReviews.length}
                    onReview={(studentId) => nav.navigate('StudentDetail', { studentId, tab: 'overview' })}
                  />
                ) : (
                  <AttentionList
                    entries={pendingReviews.slice(0, 3)}
                    total={pendingReviews.length}
                    compact={stackPriorities}
                    dense={!isWide}
                    hideEmptyIcon={!isWide}
                    onReview={(studentId) => nav.navigate('StudentDetail', { studentId, tab: 'overview' })}
                  />
                )}
              </View>
            </View>

            {/* 4. Resumo da base */}
            {!stackPriorities && metrics}

            {/* 5. Consistência e atalhos */}
            <View style={[ss.columns, ss.columnsBottom, (isAndroid || !isWide) && ss.columnsStack]}>
              <View style={[ss.mainColumn, (isAndroid || !isWide) && ss.columnFull]}>
                {isAndroid ? (
                  <AndroidConsistencyBars days={consistency} average={consistencyAverage} />
                ) : (
                  <ConsistencyChart
                    days={consistency}
                    average={consistencyAverage}
                    compact={!isWide}
                  />
                )}
              </View>
              <View style={[ss.sideColumn, (isAndroid || !isWide) && ss.columnFull]}>
                <CoachChatCard
                  compact={!isWide}
                  student={chatStudent}
                  latestMessage={chatMessage}
                  unreadCount={unreadChatCount}
                  onOpenStudent={openStudentChat}
                  onOpenMessages={openMessages}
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
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: Platform.select({ android: 100, default: 96 }) },
  contentDesktop: { paddingHorizontal: 32, paddingTop: 12, paddingBottom: 48 },

  /* Boas-vindas ----------------------------------------------------------- */
  welcome: {
    marginTop: 24, gap: 18, padding: 18, borderRadius: 18,
    overflow: 'hidden', backgroundColor: '#141519',
  },
  welcomeMobile: { minHeight: Platform.OS === 'android' ? 138 : 180 },
  welcomeWide: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 24, marginTop: 28 },
  welcomeCopy: { flex: 1, minWidth: 0 },
  welcomeCopyAndroid: { width: '100%' },
  welcomeHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 0 },
  dateInline: { flex: 1, minWidth: 0 },
  date: {
    color: '#9CA3AF',
    fontFamily: F.bodyB,
    fontSize: Platform.select({ android: 12, default: 11 }),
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
  welcomeSubRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  welcomeSubInRow: { flex: 1, minWidth: 0, marginTop: 0 },
  newWorkout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 20,
    backgroundColor: '#E11D48',
  },
  newWorkoutAndroidInline: { height: 40, paddingHorizontal: 16, alignSelf: 'auto' },
  newWorkoutAndroidBelow: { height: 40, paddingHorizontal: 14, alignSelf: 'center' },
  newWorkoutHover: { opacity: 0.78 },
  newWorkoutLabel: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 13.5 },
  newWorkoutAndroidLabel: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 13 },

  /* Métricas -------------------------------------------------------------- */
  metrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 24,
  },
  metricsSingleRow: { flexWrap: 'nowrap', gap: 6 },
  metricsStacked: { marginTop: 0 },
  metricsAndroid: { marginTop: 0 },
  metricSingleRow: { flexBasis: 0, flexGrow: 1, minWidth: 0 },

  /* Colunas --------------------------------------------------------------- */
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 20, marginTop: 20 },
  columnsAndroidStack: { gap: 12 },
  columnsBottom: { marginTop: 20 },
  columnsStack: { flexDirection: 'column', alignItems: 'stretch' },
  mainColumn: { flexGrow: 65, flexBasis: 0, minWidth: 0 },
  sideColumn: { flexGrow: 35, flexBasis: 0, minWidth: 0 },
  columnFull: { flexGrow: 0, flexBasis: 'auto', width: '100%' },

  scheduleKicker: {
    color: '#E11D48',
    fontFamily: F.bodyB,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.1,
    marginBottom: 8,
  },
  nativeCard: { backgroundColor: '#13151A', borderWidth: 1, borderColor: '#1E2128', borderRadius: 14, padding: 14 },
  nativeCardTitle: { color: '#FFFFFF', fontFamily: F.disp, fontSize: 17, fontWeight: '700' },
  nativeCardSub: { color: '#9CA3AF', fontFamily: F.body, fontSize: 12.5, lineHeight: 18, marginTop: 4 },
  scheduleRows: { marginTop: 8 },
  scheduleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  scheduleTime: { width: 42, color: '#E11D48', fontFamily: F.bodyS, fontSize: 13 },
  scheduleCopy: { flex: 1, minWidth: 0 },
  scheduleName: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 14 },
  scheduleWorkout: { color: '#9CA3AF', fontFamily: F.body, fontSize: 12.5, marginTop: 1 },
  nativeAttentionHead: { alignItems: 'center', gap: 8 },
  nativeAttentionTitle: { color: '#FFFFFF', fontFamily: F.disp, fontSize: 17, fontWeight: '700', textAlign: 'center' },
  revisionBadge: { backgroundColor: 'rgba(225,29,72,0.14)', borderWidth: 1, borderColor: 'rgba(225,29,72,0.38)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  revisionBadgeText: { color: '#FB7185', fontFamily: F.bodyS, fontSize: 11 },
  attentionRows: { marginTop: 8 },
  nativeAttentionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#1E2128' },
  attentionIndex: { color: '#6B7280', fontFamily: F.bodyS, fontSize: 12, minWidth: 20 },
  attentionCopy: { flex: 1, minWidth: 0 },
  attentionStudent: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 14 },
  attentionMeta: { color: '#9CA3AF', fontFamily: F.body, fontSize: 12, marginTop: 3 },
  attentionAction: { color: '#E11D48', fontFamily: F.bodyS, fontSize: 12.5 },
  rowPressed: { backgroundColor: 'rgba(255,255,255,0.04)' },
  nativeEmpty: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 18 },
  nativeEmptyText: { color: '#9CA3AF', fontFamily: F.body, fontSize: 12, textAlign: 'center', flexShrink: 1 },
  chartHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  chartHeadCopy: { flex: 1, minWidth: 0 },
  chartAverage: { color: '#FFFFFF', fontFamily: F.disp, fontSize: 26, fontWeight: '700' },
  chartAverageLabel: { color: '#6B7280', fontFamily: F.body, fontSize: 11, marginTop: 2 },
  barsRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 6, marginTop: 18 },
  barColumn: { flex: 1, minWidth: 0, alignItems: 'center' },
  barTrack: { height: 74, width: '100%', maxWidth: 16, justifyContent: 'flex-end', overflow: 'hidden', borderRadius: 6 },
  barFill: { width: '100%', borderRadius: 6, backgroundColor: '#262A33' },
  barToday: { backgroundColor: '#E11D48' },
  barPct: { color: '#9CA3AF', fontFamily: F.bodyS, fontSize: 10, marginTop: 5 },
  barLabel: { color: '#6B7280', fontFamily: F.bodyS, fontSize: 9.5, marginTop: 3, textAlign: 'center' },
  barLabelToday: { color: '#E11D48' },
});
