import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { C, F, S, T, alpha } from '../../theme';
import { useBrandTheme } from '../../hooks/useBrandTheme';
import { useApp, streakOf } from '../../state/appStore';
import { estMinutes, fmtDate, fmtVol, mmss, monthShort, timeAgo } from '../../domain/library';
import { WORKOUT_DAYS, Session, Workout } from '../../domain/types';
import { Avatar, Btn, Card, Chip, Empty, Input, Row, Screen, SectionHead } from '../../components/ui';
import { openModal } from '../../state/uiStore';

type Tab = 'overview' | 'workouts' | 'history' | 'notes';

const TABS: { key: Tab; label: string }[] = [
  { key: 'overview', label: 'Visão geral' },
  { key: 'workouts', label: 'Treinos' },
  { key: 'history', label: 'Sessões' },
  { key: 'notes', label: 'Notas' },
];

const STATUS_LABEL: Record<string, string> = {
  ativo: 'Ativo', pendente: 'Pendente', pausado: 'Pausado',
};

const WEEK_LABELS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'] as const;
const ASSIGNED_DAY_STYLE: Record<string, { background: string; foreground: string }> = {
  monday: { background: 'rgba(225,29,72,0.15)', foreground: '#E11D48' },
  tuesday: { background: 'rgba(59,130,246,0.15)', foreground: '#3B82F6' },
  wednesday: { background: 'rgba(34,197,94,0.15)', foreground: '#22C55E' },
  thursday: { background: 'rgba(245,158,11,0.15)', foreground: '#F59E0B' },
  friday: { background: 'rgba(168,85,247,0.15)', foreground: '#A855F7' },
  saturday: { background: 'rgba(107,114,128,0.15)', foreground: '#6B7280' },
  sunday: { background: 'rgba(107,114,128,0.15)', foreground: '#6B7280' },
  default: { background: 'rgba(107,114,128,0.15)', foreground: '#6B7280' },
};
const ASSIGNED_DAY_LABEL: Record<string, string> = {
  monday: 'Seg', tuesday: 'Ter', wednesday: 'Qua', thursday: 'Qui',
  friday: 'Sex', saturday: 'Sáb', sunday: 'Dom',
};

function dateKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function fmtSince(since: string) {
  const d = new Date(`${since.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return since;
  return `${d.getDate()} ${monthShort(d)} ${d.getFullYear()}`;
}

function fmtTon(kg: number) {
  return `${(kg / 1000).toLocaleString('pt-BR', {
    minimumFractionDigits: 1, maximumFractionDigits: 1,
  })} t`;
}

function noteTimeLabel(ts: number) {
  const d = new Date(ts);
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return d.toDateString() === new Date().toDateString()
    ? `hoje, às ${time}`
    : `${fmtDate(ts)}, às ${time}`;
}

function dayLabel(value: Workout['dayOfWeek'] | null | undefined) {
  return WORKOUT_DAYS.find((d) => d.value === value)?.label ?? 'Sem dia definido';
}

function VolumeBars({ data }: { data: { key: string; label: string; n: number; isToday: boolean }[] }) {
  const { primary } = useBrandTheme();
  const max = Math.max(1, ...data.map((d) => d.n));
  const bars = React.useMemo(() => data.map((d) => StyleSheet.create({
    bar: {
      height: `${Math.max(4, (d.n / max) * 100)}%`,
      backgroundColor: d.isToday ? primary : '#262A33',
    },
  }).bar), [data, max, primary]);

  return (
    <View style={ss.chart}>
      <Text style={ss.chartUnit}>kg</Text>
      <View style={ss.chartBars}>
        {data.map((d, i) => (
          <View key={d.key} style={ss.chartCol}>
            <View style={[ss.chartBar, bars[i]]} />
            <Text style={ss.chartDay}>{d.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function WorkoutRow({ workout, onPress, subtitle }: {
  workout: Workout;
  onPress: () => void;
  subtitle?: string;
}) {
  const { primary } = useBrandTheme();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [ss.row, pressed && { opacity: 0.7 }]}>
      <View style={[ss.workoutIcon, { backgroundColor: alpha(primary, 0.12) }]}><Ionicons name="barbell-outline" size={15} color={primary} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[T.h3, { fontSize: 13.5 }]} numberOfLines={1}>{workout.title}</Text>
        <Text style={[T.tiny, { marginTop: 2 }]} numberOfLines={1}>
          {subtitle ?? `${workout.items.length} exercícios • ~${estMinutes(workout.items)} min`}
        </Text>
      </View>
      <Chip label={dayLabel(workout.dayOfWeek)} color={primary} />
    </Pressable>
  );
}

/** Card premium da aba Treinos. Apenas apresentação: dados e navegação continuam
 *  sendo os mesmos do WorkoutRow usado nas demais abas. */
function WorkoutPremiumCard({ workout, onPress, author }: {
  workout: Workout;
  onPress: () => void;
  author: string;
}) {
  const focus = workout.focus?.trim() || 'Treino';
  const key = focus.toLocaleLowerCase('pt-BR');
  const focusStyle = key === 'hipertrofia'
    ? ss.focusHyper
    : key === 'força' || key === 'forca'
      ? ss.focusStrength
      : ss.focusNeutral;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Abrir treino ${workout.title}`}
      style={({ pressed }) => [ss.premiumCard, pressed && ss.premiumCardPressed]}
    >
      <View style={ss.premiumHeader}>
        <Text style={ss.premiumTitle} numberOfLines={2}>{workout.title}</Text>
        {workout.items.length > 0 && (
          <Ionicons name="checkmark-circle" size={20} color="#22C55E" style={ss.premiumCheck} />
        )}
      </View>

      <View style={[ss.focusPill, focusStyle]}>
        <Text style={[ss.focusLabel, focusStyle]} numberOfLines={1}>{focus}</Text>
      </View>

      <Text style={ss.premiumMeta} numberOfLines={1}>
        {workout.items.length} exercícios • ~{estMinutes(workout.items)} min
      </Text>

      <Text style={ss.premiumFooter} numberOfLines={1}>
        {author} • Editado {timeAgo(workout.updatedAt)}
      </Text>
    </Pressable>
  );
}

