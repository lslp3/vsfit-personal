import React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { F } from '../../theme';
import { useBrandTheme } from '../../hooks/useBrandTheme';
import { Screen } from '../../components/ui';
import { Topbar } from '../../components/Topbar';
import {
  AgendaEntry,
  AttentionList,
  CoachChatCard,
  ConsistencyChart,
  ConsistencyDay,
  MetricCard,
  TodaySchedule,
  WEB,
} from '../../components/dashboard';
import { useApp, last7 } from '../../state/appStore';
import { Message, WORKOUT_DAYS } from '../../domain/types';
import { buildAttentionEntries } from '../../domain/attention';
import { isUnlimitedStudents, SUBSCRIPTION_LIMITS } from '../../domain/subscriptions';

const WEEK_SHORT = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
const MONTH_FULL = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];
const AGENDA_TIMES = ['14:00', '16:30', '18:00', '19:30'];

function fullDate() {
  const date = new Date();
  const weekday = date.toLocaleDateString('pt-BR', { weekday: 'long' });
  return `${weekday}, ${date.getDate()} de ${MONTH_FULL[date.getMonth()]} de ${date.getFullYear()}`.toUpperCase();
}

function dateKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function plural(count: number, singular: string, pluralForm: string) {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

export default function DashboardWeb() {
  const navigation = useNavigation<any>();
  const { width } = useWindowDimensions();
  const { coach, students, workouts, sessions, programs, messages, mode } = useApp();
  const { primary } = useBrandTheme();

  const activeStudents = students.filter((student) => student.status === 'ativo');
  const activeIds = new Set(activeStudents.map((student) => student.id));
  const active = activeStudents.length;
  const weekTotal = last7(sessions).reduce((total, day) => total + day.n, 0);

  const withAdherence = students.filter((student) => student.adherence != null);
  const adherence = withAdherence.length
    ? Math.round(
        withAdherence.reduce((total, student) => total + (student.adherence ?? 0), 0)
          / withAdherence.length,
      )
    : 0;

  const consistency = React.useMemo<ConsistencyDay[]>(() => {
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
          .filter((session) =>
            activeIds.has(session.studentId)
            && session.date >= startKey
            && session.date <= endKey)
          .map((session) => session.studentId),
      );
      return {
        label: WEEK_SHORT[end.getDay()],
        pct: active ? Math.round((trained.size / active) * 100) : 0,
        isToday: offset === 0,
      };
    });
  }, [students, sessions, active]);
  const consistencyAverage = Math.round(
    consistency.reduce((total, day) => total + day.pct, 0) / consistency.length,
  );

  const todayDayIndex = (new Date().getDay() + 6) % 7;
  const todayDayValue = WORKOUT_DAYS[todayDayIndex]?.value;
  const workoutsToday = activeStudents.flatMap((student) => {
    const workout = workouts.find(
      (item) => item.studentId === student.id && item.dayOfWeek === todayDayValue,
    );
    return workout ? [{ student, workout }] : [];
  });

  const agendaSource = workoutsToday.length
    ? workoutsToday
    : (() => {
        const seenStudents = new Set<string>();
        return activeStudents
          .flatMap((student) => workouts
            .filter((workout) => workout.studentId === student.id && !!workout.dayOfWeek)
            .map((workout) => {
              const dayIndex = WORKOUT_DAYS.findIndex((day) => day.value === workout.dayOfWeek);
              return { student, workout, offset: (dayIndex - todayDayIndex + 7) % 7 };
            }))
          .sort((a, b) => a.offset - b.offset)
          .filter(({ student }) => {
            if (seenStudents.has(student.id)) return false;
            seenStudents.add(student.id);
            return true;
          });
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
    ? `${plural(workoutsToday.length, 'aluno treina', 'alunos treinam')} hoje`
    : agendaEntries.length
      ? `${plural(agendaEntries.length, 'aluno na', 'alunos na')} sua agenda`
      : 'Nenhum treino na agenda';

  const studentsNeedingAttention = React.useMemo(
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
  const openStudentChat = (studentId: string) => navigation.navigate('ChatRoom', { studentId });
  const openMessages = () => navigation.navigate('Messages');

  const tier = coach.subscriptionTier ?? (mode === 'demo' ? 'pro' : 'free');
  const studentLimit = SUBSCRIPTION_LIMITS[tier];
  const limitHint = isUnlimitedStudents(studentLimit)
    ? 'Alunos ilimitados no seu plano'
    : `${students.length} de ${studentLimit} vagas ocupadas`;
  const firstName = coach.name.trim().split(/\s+/)[0];
  const twoColumns = width >= 1120;
  const metricsInRow = width >= 1280;

  return (
    <View style={styles.root}>
      <Screen pad={false}>
        <SafeAreaView style={styles.safeArea} edges={['top']}>
          <View style={[styles.content, { paddingHorizontal: width >= 768 ? 32 : 16 }]}>
            <Topbar current="Dashboard" />

            <View style={[styles.welcome, width >= 768 && styles.welcomeWide]}>
              <View style={styles.welcomeCopy}>
                <Text style={styles.date}>{fullDate()}</Text>
                <Text style={styles.greeting}>Vamos evoluir, {firstName}.</Text>
                <Text style={styles.subtitle}>Acompanhe seus alunos e organize o próximo passo.</Text>
              </View>
              <Pressable
                onPress={() => navigation.navigate('Builder', {})}
                accessibilityRole="button"
                accessibilityLabel="Novo treino"
                style={({ hovered, pressed }: any) => [
                  styles.newWorkout,
                  { backgroundColor: primary },
                  (hovered || pressed) && styles.newWorkoutHover,
                ]}
              >
                <Ionicons name="add" size={18} color="#FFFFFF" />
                <Text style={styles.newWorkoutText}>Novo treino</Text>
              </Pressable>
            </View>

            <View style={[styles.columns, !twoColumns && styles.columnsStack]}>
              <View style={[styles.mainColumn, !twoColumns && styles.columnFull]}>
                <TodaySchedule
                  entries={agendaEntries}
                  subtitle={scheduleSubtitle}
                  onOpen={(studentId) =>
                    navigation.navigate('StudentDetail', { studentId, tab: 'overview' })
                  }
                />
              </View>
              <View style={[styles.sideColumn, !twoColumns && styles.columnFull]}>
                <AttentionList
                  entries={studentsNeedingAttention.slice(0, 3)}
                  total={studentsNeedingAttention.length}
                  compact={!twoColumns}
                  onReview={(studentId) => navigation.navigate('StudentDetail', { studentId, tab: 'overview' })}
                />
              </View>
            </View>

            <View style={[styles.metrics, metricsInRow && styles.metricsSingleRow]}>
              <MetricCard
                label="Alunos ativos"
                value={String(active)}
                hint={limitHint}
                compact={width < 768}
                style={styles.metricCard}
              />
              <MetricCard
                label="Treinos / semana"
                value={String(weekTotal)}
                hint="Distribuídos na sua agenda"
                compact={width < 768}
                style={styles.metricCard}
              />
              <MetricCard
                label="Adesão média"
                value={`${adherence}%`}
                hint="Consistência dos seus alunos"
                tone="green"
                compact={width < 768}
                style={styles.metricCard}
              />
            </View>

            <View style={[styles.columns, styles.bottomColumns, !twoColumns && styles.columnsStack]}>
              <View style={[styles.mainColumn, !twoColumns && styles.columnFull]}>
                <ConsistencyChart days={consistency} average={consistencyAverage} />
              </View>
              <View style={[styles.sideColumn, !twoColumns && styles.columnFull]}>
                <CoachChatCard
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

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WEB.bg },
  safeArea: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 1400,
    alignSelf: 'center',
    paddingTop: 8,
    paddingBottom: 40,
  },
  welcome: { marginTop: 24, gap: 18 },
  welcomeWide: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 24,
    marginTop: 28,
  },
  welcomeCopy: { flex: 1, minWidth: 0 },
  date: {
    color: WEB.muted,
    fontFamily: F.bodyB,
    fontSize: 11,
    letterSpacing: 1.1,
  },
  greeting: {
    color: WEB.text,
    fontFamily: F.disp,
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '700',
    letterSpacing: -0.5,
    marginTop: 10,
  },
  subtitle: {
    color: WEB.muted,
    fontFamily: F.body,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  newWorkout: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 18,
    backgroundColor: WEB.red,
    borderRadius: 10,
  },
  newWorkoutHover: { backgroundColor: '#BE123C' },
  newWorkoutText: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 13 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 18 },
  metricsSingleRow: { flexWrap: 'nowrap' },
  metricCard: { flexBasis: '23%', flexGrow: 1, minWidth: 170 },
  columns: { flexDirection: 'row', alignItems: 'stretch', gap: 20, marginTop: 20 },
  columnsStack: { flexDirection: 'column' },
  mainColumn: { flexGrow: 1.65, flexBasis: 0, minWidth: 0 },
  sideColumn: { flexGrow: 1, flexBasis: 0, minWidth: 0 },
  columnFull: { width: '100%', flexGrow: 0, flexBasis: 'auto' },
  bottomColumns: { marginTop: 20 },
});
