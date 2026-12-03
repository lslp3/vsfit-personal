import React from 'react';
import {
  Pressable, SectionList, StyleSheet, Text, View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { F } from '../../theme';
import { useBrandTheme } from '../../hooks/useBrandTheme';
import { useApp } from '../../state/appStore';
import { fmtVol, monthShort } from '../../domain/library';
import { Session, Workout } from '../../domain/types';
import { openModal } from '../../state/uiStore';

type Filter = 'all' | '7d' | 'month' | 'strength' | 'hypertrophy';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'Todos' },
  { key: '7d', label: 'Últimos 7 dias' },
  { key: 'month', label: 'Este Mês' },
  { key: 'strength', label: 'Força' },
  { key: 'hypertrophy', label: 'Hipertrofia' },
];

function dayStart(ts: number): number {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function dayTitle(ts: number): string {
  const today = dayStart(Date.now());
  if (dayStart(ts) === today) return 'Hoje';
  if (dayStart(ts) === today - 86400000) return 'Ontem';
  const d = new Date(ts);
  return `${d.getDate()} ${monthShort(d).replace(/^./, (c) => c.toUpperCase())}`;
}

/** Sem campo de categoria na sessao: infere pelo texto do treino e pela faixa de reps. */
function sessionKind(session: Session, workout?: Workout): 'strength' | 'hypertrophy' {
  const text = `${session.title} ${workout?.title ?? ''} ${workout?.focus ?? ''} ${workout?.desc ?? ''}`.toLocaleLowerCase('pt-BR');
  if (/força|forca|strength|1rm|5x5|pesado/.test(text)) return 'strength';
  if (/hipertrofia|hypertrophy|volume/.test(text)) return 'hypertrophy';
  const reps = session.logs.filter((l) => l.reps > 0 && l.tech !== 'iso').map((l) => l.reps);
  const avg = reps.length ? reps.reduce((a, b) => a + b, 0) / reps.length : 10;
  return avg <= 6 ? 'strength' : 'hypertrophy';
}

interface SessionSection {
  title: string;
  data: Session[];
}

function buildSections(list: Session[]): SessionSection[] {
  const sections: SessionSection[] = [];
  [...list].sort((a, b) => b.ts - a.ts).forEach((session) => {
    const title = dayTitle(session.ts);
    const last = sections[sections.length - 1];
    if (last?.title === title) last.data.push(session);
    else sections.push({ title, data: [session] });
  });
  return sections;
}

function EmptyHistory() {
  return (
    <View style={hs.empty}>
      <View style={hs.emptyIcon}>
        <Ionicons name="calendar-outline" size={30} color="#8E8E93" />
      </View>
      <Text style={hs.emptyTitle}>Nenhum treino registrado neste período.</Text>
      <Text style={hs.emptyBody}>Complete seu próximo treino para ver o progresso aqui.</Text>
    </View>
  );
}

function SessionCard({ session, programName, onPress }: {
  session: Session;
  programName?: string;
  onPress: () => void;
}) {
  const d = new Date(session.ts);
  const minutes = Math.max(1, Math.round(session.duration / 60));
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Abrir sessão ${session.title}`}
      style={({ pressed }) => [hs.card, pressed && hs.pressed]}
    >
      <View style={hs.dateTile}>
        <Text style={hs.dateDay}>{String(d.getDate()).padStart(2, '0')}</Text>
        <Text style={hs.dateMonth}>{monthShort(d).toLocaleUpperCase('pt-BR')}</Text>
      </View>

      <View style={hs.center}>
        <Text style={hs.sessionName} numberOfLines={1}>{session.title}</Text>
        {!!programName && (
          <View style={hs.programBadge}>
            <Text style={hs.programLabel} numberOfLines={1}>{programName}</Text>
          </View>
        )}
        <View style={hs.metrics}>
          <Text style={hs.volume}>{fmtVol(session.volume)} kg</Text>
          <Text style={hs.metric}>⏱️ {minutes} min</Text>
          <Text style={hs.metric}>{session.sets} séries</Text>
          {session.partial && <Text style={hs.partial}>Parcial</Text>}
        </View>
      </View>

      <View style={hs.right}>
        {session.rpeAvg != null ? (
          <View style={hs.rpeCircle}>
            <Text style={hs.rpeValue}>{String(session.rpeAvg).replace('.', ',')}</Text>
          </View>
        ) : null}
        <Ionicons name="chevron-forward" size={17} color="#6B7280" />
      </View>
    </Pressable>
  );
}

export default function History() {
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { primary, secondary } = useBrandTheme();
  const { students, sessions, workouts, programs, activeStudentId, role, coach } = useApp();
  const [filter, setFilter] = React.useState<Filter>('all');
  const historyLocked = role === 'coach'
    && coach.subscriptionTier !== 'pro'
    && coach.subscriptionTier !== 'premium';

  const st = students.find((s) => s.id === activeStudentId) ?? students[0];
  const mine = React.useMemo(
    () => sessions.filter((s) => s.studentId === st?.id),
    [sessions, st?.id],
  );

  const workoutById = React.useMemo(
    () => new Map(workouts.map((w) => [w.id, w])),
    [workouts],
  );
  const programNameById = React.useMemo(
    () => new Map(programs.map((p) => [p.id, p.name])),
    [programs],
  );

  const filtered = React.useMemo(() => {
    const now = Date.now();
    const current = new Date(now);
    return mine.filter((s) => {
      if (filter === '7d') return s.ts >= now - 7 * 86400000;
      if (filter === 'month') {
        const d = new Date(s.ts);
        return d.getMonth() === current.getMonth() && d.getFullYear() === current.getFullYear();
      }
      if (filter === 'all') return true;
      return sessionKind(s, workoutById.get(s.workoutId)) === filter;
    });
  }, [mine, filter, workoutById]);

  const sections = React.useMemo(() => buildSections(filtered), [filtered]);

  if (historyLocked) {
    return (
      <View style={[hs.root, { backgroundColor: secondary }]}>
        <View style={[hs.header, { paddingTop: insets.top + 12 }]}>
          <Pressable
            onPress={() => nav.goBack()}
            accessibilityRole="button"
            accessibilityLabel="Voltar"
            style={({ pressed }) => [hs.backButton, pressed && hs.pressed]}
          >
            <Ionicons name="arrow-back" size={17} color="#8E8E93" />
            <Text style={hs.backLabel}>Voltar</Text>
          </Pressable>
          <Text style={hs.title}>Histórico</Text>
          <Text style={hs.subtitle}>Sua jornada até aqui.</Text>
        </View>
        <View style={hs.lockedContent}>
          <View style={hs.emptyIcon}>
            <Ionicons name="lock-closed" size={28} color={primary} />
          </View>
          <Text style={hs.emptyTitle}>Histórico completo exclusivo do Pro</Text>
          <Text style={hs.emptyBody}>
            Desbloqueie as sessões completas e acompanhe a evolução dos seus alunos.
          </Text>
          <Pressable
            onPress={() => openModal({ type: 'loadHistoryPaywall' })}
            accessibilityRole="button"
            style={({ pressed }) => [hs.upgradeButton, { backgroundColor: primary }, pressed && hs.pressed]}
          >
            <Text style={hs.upgradeButtonLabel}>Conhecer planos</Text>
            <Ionicons name="arrow-forward" size={15} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[hs.root, { backgroundColor: secondary }]}>
      <View style={[hs.header, { paddingTop: insets.top + 12 }]}>
        <Pressable
          onPress={() => nav.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Voltar"
          style={({ pressed }) => [hs.backButton, pressed && hs.pressed]}
        >
          <Ionicons name="arrow-back" size={17} color="#8E8E93" />
          <Text style={hs.backLabel}>Voltar</Text>
        </Pressable>
        <Text style={hs.title}>Histórico</Text>
        <Text style={hs.subtitle}>Sua jornada até aqui.</Text>
      </View>

      <View style={hs.filterRow}>
        {FILTERS.map((item) => {
          const active = item.key === filter;
          return (
            <Pressable
              key={item.key}
              onPress={() => setFilter(item.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [hs.chip, active && hs.chipActive, pressed && hs.pressed]}
            >
              <Text style={[hs.chipLabel, active && hs.chipLabelActive]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <SectionList
        style={hs.listViewport}
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled
        renderSectionHeader={({ section }) => (
          <View style={hs.sectionHeader}>
            <Text style={hs.sectionLabel}>{section.title}</Text>
          </View>
        )}
        renderItem={({ item }) => {
          const programId = workoutById.get(item.workoutId)?.programId;
          const programName = programId ? programNameById.get(programId) : undefined;
          return (
            <SessionCard
              session={item}
              programName={programName}
              onPress={() => nav.navigate('SessionDetail', { sessionId: item.id })}
            />
          );
        }}
        ListEmptyComponent={<EmptyHistory />}
        contentContainerStyle={[hs.list, hs.listBottom]}
      />
    </View>
  );
}

const hs = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0A0B0E' },
  header: { paddingHorizontal: 16, paddingBottom: 10 },
  backButton: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    alignSelf: 'flex-start', paddingVertical: 6, marginBottom: 6,
  },
  backLabel: { color: '#8E8E93', fontFamily: F.body, fontSize: 13 },
  title: { color: '#FFFFFF', fontFamily: F.dispX, fontSize: 24, fontWeight: '700', lineHeight: 30 },
  subtitle: { color: '#8E8E93', fontFamily: F.body, fontSize: 14, marginTop: 4 },
  filterRow: {
    flexDirection: 'row', flexWrap: 'wrap',
    paddingHorizontal: 16, gap: 8, paddingTop: 14, paddingBottom: 2, marginBottom: 24,
  },
  chip: {
    height: 34, paddingHorizontal: 15, borderRadius: 20,
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    alignItems: 'center', justifyContent: 'center',
  },
  chipActive: { backgroundColor: '#E8112D', borderColor: '#E8112D' },
  chipLabel: { color: '#8E8E93', fontFamily: F.bodyS, fontSize: 12.5 },
  chipLabelActive: { color: '#FFFFFF' },
  pressed: { opacity: 0.8 },
  listViewport: { flex: 1, minHeight: 0, width: '100%' },
  list: { flexGrow: 1, paddingHorizontal: 16 },
  listBottom: { paddingBottom: 90 },
  sectionHeader: { backgroundColor: '#0A0B0E', paddingTop: 10, paddingBottom: 8 },
  sectionLabel: { color: '#8E8E93', fontFamily: F.bodyB, fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase' },
  card: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 12,
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 16, padding: 16, marginBottom: 12,
  },
  dateTile: {
    width: 48, height: 48, borderRadius: 12, backgroundColor: '#2A2B30',
    alignItems: 'center', justifyContent: 'center',
  },
  dateDay: { color: '#FFFFFF', fontFamily: F.dispX, fontSize: 18, lineHeight: 21 },
  dateMonth: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 9, letterSpacing: 0.6 },
  center: { flex: 1, minWidth: 0 },
  sessionName: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 16, fontWeight: '700' },
  programBadge: {
    alignSelf: 'flex-start', marginTop: 6, maxWidth: '100%',
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999,
    backgroundColor: 'rgba(232,17,45,0.16)', borderWidth: 1, borderColor: 'rgba(232,17,45,0.32)',
  },
  programLabel: { color: '#E8112D', fontFamily: F.bodyS, fontSize: 10 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 9 },
  volume: { color: '#22C55E', fontFamily: F.bodyB, fontSize: 12, fontWeight: '700' },
  metric: { color: '#8E8E93', fontFamily: F.body, fontSize: 12 },
  partial: { color: '#F59E0B', fontFamily: F.bodyS, fontSize: 10 },
  right: { alignItems: 'center', gap: 8, paddingTop: 4 },
  rpeCircle: {
    width: 34, height: 34, borderRadius: 17,
    backgroundColor: '#1C1D22', borderWidth: 1, borderColor: '#2A2B30',
    alignItems: 'center', justifyContent: 'center',
  },
  rpeValue: { color: '#22C55E', fontFamily: F.bodyB, fontSize: 12 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, paddingTop: 60 },
  emptyIcon: {
    width: 64, height: 64, borderRadius: 32, backgroundColor: '#141519',
    borderWidth: 1, borderColor: '#2A2B30', alignItems: 'center', justifyContent: 'center',
  },
  emptyTitle: { color: '#D1D5DB', fontFamily: F.bodyS, fontSize: 14, textAlign: 'center', marginTop: 16 },
  emptyBody: { color: '#8E8E93', fontFamily: F.body, fontSize: 12.5, textAlign: 'center', marginTop: 6, lineHeight: 18 },
  lockedContent: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, paddingBottom: 48 },
  upgradeButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    minHeight: 44, marginTop: 20, paddingHorizontal: 18, borderRadius: 10, backgroundColor: '#E8112D',
  },
  upgradeButtonLabel: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 13 },
});
