import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { F, S } from '../../theme';
import { useApp } from '../../state/appStore';
import { dKey, todayKey } from '../../domain/library';
import { WorkoutDay } from '../../domain/types';
import { Screen } from '../../components/ui';
import { Topbar } from '../../components/Topbar';

type ViewMode = 'month' | 'week';

const MONTHS = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];
const WEEK_LETTERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const WEEK_SHORT = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
const DAY_VALUES: WorkoutDay[] = [
  'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday',
];

const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
const monthTitle = (date: Date) => `${capitalize(MONTHS[date.getMonth()])} ${date.getFullYear()}`;

function weekRange(start: Date, end: Date) {
  if (start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth()) {
    return `${start.getDate()}-${end.getDate()} de ${MONTHS[start.getMonth()]} de ${end.getFullYear()}`;
  }
  if (start.getFullYear() === end.getFullYear()) {
    return `${start.getDate()} de ${MONTHS[start.getMonth()]} - ${end.getDate()} de ${MONTHS[end.getMonth()]} de ${end.getFullYear()}`;
  }
  return `${start.getDate()} de ${MONTHS[start.getMonth()]} de ${start.getFullYear()} - ${end.getDate()} de ${MONTHS[end.getMonth()]} de ${end.getFullYear()}`;
}

function startOfWeek(date: Date) {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  result.setDate(result.getDate() - ((result.getDay() + 6) % 7));
  return result;
}

