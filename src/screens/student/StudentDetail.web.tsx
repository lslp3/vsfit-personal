import React from 'react';
import {
  Image, Platform, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { F, initials } from '../../theme';
import { useApp, streakOf } from '../../state/appStore';
import { daysAgo, estMinutes, fmtVol, monthShort, timeAgo } from '../../domain/library';
import { Session, Student, Workout } from '../../domain/types';
import { getVideoUrl } from '../../data/videoMap';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { Screen } from '../../components/ui';
import { Topbar } from '../../components/Topbar';
import { MetricCard, WEB } from '../../components/dashboard';
import { StatusBadge } from '../../components/students';
import { openModal } from '../../state/uiStore';

/* -------------------------------------------------------------------------- */
/* Tipos e helpers                                                             */
/* -------------------------------------------------------------------------- */

type Tab = 'overview' | 'workouts' | 'history' | 'notes';

const TABS: { key: Tab; label: string }[] = [
  { key: 'overview', label: 'Visão geral' },
  { key: 'workouts', label: 'Treinos' },
  { key: 'history', label: 'Histórico' },
  { key: 'notes', label: 'Notas' },
];

function fmtSince(since: string) {
  const d = new Date(`${since.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return since;
  return `${String(d.getDate()).padStart(2, '0')} ${monthShort(d)} ${d.getFullYear()}`;
}

function fmtTons(kg: number) {
  return `${(kg / 1000).toLocaleString('pt-BR', {
    minimumFractionDigits: 1, maximumFractionDigits: 1,
  })} t`;
}

function compactKg(kg: number) {
  if (kg >= 1000) {
    return `${(kg / 1000).toLocaleString('pt-BR', {
      minimumFractionDigits: 1, maximumFractionDigits: 1,
    })} mil`;
  }
  return fmtVol(kg);
}

function noteTimeLabel(ts: number) {
  const d = new Date(ts);
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return d.toDateString() === new Date().toDateString()
    ? `hoje, às ${time}`
    : `${String(d.getDate()).padStart(2, '0')} ${monthShort(d)}, às ${time}`;
}

function lastWorkoutText(ts: number | null) {
  if (!ts) return 'Nenhum treino registrado ainda.';
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(new Date()) - startOfDay(new Date(ts))) / 864e5);
  if (days <= 0) return 'Último treino realizado hoje.';
  if (days === 1) return 'Último treino realizado ontem.';
  return `Último treino realizado há ${days} dias.`;
}

function streakLabel(days: number) {
  if (days <= 0) return 'Sem sequência ativa';
  return `${days} ${days === 1 ? 'dia' : 'dias'} de sequência`;
}

interface WeekBucket {
  label: string;
  volume: number;
  sessions: number;
}

/** Volume das últimas 4 semanas (a última termina hoje). */
function weekBuckets(sessions: Session[]): WeekBucket[] {
  const byDate = new Map<string, { volume: number; sessions: number }>();
  sessions.forEach((s) => {
    const current = byDate.get(s.date) ?? { volume: 0, sessions: 0 };
    current.volume += s.volume;
    current.sessions += 1;
    byDate.set(s.date, current);
  });

  return [3, 2, 1, 0].map((offset, index) => {
    let volume = 0;
    let count = 0;
    for (let i = 0; i < 7; i++) {
      const day = byDate.get(daysAgo(offset * 7 + i));
      if (day) { volume += day.volume; count += day.sessions; }
    }
    return { label: `Semana ${index + 1}`, volume, sessions: count };
  });
}

/* -------------------------------------------------------------------------- */
/* Subcomponentes visuais                                                      */
/* -------------------------------------------------------------------------- */

function VolumeChart({ weeks, compact }: { weeks: WeekBucket[]; compact: boolean }) {
  const max = Math.max(1, ...weeks.map((week) => week.volume));
  const barWidth = compact ? 30 : 44;

  return (
    <View style={s.chart}>
      {weeks.map((week, index) => {
        const isCurrent = index === weeks.length - 1;
        const height = week.volume > 0 ? Math.max(5, (week.volume / max) * 100) : 2;
        return (
          <View key={week.label} style={s.chartCol}>
            <Text style={[s.chartValue, isCurrent && s.chartValueCurrent]}>{compactKg(week.volume)}</Text>
            <View style={s.chartTrack}>
              <View
                style={[
                  s.chartBar,
                  { height: `${height}%`, width: barWidth },
                  isCurrent ? s.chartBarCurrent : s.chartBarIdle,
                ]}
              />
            </View>
            <Text style={[s.chartLabel, isCurrent && s.chartLabelCurrent]}>{week.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

function TabBar({ value, onChange }: { value: Tab; onChange: (tab: Tab) => void }) {
  return (
    <View style={s.tabs}>
      {TABS.map((tab) => {
        const active = tab.key === value;
        return (
          <Pressable
            key={tab.key}
            onPress={() => onChange(tab.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={tab.label}
            style={({ pressed, hovered }: any) => [
              s.tab,
              (hovered || pressed) && !active && s.tabHover,
              active && s.tabActive,
            ]}
          >
            <Text style={[s.tabLabel, active && s.tabLabelActive]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function SectionCard({ children, style }: { children: React.ReactNode; style?: any }) {
  return <View style={[s.card, style]}>{children}</View>;
}

function WorkoutLine({ workout, onOpen, compact }: {
  workout: Workout;
  onOpen: () => void;
  compact?: boolean;
}) {
  const allVideos = workout.items.length > 0 && workout.items.every((item) => !!item.video);
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`Ver treino ${workout.title}`}
      style={({ pressed, hovered }: any) => [s.workoutRow, (hovered || pressed) && s.workoutRowHover]}
    >
      <View style={[s.workoutIcon, compact && s.workoutIconCompact]}>
        <Ionicons name="barbell-outline" size={17} color={WEB.redSoft} />
      </View>
      <View style={s.workoutCopy}>
        <Text style={s.workoutTitle} numberOfLines={1}>{workout.title}</Text>
        <Text style={s.workoutMeta} numberOfLines={1}>
          {workout.items.length} exercícios · ~{estMinutes(workout.items)} min
          {allVideos ? ' · Vídeos ok' : ''}
        </Text>
      </View>
      <Text style={s.workoutLink}>Ver treino →</Text>
    </Pressable>
  );
}

/* Card em grid da aba Treinos, no mesmo visual da tela principal de Treinos. */
function WorkoutCard({ workout, onOpen, columns }: {
  workout: Workout;
  onOpen: () => void;
  columns: number;
}) {
  const withVideo = workout.items.filter((item) => !!getVideoUrl(item.exId, item.video)).length;
  const allVideos = workout.items.length > 0 && withVideo === workout.items.length;
  const category = (workout.focus || 'Treino').toLocaleUpperCase('pt-BR');
  // Desconta o gap de 16px entre as colunas para o grid não quebrar.
  const width = (columns === 1
    ? '100%'
    : `calc(${100 / columns}% - ${(16 * (columns - 1)) / columns}px)`) as any;

  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`Abrir treino ${workout.title}`}
      style={({ pressed, hovered }: any) => [
        s.workoutCard,
        { width, maxWidth: width },
        (hovered || pressed) && s.workoutCardHover,
        pressed && s.workoutCardPressed,
      ]}
    >
      <View style={s.workoutCardCopy}>
        <Text style={s.workoutCardTitle} numberOfLines={2}>
          {workout.title || 'Treino sem título'}
        </Text>
        <Text style={s.workoutCardCategory} numberOfLines={1}>{category}</Text>
      </View>

      <View style={s.workoutMetaRow}>
        <Text style={s.workoutMetaText}>{workout.items.length} exercícios</Text>
        <Text style={s.workoutMetaDot}>·</Text>
        <Text style={s.workoutMetaText}>~{estMinutes(workout.items)} min</Text>
      </View>

      <View style={s.workoutBadgeRow}>
        {allVideos ? (
          <View style={s.workoutVideoBadge}>
            <Ionicons name="checkmark" size={11} color={WEB.green} />
            <Text style={s.workoutVideoBadgeLabel}>Vídeos ok</Text>
          </View>
        ) : (
          <View style={s.workoutVideoBadgeMuted}>
            <Text style={s.workoutVideoBadgeMutedLabel}>
              {workout.items.length ? `${withVideo}/${workout.items.length} vídeos` : 'Sem exercícios'}
            </Text>
          </View>
        )}
      </View>

      <View style={s.workoutCardDivider} />

      <View style={s.workoutCardFooter}>
        <Text style={s.workoutCardLink}>Ver treino →</Text>
      </View>
    </Pressable>
  );
}

/* -------------------------------------------------------------------------- */
/* Tela                                                                        */
/* -------------------------------------------------------------------------- */

export default function StudentDetailWeb() {
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const isDesktop = useIsDesktop();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  const workoutColumns = isDesktop ? 3 : isTablet ? 2 : 1;

  const students = useApp((state) => state.students);
  const workouts = useApp((state) => state.workouts);
  const sessions = useApp((state) => state.sessions);
  const activeStudentId = useApp((state) => state.activeStudentId);
  const role = useApp((state) => state.role);
  const saveNotes = useApp((state) => state.saveNotes);
  const toggleStudentStatus = useApp((state) => state.toggleStudentStatus);
  const deleteStudents = useApp((state) => state.deleteStudents);
  const subscriptionTier = useApp((state) => state.coach.subscriptionTier);

  const canUseNotes = subscriptionTier === 'pro' || subscriptionTier === 'premium';
  const canSeeHistory = subscriptionTier === 'pro' || subscriptionTier === 'premium';
  const historyLocked = role === 'coach' && !canSeeHistory;

  const st: Student | undefined = students.find((student) => student.id === route.params?.studentId)
    ?? students.find((student) => student.id === activeStudentId)
    ?? students[0];

  const initialTab: Tab = TABS.some((tab) => tab.key === route.params?.tab) ? route.params.tab : 'overview';
  const [tab, setTab] = React.useState<Tab>(initialTab);
  const [notes, setNotes] = React.useState(st?.notes ?? '');
  const [notesEditedAt, setNotesEditedAt] = React.useState<number | null>(null);
  const notesRef = React.useRef<TextInput>(null);

  React.useEffect(() => { setNotes(st?.notes ?? ''); }, [st?.id, st?.notes]);

  if (!st) {
    return (
      <View style={s.root}>
        <Screen pad={false}>
          <SafeAreaView style={s.safeArea} edges={['top']}>
            <View style={[s.content, isDesktop && s.contentDesktop]}>
              <Topbar current="Detalhe do aluno" />
              <View style={[s.card, s.emptyCard]}>
                <Ionicons name="person-outline" size={26} color={WEB.dim} />
                <Text style={s.emptyTitle}>Aluno não encontrado</Text>
                <Text style={s.emptyBody}>Selecione um aluno na lista para ver os detalhes.</Text>
                <Pressable onPress={() => nav.navigate('Students')} accessibilityRole="button" style={s.primaryButton}>
                  <Text style={s.primaryButtonLabel}>Voltar para alunos</Text>
                </Pressable>
              </View>
            </View>
          </SafeAreaView>
        </Screen>
      </View>
    );
  }

  /* ------------------------------ Dados reais ----------------------------- */

  const mine = sessions.filter((session) => session.studentId === st.id);
  const assigned = workouts
    .filter((workout) => workout.studentId === st.id)
    .filter((workout, index, list) => list.findIndex((item) => item.id === workout.id) === index)
    .sort((a, b) => b.updatedAt - a.updatedAt);

  const streak = streakOf(st.id, sessions);
  const totalVolume = mine.reduce((total, session) => total + session.volume, 0);
  const rpeValues = mine.map((session) => session.rpeAvg).filter((value): value is number => value != null);
  const rpe = rpeValues.length
    ? (rpeValues.reduce((total, value) => total + value, 0) / rpeValues.length).toLocaleString('pt-BR', {
      minimumFractionDigits: 1, maximumFractionDigits: 1,
    })
    : '—';

  const adherence = Math.max(0, Math.min(100, Math.round(st.adherence ?? 0)));
  const adherenceLabel = st.adherence != null ? `${adherence}%` : '—';

  const weeks = weekBuckets(mine);
  const previousWeek = weeks[weeks.length - 2].volume;
  const currentWeek = weeks[weeks.length - 1].volume;
  const delta = previousWeek > 0 ? ((currentWeek - previousWeek) / previousWeek) * 100 : null;
  const deltaLabel = delta == null
    ? 'Sem base'
    : `${delta >= 0 ? '+' : '−'}${Math.abs(delta).toLocaleString('pt-BR', {
      minimumFractionDigits: 1, maximumFractionDigits: 1,
    })}%`;

  const latestSession = mine.slice().sort((a, b) => b.ts - a.ts)[0] ?? null;
  const history = mine.slice().sort((a, b) => b.ts - a.ts);

  const groups: { label: string; items: Session[] }[] = [];
  history.forEach((session) => {
    const date = new Date(session.ts);
    const label = `${monthShort(date)} ${date.getFullYear()}`;
    const group = groups.find((item) => item.label === label);
    if (group) group.items.push(session); else groups.push({ label, items: [session] });
  });

  const firstName = st.name.trim().split(/\s+/)[0];

  /* ------------------------------- Ações ---------------------------------- */

  const openWorkout = (workout: Workout) => {
    if (role === 'coach') nav.navigate('Builder', { id: workout.id });
    else nav.navigate('WorkoutDetail', { workoutId: workout.id });
  };

  const assignWorkout = () => nav.navigate('Builder', { studentId: st.id });
  const editStudent = () => openModal({ type: 'studentForm', id: st.id });
  const openProgress = () => nav.navigate('Progress', { studentId: st.id });

  const openNotes = () => {
    setTab('notes');
    setTimeout(() => notesRef.current?.focus(), 80);
  };

  const askPause = () => openModal({
    type: 'confirm',
    title: st.status === 'pausado' ? 'Reativar aluno?' : 'Pausar aluno?',
    body: st.status === 'pausado'
      ? `${st.name} voltará a ser considerado ativo no acompanhamento.`
      : `${st.name} ficará marcado como pausado. Você pode reativar a qualquer momento.`,
    confirmLabel: st.status === 'pausado' ? 'Reativar' : 'Pausar',
    onConfirm: () => toggleStudentStatus(st.id),
  });

  const askDelete = () => openModal({
    type: 'confirm',
    title: 'Excluir aluno?',
    body: `${st.name} será removido. Os treinos vinculados ficarão como modelos e a ação pode ser desfeita pelo aviso.`,
    confirmLabel: 'Excluir aluno',
    danger: true,
    onConfirm: async () => { await deleteStudents([st.id]); nav.goBack(); },
  });

  const save = () => {
    void saveNotes(st.id, notes)
      .then(() => setNotesEditedAt(Date.now()))
      .catch(() => {});
  };

  /* ------------------------------- Render --------------------------------- */

  return (
    <View style={s.root}>
      <Screen pad={false}>
        <SafeAreaView style={s.safeArea} edges={['top']}>
          <View style={[s.content, isDesktop && s.contentDesktop]}>
            <Topbar current="Detalhe do aluno" />

            <View style={[s.pageHead, isTablet && s.pageHeadWide]}>
              <View style={s.pageHeadCopy}>
                <Pressable
                  onPress={() => nav.navigate('Students')}
                  accessibilityRole="button"
                  accessibilityLabel="Voltar para alunos"
                  style={({ hovered }: any) => [s.secondaryBreadcrumb, hovered && s.secondaryBreadcrumbHover]}
                >
                  <Text style={s.secondaryCrumb}>ALUNOS</Text>
                  <Text style={s.secondaryCrumbSeparator}>/</Text>
                  <Text style={s.secondaryCrumbActive}>{st.name.toLocaleUpperCase('pt-BR')}</Text>
                </Pressable>
                <Text style={[s.title, isDesktop && s.titleDesktop]}>Evolução em cada detalhe.</Text>
                <Text style={s.subtitle}>Dados que ajudam você a orientar o próximo treino.</Text>
              </View>

              {role === 'coach' && (
                <Pressable
                  onPress={assignWorkout}
                  accessibilityRole="button"
                  accessibilityLabel="Atribuir treino"
                  style={({ pressed, hovered }: any) => [s.primaryButton, (pressed || hovered) && s.primaryButtonHover]}
                >
                  <Ionicons name="add" size={18} color={WEB.text} />
                  <Text style={s.primaryButtonLabel}>Atribuir treino</Text>
                </Pressable>
              )}
            </View>

            {/* Card do aluno */}
            <View style={[s.studentCard, !isTablet && s.studentCardStack]}>
              <View style={s.studentIdentity}>
                {st.avatarUrl ? (
                  <Image key={st.avatarUrl} source={{ uri: st.avatarUrl }} style={s.avatarImage} resizeMode="cover" />
                ) : (
                  <View style={s.avatar}><Text style={s.avatarText}>{initials(st.name)}</Text></View>
                )}

                <View style={s.studentCopy}>
                  <View style={s.nameRow}>
                    <Text style={s.studentName} numberOfLines={1}>{st.name}</Text>
                    <StatusBadge status={st.status} />
                  </View>
                  <Text style={s.studentMeta} numberOfLines={1}>
                    {st.goal} · Desde {fmtSince(st.since)}
                  </Text>
                  <View style={s.streakRow}>
                    <Ionicons
                      name="flame"
                      size={13}
                      color={streak > 0 ? WEB.green : WEB.dim}
                    />
                    <Text style={[s.streakLabel, streak <= 0 && s.streakLabelIdle]}>
                      {streakLabel(streak)}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={[s.studentActions, !isTablet && s.studentActionsStack]}>
                {role === 'coach' && (
                  <Pressable
                    onPress={openProgress}
                    accessibilityRole="button"
                    accessibilityLabel="Ver evolução"
                    style={({ pressed, hovered }: any) => [s.ghostButton, (pressed || hovered) && s.ghostButtonHover]}
                  >
                    <Ionicons name="stats-chart-outline" size={15} color={WEB.muted} />
                    <Text style={s.ghostButtonLabel}>Ver evolução</Text>
                  </Pressable>
                )}
                {role === 'coach' && st.status !== 'pendente' && (
                  <Pressable
                    onPress={askPause}
                    accessibilityRole="button"
                    accessibilityLabel={st.status === 'pausado' ? 'Reativar aluno' : 'Pausar aluno'}
                    style={({ pressed, hovered }: any) => [s.softButton, (pressed || hovered) && s.softButtonHover]}
                  >
                    <Ionicons
                      name={st.status === 'pausado' ? 'play-outline' : 'pause-outline'}
                      size={15}
                      color={WEB.text}
                    />
                    <Text style={s.softButtonLabel}>
                      {st.status === 'pausado' ? 'Reativar aluno' : 'Pausar aluno'}
                    </Text>
                  </Pressable>
                )}
                <Pressable
                  onPress={editStudent}
                  accessibilityRole="button"
                  accessibilityLabel="Editar aluno"
                  style={({ pressed, hovered }: any) => [s.softButton, (pressed || hovered) && s.softButtonHover]}
                >
                  <Ionicons name="create-outline" size={15} color={WEB.text} />
                  <Text style={s.softButtonLabel}>Editar aluno</Text>
                </Pressable>
              </View>
            </View>

            <TabBar value={tab} onChange={setTab} />

            {/* ------------------------------ Visão geral ------------------------------ */}
            {tab === 'overview' && (
              <View style={s.tabContent}>
                <View style={[s.metrics, isDesktop ? s.metricsRow : isTablet ? s.metricsWrap : s.metricsColumn]}>
                  <MetricCard
                    label="Treinos realizados"
                    value={String(mine.length)}
                    hint="sessões concluídas"
                    compact={!isDesktop}
                    style={isDesktop ? s.metricWide : isTablet ? s.metricHalf : undefined}
                  />
                  <MetricCard
                    label="Volume total"
                    value={fmtTons(totalVolume)}
                    hint="carga acumulada"
                    compact={!isDesktop}
                    style={isDesktop ? s.metricWide : isTablet ? s.metricHalf : undefined}
                  />
                  <MetricCard
                    label="RPE médio"
                    value={rpe}
                    hint="esforço percebido"
                    compact={!isDesktop}
                    style={isDesktop ? s.metricWide : isTablet ? s.metricHalf : undefined}
                  />
                  <MetricCard
                    label="Adesão no mês"
                    value={adherenceLabel}
                    hint="consistência do mês"
                    tone="green"
                    compact={!isDesktop}
                    style={isDesktop ? s.metricWide : isTablet ? s.metricHalf : undefined}
                  />
                </View>

                <View style={[s.twoColumns, !isTablet && s.stack]}>
                  <SectionCard style={isTablet ? s.colLeft : undefined}>
                    <View style={s.cardHeadRow}>
                      <View style={s.cardHeadCopy}>
                        <Text style={s.cardTitle}>Volume semanal</Text>
                        <Text style={s.cardSub}>Carga total movimentada · kg</Text>
                      </View>
                      <View style={[s.deltaPill, delta != null && delta < 0 && s.deltaPillNegative]}>
                        <Text style={[s.deltaLabel, delta != null && delta < 0 && s.deltaLabelNegative]}>
                          {deltaLabel}
                        </Text>
                      </View>
                    </View>

                    <VolumeChart weeks={weeks} compact={!isDesktop} />
                  </SectionCard>

                  <SectionCard style={isTablet ? s.colRight : undefined}>
                    <Text style={s.cardTitle}>Constância faz a diferença.</Text>
                    <Text style={s.bigGreen}>{adherenceLabel}</Text>
                    <Text style={s.cardSub}>Adesão aos treinos neste mês</Text>

                    <View style={s.progressTrack}>
                      <View style={[s.progressFill, { width: `${adherence}%` }]} />
                    </View>

                    <Text style={s.streakStrong}>{streakLabel(streak)}</Text>
                    <Text style={s.lastWorkout}>{lastWorkoutText(latestSession?.ts ?? null)}</Text>
                  </SectionCard>
                </View>

                <View style={[s.twoColumns, !isTablet && s.stack]}>
                  <SectionCard style={isTablet ? s.colLeft : undefined}>
                    <View style={s.cardHeadRow}>
                      <Text style={s.cardTitle}>Treinos atribuídos</Text>
                      <Text style={s.cardCount}>{assigned.length} {assigned.length === 1 ? 'treino' : 'treinos'}</Text>
                    </View>

                    {assigned.length ? (
                      <View style={s.workoutList}>
                        {assigned.map((workout) => (
                          <WorkoutLine key={workout.id} workout={workout} onOpen={() => openWorkout(workout)} />
                        ))}
                      </View>
                    ) : (
                      <View style={s.inlineEmpty}>
                        <Ionicons name="barbell-outline" size={22} color={WEB.dim} />
                        <Text style={s.inlineEmptyTitle}>Nenhum treino atribuído</Text>
                        <Text style={s.inlineEmptyBody}>Crie o primeiro treino deste aluno.</Text>
                        {role === 'coach' && (
                          <Pressable onPress={assignWorkout} accessibilityRole="button" style={s.linkButton}>
                            <Text style={s.linkButtonLabel}>+ Atribuir treino</Text>
                          </Pressable>
                        )}
                      </View>
                    )}
                  </SectionCard>

                  <SectionCard style={isTablet ? s.colRight : undefined}>
                    <View style={s.noteIcon}>
                      <Ionicons name="chatbubble-ellipses-outline" size={18} color={WEB.redSoft} />
                    </View>
                    <Text style={s.cardTitle}>Seu olhar também conta.</Text>
                    <Text style={s.noteBody}>
                      Registre observações para personalizar o próximo passo de {firstName}.
                    </Text>
                    <Pressable
                      onPress={openNotes}
                      accessibilityRole="button"
                      accessibilityLabel="Adicionar nota"
                      style={({ pressed, hovered }: any) => [s.linkButton, (pressed || hovered) && s.linkButtonHover]}
                    >
                      <Text style={s.linkButtonLabel}>+ Adicionar nota</Text>
                    </Pressable>
                  </SectionCard>
                </View>
              </View>
            )}

            {/* -------------------------------- Treinos -------------------------------- */}
            {tab === 'workouts' && (
              <View style={s.tabContent}>
                <View style={s.workoutsHead}>
                  <View style={s.cardHeadCopy}>
                    <Text style={s.cardTitle}>Treinos atribuídos</Text>
                    <Text style={s.cardSub}>
                      {assigned.length} {assigned.length === 1 ? 'treino vinculado' : 'treinos vinculados'} a {firstName}
                    </Text>
                  </View>
                  {role === 'coach' && (
                    <Pressable
                      onPress={assignWorkout}
                      accessibilityRole="button"
                      accessibilityLabel="Atribuir treino"
                      style={({ pressed, hovered }: any) => [s.softButton, (pressed || hovered) && s.softButtonHover]}
                    >
                      <Ionicons name="add" size={15} color={WEB.text} />
                      <Text style={s.softButtonLabel}>Atribuir treino</Text>
                    </Pressable>
                  )}
                </View>

                {assigned.length ? (
                  <View style={[s.workoutGrid, !isTablet && s.workoutGridStack]}>
                    {assigned.map((workout) => (
                      <WorkoutCard
                        key={workout.id}
                        workout={workout}
                        columns={workoutColumns}
                        onOpen={() => openWorkout(workout)}
                      />
                    ))}
                  </View>
                ) : (
                  <View style={s.inlineEmpty}>
                    <Ionicons name="barbell-outline" size={22} color={WEB.dim} />
                    <Text style={s.inlineEmptyTitle}>Nenhum treino atribuído</Text>
                    <Text style={s.inlineEmptyBody}>Os treinos publicados aparecem aqui.</Text>
                    {role === 'coach' && (
                      <Pressable
                        onPress={assignWorkout}
                        accessibilityRole="button"
                        accessibilityLabel="Atribuir treino"
                        style={({ pressed, hovered }: any) => [
                          s.primaryButton,
                          (pressed || hovered) && s.primaryButtonHover,
                          s.inlineEmptyButton,
                        ]}
                      >
                        <Ionicons name="add" size={15} color={WEB.text} />
                        <Text style={s.primaryButtonLabel}>Atribuir treino</Text>
                      </Pressable>
                    )}
                  </View>
                )}
              </View>
            )}

            {/* ------------------------------- Histórico ------------------------------- */}
            {tab === 'history' && (
              <View style={s.tabContent}>
                <View style={s.historyHead}>
                  <View style={s.cardHeadCopy}>
                    <Text style={s.historyTitleMain}>Histórico de treinos</Text>
                    <Text style={s.cardSub}>
                      {history.length} {history.length === 1 ? 'sessão registrada' : 'sessões registradas'}
                      {st.adherence != null ? ` · ${adherence}% de adesão` : ''}
                    </Text>
                  </View>

                  <View style={s.historyActions}>
                    <Pressable
                      onPress={() => {
                        if (historyLocked) {
                          openModal({ type: 'loadHistoryPaywall' });
                          return;
                        }
                        nav.navigate('History');
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={historyLocked ? 'Desbloquear histórico completo com Pro' : 'Abrir histórico'}
                      style={({ pressed, hovered }: any) => [s.softButton, (pressed || hovered) && s.softButtonHover]}
                    >
                      <Text style={s.softButtonLabel}>
                        {historyLocked ? 'Desbloquear histórico' : 'Abrir histórico'}
                      </Text>
                      <Ionicons
                        name={historyLocked ? 'lock-closed' : 'arrow-forward'}
                        size={14}
                        color={WEB.muted}
                      />
                    </Pressable>
                  </View>
                </View>

                {groups.length ? groups.map((group) => (
                  <View key={group.label} style={s.historyGroup}>
                    <Text style={s.historyGroupLabel}>{group.label.toLocaleUpperCase('pt-BR')}</Text>
                    <View style={[s.card, s.historyCard]}>
                      {group.items.map((session, index) => {
                        const date = new Date(session.ts);
                        return (
                          <Pressable
                            key={session.id}
                            onPress={() => openModal({ type: 'session', id: session.id })}
                            accessibilityRole="button"
                            accessibilityLabel={`Abrir sessão ${session.title}`}
                            style={({ pressed, hovered }: any) => [
                              s.historyRow,
                              index > 0 && s.historyDivider,
                              (hovered || pressed) && s.historyRowHover,
                            ]}
                          >
                            <View style={s.historyDate}>
                              <Text style={s.historyDay}>{String(date.getDate()).padStart(2, '0')}</Text>
                              <Text style={s.historyMonth}>{monthShort(date)}</Text>
                            </View>
                            <View style={s.historyCopy}>
                              <Text style={s.historyTitle} numberOfLines={1}>{session.title}</Text>
                              <Text style={s.historyMeta} numberOfLines={1}>
                                {fmtVol(session.volume)} kg · RPE {session.rpeAvg ?? '—'} · {Math.max(1, Math.round(session.duration / 60))} min
                              </Text>
                            </View>
                            <View style={[s.sessionBadge, session.partial ? s.sessionBadgePartial : s.sessionBadgeDone]}>
                              <Text style={[s.sessionBadgeLabel, session.partial ? s.sessionBadgeLabelPartial : s.sessionBadgeLabelDone]}>
                                {session.partial ? 'Parcial' : 'Completo'}
                              </Text>
                            </View>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                )) : (
                  <SectionCard style={s.emptyCard}>
                    <Ionicons name="time-outline" size={24} color={WEB.dim} />
                    <Text style={s.emptyTitle}>Nenhuma sessão registrada</Text>
                    <Text style={s.emptyBody}>As sessões concluídas aparecem aqui.</Text>
                  </SectionCard>
                )}
              </View>
            )}

            {/* --------------------------------- Notas --------------------------------- */}
            {tab === 'notes' && (
              <View style={s.tabContent}>
                <SectionCard>
                  <View style={s.notesHead}>
                    <View style={s.notesHeadIcon}>
                      <Ionicons name="chatbubble-ellipses-outline" size={19} color={WEB.redSoft} />
                    </View>
                    <View style={s.cardHeadCopy}>
                      <Text style={s.notesTitle}>
                        {role === 'coach' ? 'Seu olhar também conta.' : 'Notas do seu personal'}
                      </Text>
                      <Text style={s.cardSub}>
                        {role === 'coach'
                          ? `Registre observações para personalizar o próximo passo de ${firstName}.`
                          : 'Observações do seu personal para o seu acompanhamento.'}
                      </Text>
                    </View>
                  </View>

                  {role === 'coach' ? (
                    canUseNotes ? (
                      <View style={s.notesBody}>
                        <TextInput
                          ref={notesRef}
                          value={notes}
                          onChangeText={setNotes}
                          multiline
                          placeholder="Priorize controle na fase excêntrica..."
                          placeholderTextColor={WEB.dim}
                          accessibilityLabel="Notas do aluno"
                          style={s.notesInput}
                        />
                        <View style={s.notesRow}>
                          <Text style={s.notesFoot}>
                            {notesEditedAt
                              ? `Última edição ${noteTimeLabel(notesEditedAt)}`
                              : 'Nenhuma edição registrada'}
                          </Text>
                          <Pressable
                            onPress={save}
                            accessibilityRole="button"
                            accessibilityLabel="Salvar notas"
                            style={({ pressed, hovered }: any) => [
                              s.notesSaveButton,
                              (pressed || hovered) && s.notesSaveButtonHover,
                            ]}
                          >
                            <Ionicons name="checkmark" size={15} color={WEB.text} />
                            <Text style={s.notesSaveButtonLabel}>Salvar notas</Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : (
                      <Pressable
                        onPress={() => openModal({ type: 'notesPaywall' })}
                        accessibilityRole="button"
                        accessibilityLabel="Notas técnicas exclusivas do Pro"
                        style={({ pressed, hovered }: any) => [s.paywall, (pressed || hovered) && s.paywallHover]}
                      >
                        <View style={s.paywallIcon}>
                          <Ionicons name="lock-closed" size={20} color={WEB.redSoft} />
                        </View>
                        <Text style={s.paywallTitle}>Notas técnicas exclusivas do Pro</Text>
                        <Text style={s.paywallBody}>
                          Registre observações por aluno e acompanhe cada ajuste ao longo dos treinos.
                        </Text>
                        <Text style={s.linkButtonLabel}>Fazer upgrade →</Text>
                      </Pressable>
                    )
                  ) : (
                    <View style={s.readOnly}>
                      <Text style={s.readOnlyText}>
                        {st.notes?.trim() || 'Nenhuma nota registrada pelo seu personal.'}
                      </Text>
                    </View>
                  )}

                  {role === 'coach' && (
                    <>
                      <View style={s.notesActions}>
                        <Pressable
                          onPress={askDelete}
                          accessibilityRole="button"
                          accessibilityLabel="Excluir aluno"
                          style={({ pressed, hovered }: any) => [s.softButton, s.dangerButton, (pressed || hovered) && s.dangerButtonHover]}
                        >
                          <Ionicons name="trash-outline" size={15} color="#FB7185" />
                          <Text style={[s.softButtonLabel, s.dangerLabel]}>Excluir aluno</Text>
                        </Pressable>
                      </View>

                      <Pressable
                        onPress={editStudent}
                        accessibilityRole="button"
                        accessibilityLabel="Editar dados do aluno"
                        style={({ pressed, hovered }: any) => [
                          s.editStudentButton,
                          (pressed || hovered) && s.editStudentButtonHover,
                        ]}
                      >
                        <Ionicons name="create-outline" size={16} color="#FB7185" />
                        <Text style={s.editStudentButtonLabel}>Editar dados do aluno</Text>
                      </Pressable>
                    </>
                  )}
                </SectionCard>
              </View>
            )}

            <Text style={s.updatedFoot}>
              Dados atualizados {timeAgo(Date.now() - 60000)} · {st.email}
            </Text>
          </View>
        </SafeAreaView>
      </Screen>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Estilos                                                                     */
/* -------------------------------------------------------------------------- */

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: WEB.bg },
  safeArea: { flex: 1, backgroundColor: WEB.bg },
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 40 },
  contentDesktop: { paddingHorizontal: 32, paddingTop: 12, paddingBottom: 48 },

  /* Cabeçalho --------------------------------------------------------------- */
  pageHead: { marginTop: 24, gap: 18 },
  pageHeadWide: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 24,
    marginTop: 28,
  },
  pageHeadCopy: { flex: 1, minWidth: 0 },
  secondaryBreadcrumb: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
  },
  secondaryBreadcrumbHover: { opacity: 0.75 },
  secondaryCrumb: {
    color: WEB.dim,
    fontFamily: F.bodyB,
    fontSize: 10.5,
    letterSpacing: 1.2,
  },
  secondaryCrumbSeparator: { color: '#3F434B', fontFamily: F.body, fontSize: 10.5 },
  secondaryCrumbActive: {
    color: WEB.muted,
    fontFamily: F.bodyB,
    fontSize: 10.5,
    letterSpacing: 1.2,
    flexShrink: 1,
  },
  title: {
    color: WEB.text,
    fontFamily: F.disp,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '700',
    letterSpacing: -0.4,
    marginTop: 10,
  },
  titleDesktop: { fontSize: 34, lineHeight: 40 },
  subtitle: {
    color: WEB.muted,
    fontFamily: F.body,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 10,
    backgroundColor: WEB.red,
  },
  primaryButtonHover: { backgroundColor: '#BE123C' },
  primaryButtonLabel: { color: WEB.text, fontFamily: F.bodyS, fontSize: 13.5 },

  /* Card do aluno ----------------------------------------------------------- */
  studentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 20,
    marginTop: 24,
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.card,
    flexWrap: 'wrap',
  },
  studentCardStack: { flexDirection: 'column', alignItems: 'stretch', gap: 16 },
  studentIdentity: { flexDirection: 'row', alignItems: 'center', gap: 14, flex: 1, minWidth: 240 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: WEB.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: { width: 56, height: 56, borderRadius: 28 },
  avatarText: { color: WEB.text, fontFamily: F.disp, fontSize: 19, fontWeight: '700' },
  studentCopy: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  studentName: {
    color: WEB.text,
    fontFamily: F.disp,
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  studentMeta: { color: WEB.muted, fontFamily: F.body, fontSize: 13, marginTop: 5 },
  streakRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 7 },
  streakLabel: { color: WEB.green, fontFamily: F.bodyS, fontSize: 12 },
  streakLabelIdle: { color: WEB.dim, fontFamily: F.body },
  studentActions: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
  studentActionsStack: { flexWrap: 'wrap' },

  ghostButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 9,
  },
  ghostButtonHover: { backgroundColor: WEB.hover },
  ghostButtonLabel: { color: WEB.muted, fontFamily: F.bodyM, fontSize: 12.5 },

  softButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: 'transparent',
  },
  softButtonHover: { backgroundColor: WEB.hover, borderColor: '#333741' },
  softButtonPrimary: { backgroundColor: WEB.red, borderColor: WEB.red },
  softButtonLabel: { color: WEB.text, fontFamily: F.bodyS, fontSize: 12.5 },
  dangerButton: { borderColor: 'rgba(251, 113, 133, 0.35)' },
  dangerButtonHover: { backgroundColor: 'rgba(225, 29, 72, 0.08)' },
  dangerLabel: { color: '#FB7185' },

  /* Tabs -------------------------------------------------------------------- */
  tabs: {
    flexDirection: 'row',
    marginTop: 22,
    borderBottomWidth: 1,
    borderBottomColor: WEB.border,
  },
  tab: {
    paddingVertical: 12,
    paddingHorizontal: 2,
    marginRight: 26,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabHover: { borderBottomColor: '#333741' },
  tabActive: { borderBottomColor: WEB.red },
  tabLabel: { color: WEB.muted, fontFamily: F.bodyM, fontSize: 13 },
  tabLabelActive: { color: WEB.text, fontFamily: F.bodyS },

  tabContent: { marginTop: 20 },

  /* Métricas ---------------------------------------------------------------- */
  metrics: { gap: 16 },
  metricsRow: { flexDirection: 'row', alignItems: 'stretch' },
  metricsWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  metricsColumn: { flexDirection: 'column' },
  metricWide: { flex: 1, minWidth: 0 },
  metricHalf: { width: '47%', flexGrow: 1 },

  /* Colunas ----------------------------------------------------------------- */
  twoColumns: { flexDirection: 'row', alignItems: 'stretch', gap: 16, marginTop: 16 },
  stack: { flexDirection: 'column' },
  colLeft: { flexGrow: 65, flexBasis: 0, minWidth: 0 },
  colRight: { flexGrow: 35, flexBasis: 0, minWidth: 0 },

  /* Cards ------------------------------------------------------------------- */
  card: {
    backgroundColor: WEB.card,
    borderWidth: 1,
    borderColor: WEB.border,
    borderRadius: 16,
    padding: 22,
  },
  emptyCard: { alignItems: 'center', gap: 8, marginTop: 28, paddingVertical: 48 },
  emptyTitle: { color: WEB.text, fontFamily: F.bodyS, fontSize: 15, marginTop: 4 },
  emptyBody: { color: WEB.muted, fontFamily: F.body, fontSize: 13, textAlign: 'center' },

  cardHeadRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  cardHeadCopy: { flex: 1, minWidth: 0 },
  cardTitle: {
    color: WEB.text,
    fontFamily: F.disp,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  cardSub: {
    color: WEB.muted,
    fontFamily: F.body,
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 4,
  },
  cardCount: { color: WEB.dim, fontFamily: F.body, fontSize: 12 },

  /* Volume ------------------------------------------------------------------ */
  deltaPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
    backgroundColor: 'rgba(34, 197, 94, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.28)',
  },
  deltaPillNegative: {
    backgroundColor: 'rgba(225, 29, 72, 0.1)',
    borderColor: 'rgba(225, 29, 72, 0.3)',
  },
  deltaLabel: { color: WEB.green, fontFamily: F.bodyB, fontSize: 11 },
  deltaLabelNegative: { color: WEB.redSoft },

  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 12,
    marginTop: 26,
  },
  chartCol: { flex: 1, alignItems: 'center', minWidth: 0 },
  chartValue: { color: WEB.dim, fontFamily: F.bodyM, fontSize: 11, marginBottom: 8 },
  chartValueCurrent: { color: WEB.text, fontFamily: F.bodyS },
  chartTrack: {
    width: '100%',
    height: 138,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  chartBar: { borderRadius: 6 },
  chartBarIdle: { backgroundColor: '#2B2F38' },
  chartBarCurrent: { backgroundColor: WEB.red },
  chartLabel: { color: WEB.dim, fontFamily: F.body, fontSize: 11.5, marginTop: 10 },
  chartLabelCurrent: { color: WEB.muted, fontFamily: F.bodyM },

  /* Constância -------------------------------------------------------------- */
  bigGreen: {
    color: WEB.green,
    fontFamily: F.disp,
    fontSize: 40,
    fontWeight: '700',
    letterSpacing: -1,
    marginTop: 14,
  },
  progressTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: WEB.bar,
    overflow: 'hidden',
    marginTop: 16,
  },
  progressFill: { height: 7, borderRadius: 4, backgroundColor: WEB.green },
  streakStrong: {
    color: WEB.text,
    fontFamily: F.bodyS,
    fontSize: 13,
    marginTop: 18,
  },
  lastWorkout: { color: WEB.dim, fontFamily: F.body, fontSize: 12, marginTop: 4 },

  /* Treinos atribuídos ------------------------------------------------------ */
  workoutList: { marginTop: 8 },
  workoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 6,
    borderRadius: 10,
  },
  workoutRowHover: { backgroundColor: WEB.hover },
  workoutIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(225, 29, 72, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  workoutIconCompact: { width: 34, height: 34 },
  workoutCopy: { flex: 1, minWidth: 0 },
  workoutTitle: { color: WEB.text, fontFamily: F.bodyS, fontSize: 13.5 },
  workoutMeta: { color: WEB.dim, fontFamily: F.body, fontSize: 12, marginTop: 3 },
  workoutLink: { color: WEB.redSoft, fontFamily: F.bodyS, fontSize: 12, flexShrink: 0 },

  /* Grid da aba Treinos ------------------------------------------------------ */
  workoutsHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
  },
  workoutGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    marginTop: 18,
  },
  workoutGridStack: { flexDirection: 'column', flexWrap: 'nowrap', gap: 12 },
  workoutCard: {
    minWidth: 0,
    padding: 18,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.card,
  },
  workoutCardHover: { borderColor: '#333741', backgroundColor: '#171A20' },
  workoutCardPressed: { opacity: 0.95 },
  workoutCardCopy: { minWidth: 0 },
  workoutCardTitle: {
    color: WEB.text,
    fontFamily: F.disp,
    fontSize: 16.5,
    lineHeight: 22,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  workoutCardCategory: {
    color: WEB.redSoft,
    fontFamily: F.bodyB,
    fontSize: 10.5,
    letterSpacing: 1.1,
    marginTop: 7,
  },
  workoutMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 9,
  },
  workoutMetaText: { color: WEB.muted, fontFamily: F.body, fontSize: 12.5 },
  workoutMetaDot: { color: WEB.dim, fontFamily: F.body, fontSize: 12.5 },
  workoutBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  workoutVideoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.28)',
    backgroundColor: 'rgba(34, 197, 94, 0.1)',
  },
  workoutVideoBadgeLabel: { color: WEB.green, fontFamily: F.bodyS, fontSize: 10.5 },
  workoutVideoBadgeMuted: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.input,
  },
  workoutVideoBadgeMutedLabel: { color: WEB.dim, fontFamily: F.bodyM, fontSize: 10.5 },
  workoutCardDivider: { height: 1, backgroundColor: WEB.divider, marginTop: 14, marginBottom: 12 },
  workoutCardFooter: { flexDirection: 'row', alignItems: 'center' },
  workoutCardLink: { color: WEB.redSoft, fontFamily: F.bodyS, fontSize: 12 },

  inlineEmpty: { alignItems: 'center', gap: 6, paddingVertical: 28 },
  inlineEmptyTitle: { color: WEB.muted, fontFamily: F.bodyS, fontSize: 13, marginTop: 2 },
  inlineEmptyBody: { color: WEB.dim, fontFamily: F.body, fontSize: 12 },
  inlineEmptyButton: { marginTop: 10 },

  /* Notas ------------------------------------------------------------------- */
  notesHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  notesHeadIcon: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: 'rgba(225, 29, 72, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  notesTitle: {
    color: WEB.text,
    fontFamily: F.disp,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  noteIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(225, 29, 72, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  noteBody: {
    color: WEB.muted,
    fontFamily: F.body,
    fontSize: 13,
    lineHeight: 20,
    marginTop: 8,
  },
  linkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: 14,
    paddingVertical: 4,
  },
  linkButtonHover: { opacity: 0.75 },
  linkButtonLabel: { color: WEB.redSoft, fontFamily: F.bodyS, fontSize: 12.5 },

  notesBody: { marginTop: 18 },
  notesInput: {
    minHeight: 150,
    color: WEB.text,
    fontFamily: F.body,
    fontSize: 14,
    lineHeight: 21,
    textAlignVertical: 'top',
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.card,
    ...Platform.select({ web: { outlineStyle: 'none' } as any, default: {} }),
  },
  notesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
    marginTop: 12,
  },
  notesFoot: { color: WEB.dim, fontFamily: F.body, fontSize: 11.5 },
  notesSaveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 9,
    backgroundColor: WEB.red,
  },
  notesSaveButtonHover: { backgroundColor: '#BE123C' },
  notesSaveButtonLabel: { color: WEB.text, fontFamily: F.bodyS, fontSize: 12.5 },
  notesActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    marginTop: 22,
    paddingTop: 18,
    borderTopWidth: 1,
    borderTopColor: WEB.divider,
  },
  editStudentButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    minHeight: 42,
    marginTop: 14,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(225, 29, 72, 0.4)',
    backgroundColor: 'rgba(225, 29, 72, 0.1)',
  },
  editStudentButtonHover: { backgroundColor: 'rgba(225, 29, 72, 0.18)' },
  editStudentButtonLabel: { color: WEB.text, fontFamily: F.bodyM, fontSize: 13 },

  readOnly: {
    marginTop: 18,
    padding: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.card,
  },
  readOnlyText: { color: WEB.muted, fontFamily: F.body, fontSize: 13, lineHeight: 20 },

  paywall: {
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 16,
    padding: 18,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(225, 29, 72, 0.3)',
    backgroundColor: 'rgba(225, 29, 72, 0.06)',
  },
  paywallHover: { backgroundColor: 'rgba(225, 29, 72, 0.1)' },
  paywallIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(225, 29, 72, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  paywallTitle: { color: WEB.text, fontFamily: F.bodyS, fontSize: 14 },
  paywallBody: { color: WEB.muted, fontFamily: F.body, fontSize: 12.5, lineHeight: 19 },

  /* Histórico --------------------------------------------------------------- */
  historyHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 16,
    flexWrap: 'wrap',
  },
  historyTitleMain: {
    color: WEB.text,
    fontFamily: F.disp,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  historyActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  historyGroup: { marginBottom: 18 },
  historyGroupLabel: {
    color: WEB.dim,
    fontFamily: F.bodyB,
    fontSize: 10.5,
    letterSpacing: 1.2,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  historyCard: { padding: 0, overflow: 'hidden' },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  historyDivider: { borderTopWidth: 1, borderTopColor: WEB.divider },
  historyRowHover: { backgroundColor: WEB.hover },
  historyDate: {
    width: 44,
    height: 50,
    borderRadius: 10,
    backgroundColor: WEB.bg,
    borderWidth: 1,
    borderColor: WEB.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyDay: { color: WEB.text, fontFamily: F.disp, fontSize: 16, fontWeight: '700' },
  historyMonth: { color: WEB.dim, fontFamily: F.bodyM, fontSize: 9.5, textTransform: 'uppercase' },
  historyCopy: { flex: 1, minWidth: 0 },
  historyTitle: { color: WEB.text, fontFamily: F.bodyS, fontSize: 14 },
  historyMeta: { color: WEB.muted, fontFamily: F.body, fontSize: 12, marginTop: 3 },
  sessionBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  sessionBadgeDone: { backgroundColor: 'rgba(34, 197, 94, 0.1)', borderColor: 'rgba(34, 197, 94, 0.26)' },
  sessionBadgePartial: { backgroundColor: 'rgba(245, 158, 11, 0.1)', borderColor: 'rgba(245, 158, 11, 0.28)' },
  sessionBadgeLabel: { fontFamily: F.bodyS, fontSize: 10.5 },
  sessionBadgeLabelDone: { color: WEB.green },
  sessionBadgeLabelPartial: { color: WEB.amber },

  updatedFoot: {
    color: '#3F434B',
    fontFamily: F.body,
    fontSize: 11,
    marginTop: 22,
    textAlign: 'center',
  },
});
