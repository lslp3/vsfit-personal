import React from 'react';
import {
  Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { F } from '../../theme';
import { useApp } from '../../state/appStore';
import { dKey, estMinutes, todayKey as getTodayKey } from '../../domain/library';
import { Student, Workout, WorkoutDay } from '../../domain/types';
import { Screen } from '../../components/ui';
import { Topbar } from '../../components/Topbar';
import { WEB } from '../../components/dashboard';
import { useIsDesktop } from '../../hooks/useIsDesktop';

type ViewMode = 'month' | 'week';

type AgendaEntry = {
  student: Student;
  workout: Workout;
  done: boolean;
};

type WeekDay = {
  date: Date;
  key: string;
  entries: AgendaEntry[];
};

type MonthCell = {
  date: Date;
  key: string;
  inMonth: boolean;
};

const MONTHS = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];
const WEEK_SHORT = ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB', 'DOM'];
const DAY_VALUES: WorkoutDay[] = [
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
];
const HOURS = [12, 13, 14, 15, 16, 17, 18, 19];
const HOUR_HEIGHT = 80;

const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

function startOfWeek(date: Date) {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  result.setDate(result.getDate() - ((result.getDay() + 6) % 7));
  return result;
}

function workoutDay(date: Date): WorkoutDay {
  return DAY_VALUES[(date.getDay() + 6) % 7];
}

function weekRangeTitle(start: Date, end: Date) {
  if (start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth()) {
    return `${start.getDate()} — ${end.getDate()} ${MONTHS[end.getMonth()]}, ${end.getFullYear()}`;
  }
  return `${start.getDate()} ${MONTHS[start.getMonth()]} — ${end.getDate()} ${MONTHS[end.getMonth()]}, ${end.getFullYear()}`;
}

function monthTitle(date: Date) {
  return `${capitalize(MONTHS[date.getMonth()])} ${date.getFullYear()}`;
}

function fullDate(date: Date) {
  return `${date.getDate()} de ${MONTHS[date.getMonth()]}`;
}