/** Tela autônoma "Detalhes do aluno" — Figma 09 a 12 · Aluno. */
export default function StudentDetail() {
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const { primary } = useBrandTheme();
  const { students, workouts, sessions, activeStudentId, role, saveNotes, toggleStudentStatus, deleteStudents } = useApp();
  const subscriptionTier = useApp((s) => s.coach.subscriptionTier);
  const canUseNotes = subscriptionTier === 'pro' || subscriptionTier === 'premium';
  const canSeeLoadHistory = subscriptionTier === 'pro' || subscriptionTier === 'premium';
  const historyLocked = role === 'coach' && !canSeeLoadHistory;

  const st = students.find((s) => s.id === route.params?.studentId)
    ?? students.find((s) => s.id === activeStudentId)
    ?? students[0];

  const [tab, setTab] = React.useState<Tab>('overview');
  const [notes, setNotes] = React.useState(st?.notes ?? '');
  const [notesEditedAt, setNotesEditedAt] = React.useState<number | null>(null);
  React.useEffect(() => { setNotes(st?.notes ?? ''); }, [st?.id, st?.notes]);

  const adherencePct = Math.max(0, Math.min(100, st?.adherence ?? 0));
  const adherenceFill = React.useMemo(
    () => StyleSheet.create({ fill: { width: `${adherencePct}%` } }).fill,
    [adherencePct],
  );

  if (!st) {
    return (
      <Screen>
        <Card><Empty icon="person-outline" title="Aluno não encontrado" body="Selecione um aluno na lista para ver os detalhes." /></Card>
      </Screen>
    );
  }

  const mine = sessions.filter((s) => s.studentId === st.id);
  const seenWorkoutIds = new Set<string>();
  const assigned = workouts
    .filter((w) => w.studentId === st.id)
    .filter((w) => {
      if (seenWorkoutIds.has(w.id)) return false;
      seenWorkoutIds.add(w.id);
      return true;
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const assignedNameCounts = assigned.reduce((counts, workout) => {
    const key = workout.title.trim().toLocaleLowerCase('pt-BR');
    counts.set(key, (counts.get(key) ?? 0) + 1);
    return counts;
  }, new Map<string, number>());
  const streak = streakOf(st.id, sessions);
  const today = new Date();
  const todayIndex = (today.getDay() + 6) % 7;
  const startOfWeek = new Date(today);
  startOfWeek.setHours(0, 0, 0, 0);
  startOfWeek.setDate(today.getDate() - todayIndex);
  const weekVolume = WEEK_LABELS.map((label, index) => {
    const dayDate = new Date(startOfWeek);
    dayDate.setDate(startOfWeek.getDate() + index);
    const key = dateKey(dayDate);
    return {
      key,
      label,
      n: mine.filter((session) => session.date === key).reduce((total, session) => total + (session.volume ?? 0), 0),
      isToday: index === todayIndex,
    };
  });
  const currentVolume = weekVolume.reduce((a, d) => a + d.n, 0);
  const previousWeekStart = new Date(startOfWeek);
  previousWeekStart.setDate(startOfWeek.getDate() - 7);
  const previousVolume = WEEK_LABELS.reduce((total, _, index) => {
    const date = new Date(previousWeekStart);
    date.setDate(previousWeekStart.getDate() + index);
    const key = dateKey(date);
    return total + mine.filter((session) => session.date === key).reduce((sum, session) => sum + (session.volume ?? 0), 0);
  }, 0);
  const delta = previousVolume > 0 ? ((currentVolume - previousVolume) / previousVolume) * 100 : null;
  const totalVolume = mine.reduce((a, s) => a + s.volume, 0);
  const rpeValues = mine.map((s) => s.rpeAvg).filter((v): v is number => v != null);
  const rpe = rpeValues.length
    ? (rpeValues.reduce((a, v) => a + v, 0) / rpeValues.length).toLocaleString('pt-BR', {
      minimumFractionDigits: 1, maximumFractionDigits: 1,
    })
    : '—';
  const history = mine.slice().sort((a, b) => b.ts - a.ts);
  const groups: { label: string; items: Session[] }[] = [];
  history.forEach((s) => {
    const d = new Date(s.ts);
    const label = `${monthShort(d)} ${d.getFullYear()}`;
    const group = groups.find((g) => g.label === label);
    if (group) group.items.push(s); else groups.push({ label, items: [s] });
  });

  const openWorkout = (w: Workout) => {
    if (role === 'coach') nav.navigate('Builder', { id: w.id });
    else nav.navigate('WorkoutDetail', { workoutId: w.id });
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

  return (
    <Screen padTop={S.sm}>
      <Card style={ss.profileCard}>
        <Row gap={10} style={ss.profileRow}>
          {st.avatarUrl ? (
            <Image key={st.avatarUrl} source={{ uri: st.avatarUrl }} style={ss.profileAvatarImage} resizeMode="cover" />
          ) : (
            <Avatar name={st.name} id={st.id} size={44} />
          )}
          <View style={ss.profileInfo}>
            <Text style={T.h2} numberOfLines={1}>{st.name}</Text>
            <Text style={[T.tiny, ss.profileSince]}>Desde {fmtSince(st.since)}</Text>
            <Row gap={6} style={ss.profileChips}>
              <Chip
                label={STATUS_LABEL[st.status] ?? st.status}
                color={st.status === 'ativo' ? C.green : st.status === 'pendente' ? C.amber : C.dim}
                filled
              />
              <Chip label={`${st.goal} • ${streak} dias de sequência`} />
            </Row>
            {role === 'coach' && (
              <View style={ss.profileActionRow}>
                <Btn
                  label="Ver evolução"
                  icon="stats-chart-outline"
                  size="sm"
                  variant="secondary"
                  style={ss.evolutionButton}
                  onPress={() => nav.navigate('Progress', { studentId: st.id })}
                />
                {st.status !== 'pendente' && (
                  <Btn
                    label={st.status === 'pausado' ? 'Reativar aluno' : 'Pausar aluno'}
                    icon={st.status === 'pausado' ? 'play-outline' : 'pause-outline'}
                    size="sm"
                    variant="quiet"
                    style={ss.evolutionButton}
                    onPress={askPause}
                  />
                )}
              </View>
            )}
          </View>
        </Row>
      </Card>

      <View style={ss.tabs}>
        {TABS.map((t) => (
          <Pressable
            key={t.key}
            onPress={() => setTab(t.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t.key }}
            style={({ pressed }) => [ss.tab, pressed && { opacity: 0.7 }]}
          >
            <Text style={[ss.tabLabel, tab === t.key && ss.tabLabelActive, tab === t.key && { color: primary }]} numberOfLines={1}>{t.label}</Text>
            {tab === t.key ? <View style={[ss.underline, { backgroundColor: primary }]} /> : null}
          </Pressable>
        ))}
      </View>

      {tab === 'overview' ? (
        <View style={ss.overview}>
          <View style={ss.metricGrid}>
            <View style={ss.metricCard}>
              <Text style={ss.metricValue}>{mine.length}</Text>
              <Text style={ss.metricLabel}>Treinos</Text>
            </View>
            <View style={ss.metricCard}>
              <Text style={ss.metricValue}>{fmtTon(totalVolume)}</Text>
              <Text style={ss.metricLabel}>Volume total</Text>
            </View>
            <View style={ss.metricCard}>
              <Text style={ss.metricValue}>{rpe}</Text>
              <Text style={ss.metricLabel}>RPE médio</Text>
            </View>
          </View>

          <View style={ss.surfaceCard}>
            <View style={ss.adherenceHeader}>
              <Text style={ss.adherenceTitle}>Adesão no mês</Text>
              <Text style={ss.adherenceValue}>{st.adherence != null ? `${st.adherence}%` : '—'}</Text>
            </View>
            <View style={ss.progressTrack}>
              <View style={[ss.progressFill, adherenceFill]} />
            </View>
          </View>

          <View style={ss.sectionHeader}>
            <Text style={ss.sectionTitle}>Volume semanal</Text>
            <View style={[
              ss.volumeBadge,
              delta != null && delta >= 0 ? ss.volumeBadgePositive : null,
            ]}>
              <Text style={[
                ss.volumeBadgeLabel,
                delta != null && delta >= 0 ? ss.volumeBadgeLabelPositive : null,
              ]}>
                {delta == null
                  ? 'Sem base anterior'
                  : `${delta >= 0 ? '+' : ''}${Math.abs(delta).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`}
              </Text>
            </View>
          </View>
          <View style={ss.chartCard}>
            <VolumeBars data={weekVolume} />
            <Text style={ss.chartCaption}>{fmtVol(currentVolume)} kg nesta semana</Text>
          </View>

          <View style={ss.sectionHeader}>
            <Text style={ss.workoutsTitle}>Treinos atribuídos</Text>
            <Text style={ss.workoutsCount}>{assigned.length} treino(s)</Text>
          </View>
          {assigned.length ? (
            <View>
              {assigned.map((item) => {
                const dayKey = item.dayOfWeek ?? '';
                const dayStyle = dayKey === 'monday'
                  ? { background: alpha(primary, 0.15), foreground: primary }
                  : ASSIGNED_DAY_STYLE[dayKey] ?? ASSIGNED_DAY_STYLE.default;
                const day = ASSIGNED_DAY_LABEL[dayKey] ?? 'Sem dia definido';
                const exerciseCount = item.items?.length ?? 0;
                const titleKey = item.title.trim().toLocaleLowerCase('pt-BR');
                const isCopy = (assignedNameCounts.get(titleKey) ?? 0) > 1;
                const meta = exerciseCount
                  ? `${day} • ${exerciseCount} ${exerciseCount === 1 ? 'exercício' : 'exercícios'}`
                  : day;

                return (
                  <Pressable
                    key={item.id}
                    onPress={() => openWorkout(item)}
                    accessibilityRole="button"
                    accessibilityLabel={`Abrir treino ${item.title}`}
                    style={({ pressed }) => [ss.assignedCard, pressed && ss.assignedPressed]}
                  >
                    <View style={[ss.assignedIcon, { backgroundColor: dayStyle.background }]}>
                      <Ionicons name="barbell" size={20} color={dayStyle.foreground} />
                    </View>
                    <View style={[ss.assignedCopy, isCopy && ss.assignedCopyWithBadge]}>
                      <Text style={ss.assignedName} numberOfLines={1}>{item.title}</Text>
                      <Text style={ss.assignedMeta} numberOfLines={1}>{meta}</Text>
                    </View>
                    {isCopy && (
                      <View style={ss.assignedCopyBadge}>
                        <Text style={ss.assignedCopyBadgeLabel}>cópia</Text>
                      </View>
                    )}
                    <Ionicons name="chevron-forward" size={18} color="#6B7280" />
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <View style={[ss.surfaceCard, ss.assignedEmpty]}>
              <Text style={ss.assignedEmptyText}>Nenhum treino atribuído</Text>
            </View>
          )}
        </View>
      ) : null}

      {tab === 'workouts' ? (
        <>
          <SectionHead
            title={`${assigned.length} treinos atribuídos`}
            right={role === 'coach'
              ? <Btn label="Criar treino" icon="add" size="sm" onPress={() => nav.navigate('Builder', { studentId: st.id })} />
              : <Btn label="Ver meus treinos" icon="chevron-forward" size="sm" variant="quiet" onPress={() => nav.navigate('Plans')} />}
          />
          {assigned.length ? (
            <View>
              {assigned.map((item) => (
                <WorkoutPremiumCard
                  key={item.id}
                  workout={item}
                  author={st.name}
                  onPress={() => openWorkout(item)}
                />
              ))}
            </View>
          ) : (
            <Card>
              <Empty icon="barbell-outline" title="Nenhum treino atribuído" body="Os treinos publicados aparecem aqui." />
            </Card>
          )}
        </>
      ) : null}

      {tab === 'history' ? (
        <>
          <Row gap={8} style={ss.sessionsHeader}>
            <Text style={ss.sessionsTitle}>Sessões</Text>
            <Row gap={6} style={ss.sessionsActions}>
              <Btn
                label={historyLocked ? 'Desbloquear histórico' : 'Abrir histórico'}
                icon={historyLocked ? 'lock-closed' : 'chevron-forward'}
                size="sm"
                variant="quiet"
                onPress={() => {
                  if (historyLocked) {
                    openModal({ type: 'loadHistoryPaywall' });
                    return;
                  }
                  nav.navigate('History');
                }}
              />
            </Row>
          </Row>
          {groups.length ? groups.map((group) => (
            <View key={group.label}>
              <Text style={ss.sessionGroupLabel}>{group.label}</Text>
              <View>
                {group.items.map((s) => (
                  <Pressable
                    key={s.id}
                    onPress={() => openModal({ type: 'session', id: s.id })}
                    accessibilityRole="button"
                    style={({ pressed }) => [ss.sessionCard, pressed && ss.sessionPressed]}
                  >
                    <View style={ss.sessionRow}>
                      <View style={ss.sessionDate}>
                        <Text style={ss.sessionDay}>
                          {String(new Date(s.ts).getDate()).padStart(2, '0')}
                        </Text>
                        <Text style={ss.sessionMonth}>{monthShort(new Date(s.ts))}</Text>
                      </View>
                      <View style={ss.sessionInfo}>
                        <Text style={[T.h3, ss.sessionTitle]} numberOfLines={1}>{s.title}</Text>
                        <Text style={[T.tiny, ss.sessionMeta]} numberOfLines={1}>
                          {mmss(s.duration)} · {fmtVol(s.volume)} kg · RPE {s.rpeAvg ?? '—'}
                        </Text>
                      </View>
                      <Chip label={s.partial ? 'Parcial' : 'Completo'} color={s.partial ? C.amber : C.green} filled />
                    </View>
                  </Pressable>
                ))}
              </View>
            </View>
          )) : (
            <Card><Empty icon="time-outline" title="Nenhuma sessão registrada" body="As sessões concluídas aparecem aqui." /></Card>
          )}
          <Text style={ss.sessionsFooter}>
            {st.adherence != null
              ? `${history.length} sessões no total • ${st.adherence}% de adesão`
              : `${history.length} sessões no total`}
          </Text>
        </>
      ) : null}

      {tab === 'notes' ? (
        <View style={ss.notesSection}>
          <View style={ss.notesHeader}>
            <Text style={ss.notesTitle}>
              {role === 'coach' ? 'Notas do acompanhamento' : 'Notas do seu personal'}
            </Text>
            <Text style={ss.notesSubtitle}>
              {role === 'coach' ? 'Visíveis apenas para você' : 'Somente leitura'}
            </Text>
          </View>

          {role === 'coach' ? (
            <>
              {canUseNotes ? (
                <>
                  <Input
                    value={notes}
                    onChangeText={setNotes}
                    multiline
                    placeholder="Priorize controle na fase excêntrica..."
                    placeholderTextColor="#8E8E93"
                    style={ss.notesInput}
                  />

                  <Pressable
                    onPress={() => {
                      void saveNotes(st.id, notes)
                        .then(() => setNotesEditedAt(Date.now()))
                        .catch(() => {});
                    }}
                    accessibilityRole="button"
                    style={({ pressed }) => [ss.saveNotesButton, { backgroundColor: primary }, pressed && ss.saveNotesPressed]}
                  >
                    <Text style={ss.saveNotesLabel}>Salvar notas</Text>
                  </Pressable>
                </>
              ) : (
                <Pressable
                  onPress={() => openModal({ type: 'notesPaywall' })}
                  accessibilityRole="button"
                  accessibilityLabel="Notas técnicas exclusivas do Pro"
                  style={({ pressed }) => [ss.notesLockedCard, pressed && ss.notesLockedPressed]}
                >
                  <View style={ss.notesLockedIcon}>
                    <Ionicons name="lock-closed" size={20} color={primary} />
                  </View>
                  <Text style={ss.notesLockedTitle}>Notas técnicas exclusivas do Pro</Text>
                  <Text style={ss.notesLockedBody}>
                    Registre observações por aluno e acompanhe cada ajuste ao longo dos treinos.
                  </Text>
                  <View style={[ss.notesLockedCta, { backgroundColor: primary }]}>
                    <Text style={ss.notesLockedCtaLabel}>Fazer Upgrade</Text>
                    <Ionicons name="arrow-forward" size={14} color="#FFFFFF" />
                  </View>
                </Pressable>
              )}

              <View style={ss.notesActions}>
                <Pressable
                  onPress={askDelete}
                  accessibilityRole="button"
                  style={({ pressed }) => [ss.secondaryButton, ss.deleteButton, pressed && ss.secondaryPressed]}
                >
                  <View style={ss.secondaryInner}>
                    <Ionicons name="trash-outline" size={17} color="#FF3B4E" />
                    <Text style={[ss.secondaryLabel, ss.deleteLabel]} numberOfLines={1}>
                      Excluir aluno
                    </Text>
                  </View>
                </Pressable>
              </View>

              <Text style={ss.notesFooter}>
                {notesEditedAt ? `Última edição ${noteTimeLabel(notesEditedAt)}` : 'Nenhuma edição registrada nesta sessão.'}
              </Text>

              <Pressable
                onPress={() => openModal({ type: 'studentForm', id: st.id })}
                accessibilityRole="button"
                accessibilityLabel="Editar dados do aluno"
                style={({ pressed }) => [ss.editStudentButton, pressed && ss.editStudentButtonPressed]}
              >
                <Ionicons name="create-outline" size={16} color="#FB7185" />
                <Text style={ss.editStudentButtonLabel}>Editar dados do aluno</Text>
              </Pressable>
            </>
          ) : (
            <View style={ss.readOnlyCard}>
              <Text style={ss.readOnlyText}>
                {st.notes?.trim() || 'Nenhuma nota registrada pelo seu personal.'}
              </Text>
            </View>
          )}
        </View>
      ) : null}
    </Screen>
  );
}

const ss = StyleSheet.create({
  tabs: {
    flexDirection: 'row',
    marginTop: S.lg,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  tab: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  tabLabel: { fontFamily: F.bodyS, fontSize: 12.5, color: C.mut, textAlign: 'center' },
  tabLabelActive: { fontFamily: F.bodyB, color: C.brand },
  underline: { position: 'absolute', left: 8, right: 8, bottom: -1, height: 2, borderRadius: 2, backgroundColor: C.brand },
  workoutIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: alpha(C.brand, 0.12),
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: C.line,
  },

  // Cards premium da aba Treinos — valores exatos do Figma.
  premiumCard: {
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  premiumCardPressed: { opacity: 0.88 },
  premiumHeader: { paddingRight: 28 },
  premiumTitle: {
    color: '#FFFFFF',
    fontFamily: F.bodyB,
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
  },
  premiumCheck: { position: 'absolute', top: 0, right: 0 },
  focusPill: {
    alignSelf: 'flex-start',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  focusLabel: {
    fontFamily: F.bodyS,
    fontSize: 12,
    fontWeight: '600',
  },
  focusHyper: { backgroundColor: 'rgba(232, 17, 45, 0.15)', color: '#E8112D' },
  focusStrength: { backgroundColor: 'rgba(34, 197, 94, 0.15)', color: '#22C55E' },
  focusNeutral: { backgroundColor: 'rgba(142, 142, 147, 0.15)', color: '#8E8E93' },
  premiumMeta: {
    color: '#8E8E93',
    fontFamily: F.body,
    fontSize: 14,
    marginTop: 8,
  },
  premiumFooter: {
    color: '#6B7280',
    fontFamily: F.body,
    fontSize: 12,
    marginTop: 12,
  },

  // Aba Notas — superfícies e ações com acabamento premium.
  notesSection: { width: '100%' },
  notesHeader: { marginBottom: 16 },
  notesTitle: {
    color: '#FFFFFF',
    fontFamily: F.bodyB,
    fontSize: 20,
    fontWeight: '700',
  },
  notesSubtitle: {
    color: '#8E8E93',
    fontFamily: F.body,
    fontSize: 14,
    fontWeight: '400',
    marginTop: 4,
  },
  sessionsHeader: {
    marginTop: S.md,
    marginBottom: S.sm,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sessionsActions: {
    alignItems: 'center',
  },
  sessionsTitle: {
    fontFamily: F.disp,
    fontSize: 20,
    fontWeight: '700',
    color: C.text,
    flexShrink: 1,
  },
  sessionGroupLabel: {
    fontFamily: F.bodyB,
    fontSize: 12,
    color: '#8E8E93',
    marginTop: 10,
    marginBottom: 6,
  },
  sessionCard: {
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  sessionPressed: { opacity: 0.88 },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sessionDate: { width: 56, alignItems: 'center' },
  sessionDay: {
    color: '#8E8E93', fontFamily: F.bodyB, fontSize: 14, fontWeight: '700',
  },
  sessionMonth: {
    color: '#8E8E93', fontFamily: F.bodyS, fontSize: 11, marginTop: 2,
  },
  sessionInfo: { flex: 1, minWidth: 0 },
  sessionTitle: {
    color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 13.5, fontWeight: '600',
  },
  sessionMeta: {
    color: '#8E8E93', fontFamily: F.bodyS, fontSize: 11.5, marginTop: 3,
  },
  sessionsFooter: {
    fontFamily: F.body,
    fontSize: 12,
    color: '#8E8E93',
    marginTop: 12,
  },
  notesLockedCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#2A2B30',
    backgroundColor: '#141519',
    alignItems: 'center',
    paddingVertical: 22,
    paddingHorizontal: 18,
    marginBottom: 18,
  },
  notesLockedPressed: { opacity: 0.88 },
  notesLockedIcon: {
    width: 42, height: 42, borderRadius: 21,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(232, 17, 45, 0.12)', borderWidth: 1, borderColor: '#E8112D',
  },
  notesLockedTitle: {
    color: '#FFFFFF', fontFamily: F.disp, fontSize: 15, fontWeight: '700',
    textAlign: 'center', marginTop: 10,
  },
  notesLockedBody: {
    color: '#8E8E93', fontFamily: F.body, fontSize: 12, lineHeight: 17,
    textAlign: 'center', marginTop: 6,
  },
  notesLockedCta: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    borderRadius: 10, backgroundColor: '#E8112D',
    paddingHorizontal: 14, paddingVertical: 8, marginTop: 12,
  },
  notesLockedCtaLabel: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 12, fontWeight: '600' },
  notesInput: {
    backgroundColor: '#1C1D22',
    borderWidth: 0,
    borderRadius: 12,
    padding: 16,
    minHeight: 120,
    color: '#E0E0E0',
    fontFamily: F.body,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  saveNotesButton: {
    width: '100%',
    height: 50,
    borderRadius: 12,
    backgroundColor: '#E8112D',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 24,
  },
  saveNotesPressed: { opacity: 0.88 },
  saveNotesLabel: {
    color: '#FFFFFF',
    fontFamily: F.bodyS,
    fontSize: 16,
    fontWeight: '600',
  },
  notesActions: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  secondaryButton: {
    flex: 1,
    minWidth: 0,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#2A2B30',
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteButton: { borderColor: '#2A2B30' },
  secondaryPressed: { opacity: 0.72 },
  secondaryInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 8,
  },
  secondaryLabel: {
    color: '#FFFFFF',
    fontFamily: F.bodyS,
    fontSize: 13,
    fontWeight: '600',
  },
  deleteLabel: { color: '#FF3B4E' },
  notesFooter: {
    color: '#6B7280',
    fontFamily: F.body,
    fontSize: 12,
    marginTop: 16,
  },
  editStudentButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    minHeight: 42,
    paddingHorizontal: 14,
    marginTop: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(225, 29, 72, 0.4)',
    backgroundColor: 'rgba(225, 29, 72, 0.1)',
  },
  editStudentButtonPressed: { backgroundColor: 'rgba(225, 29, 72, 0.18)' },
  editStudentButtonLabel: {
    color: '#FFFFFF',
    fontFamily: F.bodyS,
    fontSize: 13,
  },
  readOnlyCard: {
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 12,
    padding: 16,
    minHeight: 120,
  },
  readOnlyText: {
    color: '#E0E0E0',
    fontFamily: F.body,
    fontSize: 14,
    lineHeight: 21,
  },

  // Aba Visão geral — dashboard compacto.
  profileCard: { paddingVertical: 10, paddingHorizontal: 14 },
  profileRow: { gap: 10, alignItems: 'flex-start' },
  profileAvatarImage: {
    width: 44, height: 44, borderRadius: 13,
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
  },
  profileInfo: { flex: 1, minWidth: 0 },
  profileSince: { marginTop: 0 },
  profileChips: { marginTop: 5, flexWrap: 'wrap' },
  profileActionRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 6 },
  evolutionButton: {
    alignSelf: 'flex-start',
    minHeight: 32,
    paddingVertical: 5,
  },
  overview: { width: '100%', gap: 12, marginTop: S.md },
  metricGrid: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  metricCard: {
    flex: 1,
    minWidth: 96,
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 12,
    padding: 12,
  },
  metricValue: {
    color: '#FFFFFF',
    fontFamily: F.bodyB,
    fontSize: 24,
    fontWeight: '700',
  },
  metricLabel: {
    color: '#8E8E93',
    fontFamily: F.body,
    fontSize: 12,
    fontWeight: '400',
    marginTop: 4,
  },
  surfaceCard: {
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 12,
    padding: 16,
  },
  adherenceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  adherenceTitle: {
    color: '#8E8E93',
    fontFamily: F.bodyS,
    fontSize: 13,
  },
  adherenceValue: {
    color: '#22C55E',
    fontFamily: F.bodyB,
    fontSize: 16,
    fontWeight: '700',
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#2A2B30',
    marginTop: 12,
    overflow: 'hidden',
  },
  progressFill: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#22C55E',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitle: {
    color: '#FFFFFF',
    fontFamily: F.bodyB,
    fontSize: 16,
    fontWeight: '700',
  },
  volumeBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: '#2A2B30',
  },
  volumeBadgePositive: { backgroundColor: 'rgba(34, 197, 94, 0.15)' },
  volumeBadgeLabel: {
    color: '#8E8E93',
    fontFamily: F.bodyS,
    fontSize: 11,
  },
  volumeBadgeLabelPositive: { color: '#22C55E' },
  chartCard: {
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 12,
    padding: 16,
    height: 150,
  },
  chart: { flex: 1, minHeight: 0 },
  chartUnit: {
    color: '#6B7280',
    fontFamily: F.body,
    fontSize: 11,
  },
  chartBars: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    top: 18,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
  },
  chartCol: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  chartBar: {
    width: '70%',
    maxWidth: 28,
    minHeight: 4,
    borderRadius: 4,
  },
  chartDay: {
    color: '#8E8E93',
    fontFamily: F.body,
    fontSize: 10,
  },
  chartCaption: {
    color: '#8E8E93',
    fontFamily: F.body,
    fontSize: 12,
    marginTop: 8,
  },
  workoutsTitle: {
    color: '#FFFFFF',
    fontFamily: F.bodyB,
    fontSize: 18,
    fontWeight: '700',
  },
  workoutsCount: {
    color: '#8E8E93',
    fontFamily: F.body,
    fontSize: 12,
  },
  assignedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#13151A',
    borderWidth: 1,
    borderColor: '#1E2128',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 10,
    position: 'relative',
  },
  assignedPressed: { opacity: 0.82 },
  assignedIcon: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  assignedCopy: { flex: 1, minWidth: 0 },
  assignedCopyWithBadge: { paddingRight: 50 },
  assignedName: {
    color: '#FFFFFF',
    fontFamily: F.bodyB,
    fontSize: 14,
    fontWeight: '700',
  },
  assignedMeta: { color: '#9CA3AF', fontFamily: F.body, fontSize: 12, marginTop: 2 },
  assignedCopyBadge: {
    position: 'absolute',
    top: 8,
    right: 40,
    backgroundColor: 'rgba(107,114,128,0.15)',
    borderRadius: 6,
    paddingHorizontal: 6,
  },
  assignedCopyBadgeLabel: { color: '#9CA3AF', fontFamily: F.body, fontSize: 10 },
  assignedEmpty: { alignItems: 'center', paddingVertical: 20 },
  assignedEmptyText: {
    color: '#8E8E93',
    fontFamily: F.body,
    fontSize: 13,
  },
});