export default function Agenda() {
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { students, workouts, sessions } = useApp();

  const today = React.useMemo(() => new Date(), []);
  const [view, setView] = React.useState<ViewMode>('month');
  const [selectedDate, setSelectedDate] = React.useState(() => new Date(today.getFullYear(), today.getMonth(), today.getDate()));
  const [anchor, setAnchor] = React.useState(() => new Date(today.getFullYear(), today.getMonth(), 1));

  const activeIds = React.useMemo(
    () => new Set(students.filter((student) => student.status === 'ativo').map((student) => student.id)),
    [students],
  );

  const selectedKey = dKey(selectedDate);
  const isToday = selectedKey === todayKey();

  const weekStart = React.useMemo(() => startOfWeek(selectedDate), [selectedDate]);
  const weekDays = React.useMemo(
    () => Array.from({ length: 7 }, (_, index) => {
      const date = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + index);
      return { date, key: dKey(date) };
    }),
    [weekStart],
  );

  const monthCells = React.useMemo(() => {
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const offset = first.getDay();
    const cells: { date: Date; key: string; inMonth: boolean }[] = [];
    for (let index = 0; index < 42; index += 1) {
      const date = new Date(anchor.getFullYear(), anchor.getMonth(), 1 - offset + index);
      cells.push({
        date,
        key: dKey(date),
        inMonth: date.getMonth() === anchor.getMonth() && date.getFullYear() === anchor.getFullYear(),
      });
    }
    return cells;
  }, [anchor]);

  const hasWorkoutOn = React.useCallback((date: Date) => {
    const value = DAY_VALUES[date.getDay()];
    return workouts.some((workout) => workout.dayOfWeek === value && !!workout.studentId && activeIds.has(workout.studentId));
  }, [workouts, activeIds]);

  const entries = React.useMemo(() => {
    const value = DAY_VALUES[selectedDate.getDay()];
    return workouts
      .filter((workout) => workout.dayOfWeek === value && !!workout.studentId && activeIds.has(workout.studentId))
      .map((workout) => {
        const student = students.find((item) => item.id === workout.studentId);
        if (!student) return null;
        return {
          student,
          workout,
          done: sessions.some((session) => session.studentId === student.id
            && session.workoutId === workout.id
            && session.date === selectedKey),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [workouts, students, sessions, selectedDate, selectedKey, activeIds]);

  const selectDate = (date: Date) => {
    setSelectedDate(new Date(date.getFullYear(), date.getMonth(), date.getDate()));
    if (date.getMonth() !== anchor.getMonth() || date.getFullYear() !== anchor.getFullYear()) {
      setAnchor(new Date(date.getFullYear(), date.getMonth(), 1));
    }
  };

  const changeMonth = (delta: number) => {
    const nextAnchor = new Date(anchor.getFullYear(), anchor.getMonth() + delta, 1);
    const lastDay = new Date(nextAnchor.getFullYear(), nextAnchor.getMonth() + 1, 0).getDate();
    const day = Math.min(selectedDate.getDate(), lastDay);
    setAnchor(nextAnchor);
    setSelectedDate(new Date(nextAnchor.getFullYear(), nextAnchor.getMonth(), day));
  };

  const listTitle = isToday
    ? `Hoje • ${entries.length} ${entries.length === 1 ? 'treino' : 'treinos'}`
    : `${selectedDate.getDate()} de ${MONTHS[selectedDate.getMonth()]} • ${entries.length} ${entries.length === 1 ? 'treino' : 'treinos'}`;

  return (
    <Screen padTop={insets.top + S.sm} floatingTabs>
      <Topbar current="Agenda" />
      <Text style={ss.title}>Agenda</Text>
      <Text style={view === 'month' ? ss.subtitleMonth : ss.subtitleWeek}>
        {view === 'month'
          ? monthTitle(anchor)
          : weekRange(weekStart, weekDays[weekDays.length - 1].date)}
      </Text>

      <View style={ss.viewTabs}>
        <Pressable
          onPress={() => setView('month')}
          accessibilityRole="button"
          style={({ pressed }) => [ss.viewTab, view === 'month' && ss.viewTabActive, pressed && ss.pressed]}
        >
          <Text style={[ss.viewTabLabel, view === 'month' && ss.viewTabLabelActive]}>Mês</Text>
        </Pressable>
        <Pressable
          onPress={() => setView('week')}
          accessibilityRole="button"
          style={({ pressed }) => [ss.viewTab, view === 'week' && ss.viewTabActive, pressed && ss.pressed]}
        >
          <Text style={[ss.viewTabLabel, view === 'week' && ss.viewTabLabelActive]}>Semana</Text>
        </Pressable>
      </View>

      {view === 'month' ? (
        <View style={ss.calendarCard}>
          <View style={ss.calendarHeader}>
            <Text style={ss.calendarTitle}>{monthTitle(anchor)}</Text>
            <View style={ss.monthNav}>
              <Pressable
                onPress={() => changeMonth(-1)}
                accessibilityRole="button"
                accessibilityLabel="Mês anterior"
                hitSlop={8}
                style={ss.monthNavButton}
              >
                <Ionicons name="chevron-back" size={18} color="#8E8E93" />
              </Pressable>
              <Pressable
                onPress={() => changeMonth(1)}
                accessibilityRole="button"
                accessibilityLabel="Próximo mês"
                hitSlop={8}
                style={ss.monthNavButton}
              >
                <Ionicons name="chevron-forward" size={18} color="#8E8E93" />
              </Pressable>
            </View>
          </View>

          <View style={ss.weekDaysRow}>
            {WEEK_LETTERS.map((letter, index) => (
              <Text key={`${letter}-${index}`} style={ss.weekLetter}>{letter}</Text>
            ))}
          </View>

          <View style={ss.grid}>
            {Array.from({ length: 6 }, (_, weekIndex) => (
              <View key={`week-${weekIndex}`} style={ss.gridRow}>
                {monthCells.slice(weekIndex * 7, weekIndex * 7 + 7).map((cell) => {
                  const selected = cell.key === selectedKey;
                  const hasWorkout = hasWorkoutOn(cell.date);
                  return (
                    <Pressable
                      key={cell.key}
                      onPress={() => selectDate(cell.date)}
                      accessibilityRole="button"
                      accessibilityLabel={`${cell.date.getDate()} de ${MONTHS[cell.date.getMonth()]}`}
                      style={({ pressed }) => [
                        ss.dayCell,
                        !cell.inMonth && ss.dayOutside,
                        selected && ss.daySelected,
                        pressed && ss.pressed,
                      ]}
                    >
                      <Text style={[
                        ss.dayNumber,
                        !cell.inMonth && ss.dayNumberOutside,
                        selected && ss.dayNumberSelected,
                      ]}>
                        {cell.date.getDate()}
                      </Text>
                      {hasWorkout ? <View style={[ss.dayDot, selected && ss.dayDotSelected]} /> : null}
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={ss.weekStrip}
        >
          {weekDays.map(({ date, key }) => {
            const selected = key === selectedKey;
            return (
              <Pressable
                key={key}
                onPress={() => selectDate(date)}
                accessibilityRole="button"
                style={({ pressed }) => [ss.weekCard, selected && ss.weekCardSelected, pressed && ss.pressed]}
              >
                <Text style={[ss.weekCardLetter, selected && ss.weekCardTextSelected]}>
                  {WEEK_SHORT[(date.getDay() + 6) % 7]}
                </Text>
                <Text style={[ss.weekCardNumber, selected && ss.weekCardTextSelected]}>
                  {date.getDate()}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      <Text style={ss.listTitle}>{listTitle}</Text>

      {entries.length ? (
        <View style={ss.entryList}>
          {entries.map(({ student, workout, done }) => (
            <Pressable
              key={`${student.id}-${workout.id}`}
              onPress={() => nav.navigate('StudentDetail', { studentId: student.id, tab: 'overview' })}
              accessibilityRole="button"
              style={({ pressed }) => [ss.entryCard, pressed && ss.pressed]}
            >
              <View style={ss.timeColumn}>
                <Text style={ss.timeText}>{WEEK_SHORT[selectedDate.getDay()]}</Text>
                <View style={ss.timeLine} />
              </View>
              <View style={ss.entryBody}>
                <Text style={ss.studentName} numberOfLines={1}>{student.name}</Text>
                <Text style={ss.workoutName} numberOfLines={1}>{workout.title || 'Treino sem título'}</Text>
                <Text style={done ? ss.statusDone : ss.statusScheduled}>
                  {done ? 'Concluído' : 'Agendado'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#6B7280" />
            </Pressable>
          ))}
        </View>
      ) : (
        <View style={ss.emptyCard}>
          <Ionicons name="calendar-outline" size={26} color="#8E8E93" />
          <Text style={ss.emptyTitle}>Nenhum treino para esta data</Text>
          <Text style={ss.emptyBody}>
            Defina o dia da semana nos treinos para montar a agenda.
          </Text>
        </View>
      )}

      <Pressable
        onPress={() => nav.navigate('Builder', {})}
        accessibilityRole="button"
        style={({ pressed }) => [ss.primaryButton, pressed && ss.pressed]}
      >
        <Ionicons name="add" size={18} color="#FFFFFF" />
        <Text style={ss.primaryButtonLabel}>Agendar treino</Text>
      </Pressable>
    </Screen>
  );
}

const ss = StyleSheet.create({
  title: {
    color: '#FFFFFF',
    fontFamily: F.disp,
    fontSize: 24,
    fontWeight: '700',
  },
  subtitleMonth: {
    color: '#FFFFFF',
    fontFamily: F.body,
    fontSize: 16,
    marginTop: 4,
  },
  subtitleWeek: {
    color: '#8E8E93',
    fontFamily: F.body,
    fontSize: 14,
    marginTop: 4,
  },
  viewTabs: {
    flexDirection: 'row',
    backgroundColor: '#141519',
    borderRadius: 12,
    padding: 4,
    marginTop: 24,
    marginBottom: 24,
  },
  viewTab: {
    flex: 1,
    height: 40,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewTabActive: { backgroundColor: '#E8112D' },
  viewTabLabel: {
    color: '#8E8E93',
    fontFamily: F.body,
    fontSize: 14,
  },
  viewTabLabelActive: {
    color: '#FFFFFF',
    fontFamily: F.bodyB,
    fontWeight: '700',
  },
  calendarCard: {
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 16,
    padding: 16,
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  calendarTitle: {
    color: '#FFFFFF',
    fontFamily: F.bodyB,
    fontSize: 15,
    fontWeight: '700',
  },
  monthNav: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  monthNavButton: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center' },
  weekDaysRow: { flexDirection: 'row', marginBottom: 8 },
  weekLetter: {
    flex: 1,
    color: '#6B7280',
    fontFamily: F.bodyS,
    fontSize: 12,
    textAlign: 'center',
  },
  grid: { gap: 2 },
  gridRow: { flexDirection: 'row', gap: 2 },
  dayCell: {
    flex: 1,
    minHeight: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayOutside: { opacity: 0.5 },
  daySelected: { backgroundColor: '#E8112D' },
  dayNumber: {
    color: '#FFFFFF',
    fontFamily: F.body,
    fontSize: 14,
  },
  dayNumberOutside: { color: '#4B5563' },
  dayNumberSelected: {
    color: '#FFFFFF',
    fontFamily: F.bodyB,
    fontWeight: '700',
  },
  dayDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E8112D',
    marginTop: 3,
  },
  dayDotSelected: { backgroundColor: '#FFFFFF' },
  weekStrip: { gap: 8, paddingRight: 16 },
  weekCard: {
    width: 50,
    height: 70,
    borderRadius: 12,
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekCardSelected: {
    backgroundColor: '#E8112D',
    borderColor: '#E8112D',
  },
  weekCardLetter: {
    color: '#8E8E93',
    fontFamily: F.body,
    fontSize: 12,
  },
  weekCardNumber: {
    color: '#FFFFFF',
    fontFamily: F.disp,
    fontSize: 18,
    fontWeight: '700',
    marginTop: 6,
  },
  weekCardTextSelected: { color: '#FFFFFF' },
  listTitle: {
    color: '#FFFFFF',
    fontFamily: F.disp,
    fontSize: 18,
    fontWeight: '700',
    marginTop: 24,
    marginBottom: 12,
  },
  entryList: { gap: 12 },
  entryCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 12,
    padding: 16,
  },
  timeColumn: {
    width: 38,
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: 6,
  },
  timeText: {
    color: '#E8112D',
    fontFamily: F.bodyB,
    fontSize: 14,
    fontWeight: '700',
  },
  timeLine: {
    flex: 1,
    width: 2,
    minHeight: 28,
    borderRadius: 1,
    backgroundColor: '#E8112D',
  },
  entryBody: { flex: 1, minWidth: 0 },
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
  statusScheduled: {
    color: '#D1D5DB',
    fontFamily: F.body,
    fontSize: 12,
    marginTop: 8,
  },
  statusDone: {
    color: '#22C55E',
    fontFamily: F.bodyB,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 8,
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
  primaryButton: {
    height: 50,
    borderRadius: 12,
    backgroundColor: '#E8112D',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 24,
  },
  primaryButtonLabel: {
    color: '#FFFFFF',
    fontFamily: F.bodyB,
    fontSize: 16,
    fontWeight: '700',
  },
  pressed: { opacity: 0.82 },
});