function getMonthCells(date: Date): MonthCell[] {
  const first = new Date(date.getFullYear(), date.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;

  return Array.from({ length: 42 }, (_, index) => {
    const cellDate = new Date(date.getFullYear(), date.getMonth(), index - offset + 1);
    return {
      date: cellDate,
      key: dKey(cellDate),
      inMonth: cellDate.getMonth() === date.getMonth(),
    };
  });
}

function EventCard({ entry, dateKey, currentDayKey, onPress }: {
  entry: AgendaEntry;
  dateKey: string;
  currentDayKey: string;
  onPress: () => void;
}) {
  const isToday = dateKey === currentDayKey;
  const isPast = dateKey < currentDayKey;
  const accent = isToday ? WEB.red : isPast ? WEB.dim : '#3B82F6';
  const duration = entry.workout.items.length ? estMinutes(entry.workout.items) : null;
  const workoutName = entry.workout.title || 'Treino sem título';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${workoutName}, ${entry.student.name}, sem horário`}
      style={({ pressed, hovered }: any) => [
        s.eventCard,
        { borderLeftColor: accent },
        (pressed || hovered) && s.eventCardHover,
      ]}
    >
      <Text style={[s.eventTime, { color: accent }]} numberOfLines={1}>
        {duration ? `Sem horário · ${duration} min estimados` : 'Sem horário'}
      </Text>
      <Text style={s.eventStudent} numberOfLines={1}>{entry.student.name}</Text>
      <Text style={s.eventWorkout} numberOfLines={1}>{workoutName}</Text>
      {entry.done && <Text style={s.eventDone}>Concluído</Text>}
    </Pressable>
  );
}

function WeekCalendar({ days, selectedKey, todayKey, onSelectDate, onOpenStudent, desktop }: {
  days: WeekDay[];
  selectedKey: string;
  todayKey: string;
  onSelectDate: (date: Date) => void;
  onOpenStudent: (studentId: string) => void;
  desktop: boolean;
}) {
  const laneHeight = Math.max(82, ...days.map((day) => day.entries.length * 76 + 16));

  return (
    <View style={s.calendarCard}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={!desktop}
        contentContainerStyle={s.calendarScrollContent}
      >
        <View style={[s.calendarInner, !desktop && s.calendarInnerScrollable]}>
          <View style={s.calendarHeaderRow}>
            <View style={s.timeGutterHeader} />
            {days.map((day, index) => {
              const isToday = day.key === todayKey;
              const selected = day.key === selectedKey;
              return (
                <Pressable
                  key={day.key}
                  onPress={() => onSelectDate(day.date)}
                  accessibilityRole="button"
                  accessibilityLabel={`${WEEK_SHORT[index]}, ${fullDate(day.date)}`}
                  accessibilityState={{ selected }}
                  style={[s.dayHeader, selected && s.dayHeaderSelected]}
                >
                  <Text style={[s.dayLabel, isToday && s.dayLabelToday]}>{WEEK_SHORT[index]}</Text>
                  <Text style={[s.dayNumber, isToday && s.dayNumberToday]}>{day.date.getDate()}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={s.calendarBody}>
            <View style={s.timeAxis}>
              <View style={[s.unscheduledLabel, { height: laneHeight }]}>
                <Text style={s.unscheduledLabelText}>Sem horário</Text>
              </View>
              {HOURS.map((hour) => (
                <View key={hour} style={s.hourLabel}>
                  <Text style={s.hourText}>{`${String(hour).padStart(2, '0')}:00`}</Text>
                </View>
              ))}
            </View>

            <View style={s.dayColumns}>
              {days.map((day) => (
                <View
                  key={day.key}
                  style={[s.dayColumn, day.key === selectedKey && s.dayColumnSelected]}
                >
                  <View style={[s.unscheduledLane, { height: laneHeight }]}>
                    {day.entries.map((entry) => (
                      <EventCard
                        key={`${entry.student.id}-${entry.workout.id}`}
                        entry={entry}
                        dateKey={day.key}
                        currentDayKey={todayKey}
                        onPress={() => onOpenStudent(entry.student.id)}
                      />
                    ))}
                    {!day.entries.length && <Text style={s.noEvents}>—</Text>}
                  </View>
                  {HOURS.map((hour) => <View key={hour} style={s.hourSlot} />)}
                </View>
              ))}
            </View>
          </View>
        </View>
      </ScrollView>
      <WeekLegend count={days.reduce((total, day) => total + day.entries.length, 0)} />
    </View>
  );
}

function WeekLegend({ count }: { count: number }) {
  return (
    <View style={s.legend}>
      <View style={s.legendItem}>
        <View style={[s.legendDot, { backgroundColor: WEB.red }]} />
        <Text style={s.legendText}>Treinos de hoje</Text>
      </View>
      <View style={s.legendItem}>
        <View style={[s.legendDot, { backgroundColor: '#3B82F6' }]} />
        <Text style={s.legendText}>Próximos treinos</Text>
      </View>
      <Text style={s.legendSummary}>
        {`${count} ${count === 1 ? 'treino' : 'treinos'} nesta semana · Horário de Brasília`}
      </Text>
    </View>
  );
}

export default function AgendaWeb() {
  const nav = useNavigation<any>();
  const { width } = useWindowDimensions();
  const desktop = useIsDesktop();
  const { students, workouts, sessions } = useApp();

  const [view, setView] = React.useState<ViewMode>('week');
  const [selectedDate, setSelectedDate] = React.useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  });

  const currentDayKey = getTodayKey();
  const selectedKey = dKey(selectedDate);

  const activeIds = React.useMemo(
    () => new Set(students.filter((student) => student.status === 'ativo').map((student) => student.id)),
    [students],
  );
  const studentsById = React.useMemo(
    () => new Map(students.map((student) => [student.id, student])),
    [students],
  );

  const weekDays = React.useMemo(() => {
    const first = startOfWeek(selectedDate);
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(first.getFullYear(), first.getMonth(), first.getDate() + index);
      return { date, key: dKey(date) };
    });
  }, [selectedDate]);

  const days: WeekDay[] = React.useMemo(() => weekDays.map(({ date, key }) => {
    const value = workoutDay(date);
    const entries = workouts
      .filter((workout) => (
        workout.dayOfWeek === value
        && !!workout.studentId
        && activeIds.has(workout.studentId)
      ))
      .map((workout) => {
        const student = studentsById.get(workout.studentId as string);
        if (!student) return null;
        return {
          student,
          workout,
          done: sessions.some((session) => (
            session.studentId === student.id
            && session.workoutId === workout.id
            && session.date === key
          )),
        };
      })
      .filter((entry): entry is AgendaEntry => entry !== null);
    return { date, key, entries };
  }), [weekDays, workouts, activeIds, studentsById, sessions]);

  const selectedDay = days.find((day) => day.key === selectedKey);
  const selectedEntries = selectedDay?.entries ?? [];
  const monthCells = React.useMemo(() => getMonthCells(selectedDate), [selectedDate]);

  const hasWorkoutOn = (date: Date) => {
    const day = workoutDay(date);
    return workouts.some((workout) => (
      workout.dayOfWeek === day
      && !!workout.studentId
      && activeIds.has(workout.studentId)
    ));
  };

  const selectDate = (date: Date) => {
    setSelectedDate(new Date(date.getFullYear(), date.getMonth(), date.getDate()));
  };

  const shiftPeriod = (direction: number) => {
    if (view === 'week') {
      const next = new Date(selectedDate);
      next.setDate(next.getDate() + direction * 7);
      selectDate(next);
      return;
    }

    const nextMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth() + direction, 1);
    const lastDay = new Date(nextMonth.getFullYear(), nextMonth.getMonth() + 1, 0).getDate();
    selectDate(new Date(nextMonth.getFullYear(), nextMonth.getMonth(), Math.min(selectedDate.getDate(), lastDay)));
  };

  const goToToday = () => {
    const now = new Date();
    selectDate(new Date(now.getFullYear(), now.getMonth(), now.getDate()));
  };

  const openStudent = (studentId: string) => {
    nav.navigate('StudentDetail', { studentId, tab: 'overview' });
  };

  const scheduleTitle = view === 'week'
    ? weekRangeTitle(weekDays[0].date, weekDays[6].date)
    : monthTitle(selectedDate);

  return (
    <View style={s.root}>
      <Screen pad={false}>
        <SafeAreaView style={s.safeArea} edges={['top']}>
          <View style={[s.content, desktop && s.contentDesktop]}>
            <Topbar current="Agenda" />

            <View style={[s.pageHeader, desktop && s.pageHeaderDesktop]}>
              <View style={s.pageHeaderCopy}>
                <Text style={s.kicker}>PLANEJAMENTO SEMANAL</Text>
                <Text style={s.pageTitle}>Organize a evolução.</Text>
                <Text style={s.pageSubtitle}>Uma visão clara dos treinos e de cada compromisso.</Text>
              </View>
              <Pressable
                onPress={() => nav.navigate('Builder', {})}
                accessibilityRole="button"
                style={({ pressed, hovered }: any) => [
                  s.scheduleButton,
                  (pressed || hovered) && s.scheduleButtonHover,
                ]}
              >
                <Ionicons name="add" size={18} color="#FFFFFF" />
                <Text style={s.scheduleButtonText}>Agendar treino</Text>
              </Pressable>
            </View>

            <View style={[s.controls, width < 640 && s.controlsCompact]}>
              <Text style={s.rangeTitle}>{scheduleTitle}</Text>
              <View style={s.periodNavigation}>
                <Pressable
                  onPress={() => shiftPeriod(-1)}
                  accessibilityRole="button"
                  accessibilityLabel={view === 'week' ? 'Semana anterior' : 'Mês anterior'}
                  style={s.navArrow}
                >
                  <Ionicons name="chevron-back" size={15} color={WEB.muted} />
                </Pressable>
                <Pressable
                  onPress={goToToday}
                  accessibilityRole="button"
                  style={s.todayButton}
                >
                  <Text style={s.todayButtonText}>Hoje</Text>
                </Pressable>
                <Pressable
                  onPress={() => shiftPeriod(1)}
                  accessibilityRole="button"
                  accessibilityLabel={view === 'week' ? 'Próxima semana' : 'Próximo mês'}
                  style={s.navArrow}
                >
                  <Ionicons name="chevron-forward" size={15} color={WEB.muted} />
                </Pressable>
              </View>

              <View style={s.viewToggle}>
                {(['month', 'week'] as const).map((mode) => {
                  const active = view === mode;
                  return (
                    <Pressable
                      key={mode}
                      onPress={() => setView(mode)}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      style={[s.viewToggleButton, active && s.viewToggleButtonActive]}
                    >
                      <Text style={[s.viewToggleText, active && s.viewToggleTextActive]}>
                        {mode === 'month' ? 'Mês' : 'Semana'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {view === 'week' && width >= 768 ? (
              <WeekCalendar
                days={days}
                selectedKey={selectedKey}
                todayKey={currentDayKey}
                onSelectDate={selectDate}
                onOpenStudent={openStudent}
                desktop={desktop}
              />
            ) : view === 'week' ? (
              <View style={s.mobileWeek}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={s.mobileDayStrip}
                >
                  {days.map((day, index) => {
                    const selected = day.key === selectedKey;
                    const today = day.key === currentDayKey;
                    return (
                      <Pressable
                        key={day.key}
                        onPress={() => selectDate(day.date)}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        style={[s.mobileDay, selected && s.mobileDaySelected]}
                      >
                        <Text style={[s.mobileDayLabel, today && s.mobileDayLabelToday, selected && s.mobileDayLabelSelected]}>
                          {WEEK_SHORT[index]}
                        </Text>
                        <Text style={[s.mobileDayNumber, today && s.mobileDayNumberToday, selected && s.mobileDayNumberSelected]}>
                          {day.date.getDate()}
                        </Text>
                        {!!day.entries.length && <View style={[s.mobileDayDot, today && s.mobileDayDotToday]} />}
                      </Pressable>
                    );
                  })}
                </ScrollView>
                <View style={s.mobileDayHeading}>
                  <Text style={s.mobileDayTitle}>{`${fullDate(selectedDate)} · ${selectedEntries.length} ${selectedEntries.length === 1 ? 'treino' : 'treinos'}`}</Text>
                  <Text style={s.mobileNoTime}>Compromissos sem horário definido</Text>
                </View>
                <EntryList
                  entries={selectedEntries}
                  dateKey={selectedKey}
                  currentDayKey={currentDayKey}
                  onOpenStudent={openStudent}
                />
                <WeekLegend count={days.reduce((total, day) => total + day.entries.length, 0)} />
              </View>
            ) : (
              <>
                <View style={s.calendarCard}>
                  <View style={s.monthHeaderRow}>
                    {WEEK_SHORT.map((day) => <Text key={day} style={s.monthWeekday}>{day}</Text>)}
                  </View>
                  <View style={s.monthGrid}>
                    {monthCells.map((cell) => {
                      const selected = cell.key === selectedKey;
                      const hasWorkout = hasWorkoutOn(cell.date);
                      return (
                        <Pressable
                          key={cell.key}
                          onPress={() => selectDate(cell.date)}
                          accessibilityRole="button"
                          accessibilityLabel={`${fullDate(cell.date)}`}
                          accessibilityState={{ selected }}
                          style={[s.monthCell, !cell.inMonth && s.monthCellOutside, selected && s.monthCellSelected]}
                        >
                          <Text style={[s.monthDayNumber, !cell.inMonth && s.monthDayOutside, selected && s.monthDaySelected]}>
                            {cell.date.getDate()}
                          </Text>
                          {hasWorkout && <View style={[s.monthDot, selected && s.monthDotSelected]} />}
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
                <View style={s.monthEntries}>
                  <Text style={s.monthEntriesTitle}>
                    {`${fullDate(selectedDate)} · ${selectedEntries.length} ${selectedEntries.length === 1 ? 'treino' : 'treinos'}`}
                  </Text>
                  <Text style={s.mobileNoTime}>Compromissos sem horário definido</Text>
                  <EntryList
                    entries={selectedEntries}
                    dateKey={selectedKey}
                    currentDayKey={currentDayKey}
                    onOpenStudent={openStudent}
                  />
                </View>
                <WeekLegend count={days.reduce((total, day) => total + day.entries.length, 0)} />
              </>
            )}
          </View>
        </SafeAreaView>
      </Screen>
    </View>
  );
}

function EntryList({ entries, dateKey, currentDayKey, onOpenStudent }: {
  entries: AgendaEntry[];
  dateKey: string;
  currentDayKey: string;
  onOpenStudent: (studentId: string) => void;
}) {
  if (!entries.length) {
    return (
      <View style={s.emptyCard}>
        <Ionicons name="calendar-outline" size={25} color={WEB.dim} />
        <Text style={s.emptyTitle}>Nenhum treino para esta data</Text>
        <Text style={s.emptyBody}>Defina o dia da semana nos treinos para montar a agenda.</Text>
      </View>
    );
  }

  return (
    <View style={s.entryList}>
      {entries.map((entry) => (
        <EventCard
          key={`${entry.student.id}-${entry.workout.id}`}
          entry={entry}
          dateKey={dateKey}
          currentDayKey={currentDayKey}
          onPress={() => onOpenStudent(entry.student.id)}
        />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: WEB.bg },
  safeArea: { flex: 1, backgroundColor: WEB.bg },
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 40 },
  contentDesktop: { paddingHorizontal: 32, paddingTop: 12, paddingBottom: 48 },

  pageHeader: {
    marginTop: 28,
    marginBottom: 26,
    gap: 18,
  },
  pageHeaderDesktop: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  pageHeaderCopy: { flex: 1, minWidth: 0 },
  kicker: {
    color: WEB.red,
    fontFamily: F.bodyB,
    fontSize: 10,
    letterSpacing: 1.3,
  },
  pageTitle: {
    color: '#FFFFFF',
    fontFamily: F.disp,
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: -0.5,
    marginTop: 8,
  },
  pageSubtitle: {
    color: WEB.muted,
    fontFamily: F.body,
    fontSize: 13,
    marginTop: 5,
  },
  scheduleButton: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: WEB.red,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    alignSelf: 'flex-start',
  },
  scheduleButtonHover: { backgroundColor: '#BE123C' },
  scheduleButtonText: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 13, fontWeight: '600' },

  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    marginBottom: 18,
  },
  controlsCompact: { flexWrap: 'wrap', rowGap: 12 },
  rangeTitle: {
    color: '#FFFFFF',
    fontFamily: F.disp,
    fontSize: 19,
    fontWeight: '700',
    flex: 1,
    minWidth: 210,
  },
  periodNavigation: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: WEB.card,
    borderWidth: 1,
    borderColor: WEB.border,
    borderRadius: 10,
    paddingHorizontal: 5,
  },
  navArrow: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  todayButton: { minWidth: 48, alignItems: 'center', justifyContent: 'center' },
  todayButtonText: { color: WEB.text, fontFamily: F.bodyM, fontSize: 12 },
  viewToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  viewToggleButton: {
    minWidth: 68,
    height: 40,
    borderRadius: 10,
    backgroundColor: WEB.card,
    borderWidth: 1,
    borderColor: WEB.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewToggleButtonActive: { backgroundColor: WEB.red, borderColor: WEB.red },
  viewToggleText: { color: WEB.muted, fontFamily: F.bodyM, fontSize: 12 },
  viewToggleTextActive: { color: '#FFFFFF', fontFamily: F.bodyB },

  calendarCard: {
    backgroundColor: WEB.card,
    borderWidth: 1,
    borderColor: WEB.border,
    borderRadius: 14,
    overflow: 'hidden',
  },
  calendarScrollContent: { flexGrow: 1 },
  calendarInner: { width: '100%' },
  calendarInnerScrollable: { minWidth: 1024 },
  calendarHeaderRow: {
    flexDirection: 'row',
    minHeight: 64,
    borderBottomWidth: 1,
    borderBottomColor: WEB.border,
  },
  timeGutterHeader: { width: 72, flexShrink: 0, borderRightWidth: 1, borderRightColor: WEB.border },
  dayHeader: {
    flex: 1,
    minWidth: 96,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: WEB.border,
  },
  dayHeaderSelected: { backgroundColor: 'rgba(255,255,255,0.025)' },
  dayLabel: { color: WEB.muted, fontFamily: F.bodyB, fontSize: 9, letterSpacing: 1 },
  dayLabelToday: { color: WEB.red },
  dayNumber: { color: '#FFFFFF', fontFamily: F.disp, fontSize: 20, fontWeight: '700', marginTop: 3 },
  dayNumberToday: { color: WEB.red },
  calendarBody: { flexDirection: 'row' },
  timeAxis: { width: 72, flexShrink: 0, borderRightWidth: 1, borderRightColor: WEB.border },
  unscheduledLabel: {
    borderBottomWidth: 1,
    borderBottomColor: WEB.border,
    paddingTop: 10,
    paddingHorizontal: 7,
  },
  unscheduledLabelText: { color: WEB.dim, fontFamily: F.body, fontSize: 9, lineHeight: 13 },
  hourLabel: {
    height: HOUR_HEIGHT,
    paddingTop: 7,
    paddingHorizontal: 7,
    borderBottomWidth: 1,
    borderBottomColor: WEB.border,
  },
  hourText: { color: WEB.dim, fontFamily: F.body, fontSize: 10 },
  dayColumns: { flex: 1, flexDirection: 'row' },
  dayColumn: {
    flex: 1,
    minWidth: 96,
    borderRightWidth: 1,
    borderRightColor: WEB.border,
  },
  dayColumnSelected: { backgroundColor: 'rgba(255,255,255,0.018)' },
  unscheduledLane: {
    gap: 8,
    padding: 8,
    borderBottomWidth: 1,
    borderBottomColor: WEB.border,
  },
  noEvents: { color: '#374151', fontFamily: F.body, fontSize: 12, paddingTop: 6, textAlign: 'center' },
  hourSlot: { height: HOUR_HEIGHT, borderBottomWidth: 1, borderBottomColor: WEB.border },
  eventCard: {
    backgroundColor: '#1A1D24',
    borderWidth: 1,
    borderColor: '#252933',
    borderLeftWidth: 3,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  eventCardHover: { backgroundColor: '#222630' },
  eventTime: { fontFamily: F.bodyB, fontSize: 9, fontWeight: '700' },
  eventStudent: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 11, marginTop: 4 },
  eventWorkout: { color: WEB.muted, fontFamily: F.body, fontSize: 10, marginTop: 2 },
  eventDone: { color: WEB.green, fontFamily: F.bodyB, fontSize: 9, marginTop: 4 },
  legend: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 18,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: WEB.border,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  legendDot: { width: 6, height: 6, borderRadius: 3 },
  legendText: { color: WEB.muted, fontFamily: F.body, fontSize: 10 },
  legendSummary: { color: WEB.dim, fontFamily: F.body, fontSize: 10, marginLeft: 'auto' },

  mobileWeek: {
    backgroundColor: WEB.card,
    borderWidth: 1,
    borderColor: WEB.border,
    borderRadius: 14,
    overflow: 'hidden',
  },
  mobileDayStrip: { gap: 8, padding: 12 },
  mobileDay: {
    width: 54,
    minHeight: 68,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0A0B0E',
    borderWidth: 1,
    borderColor: WEB.border,
    borderRadius: 10,
  },
  mobileDaySelected: { backgroundColor: WEB.red, borderColor: WEB.red },
  mobileDayLabel: { color: WEB.muted, fontFamily: F.bodyB, fontSize: 9 },
  mobileDayLabelToday: { color: WEB.red },
  mobileDayLabelSelected: { color: '#FFFFFF' },
  mobileDayNumber: { color: '#FFFFFF', fontFamily: F.disp, fontSize: 17, marginTop: 4 },
  mobileDayNumberToday: { color: WEB.red },
  mobileDayNumberSelected: { color: '#FFFFFF' },
  mobileDayDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: '#3B82F6', marginTop: 3 },
  mobileDayDotToday: { backgroundColor: '#FFFFFF' },
  mobileDayHeading: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 },
  mobileDayTitle: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 15 },
  mobileNoTime: { color: WEB.dim, fontFamily: F.body, fontSize: 11, marginTop: 4 },
  entryList: { gap: 9, paddingHorizontal: 12, paddingBottom: 14 },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 26,
    marginHorizontal: 12,
    marginBottom: 14,
    backgroundColor: '#0A0B0E',
    borderWidth: 1,
    borderColor: WEB.border,
    borderRadius: 10,
  },
  emptyTitle: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 13, marginTop: 9 },
  emptyBody: { color: WEB.muted, fontFamily: F.body, fontSize: 11, marginTop: 5, textAlign: 'center' },

  monthHeaderRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: WEB.border,
  },
  monthWeekday: {
    flex: 1,
    minWidth: 42,
    color: WEB.muted,
    fontFamily: F.bodyB,
    fontSize: 9,
    letterSpacing: 0.6,
    textAlign: 'center',
    paddingVertical: 12,
  },
  monthGrid: { flexDirection: 'row', flexWrap: 'wrap', padding: 4 },
  monthCell: {
    width: `${100 / 7}%` as any,
    minWidth: 42,
    height: 66,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  monthCellOutside: { opacity: 0.4 },
  monthCellSelected: { backgroundColor: WEB.red },
  monthDayNumber: { color: '#FFFFFF', fontFamily: F.body, fontSize: 13 },
  monthDayOutside: { color: WEB.dim },
  monthDaySelected: { color: '#FFFFFF', fontFamily: F.bodyB },
  monthDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#3B82F6', marginTop: 4 },
  monthDotSelected: { backgroundColor: '#FFFFFF' },
  monthEntries: { marginTop: 20 },
  monthEntriesTitle: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 15 },
});
