import React from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { ImageSourcePropType } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { alpha, F, S } from '../../theme';
import { useBrandTheme } from '../../hooks/useBrandTheme';
import { useApp } from '../../state/appStore';
import { estMinutes } from '../../domain/library';
import {
  programPeriod, programStatus, ProgramStatus, sortWorkoutsByDay,
  studentProfileId, visibleWorkouts,
} from '../../domain/programs';
import { Program, Workout } from '../../domain/types';
import { getVideoUrl } from '../../data/videoMap';
import { Btn, Card, Empty, Screen } from '../../components/ui';
import { openModal, toast } from '../../state/uiStore';
import { generateProgramPDF } from '../../services/programPdf';

/** Mesmo mapeamento da Home: foco/titulo do treino -> imagem local do grupo muscular. */
function getMuscleImage(...values: Array<string | null | undefined>): ImageSourcePropType {
  const text = values.filter(Boolean).join(' ').toLocaleLowerCase('pt-BR');

  if (/(peito|tr[íi]ceps|supino)/.test(text)) return require('../../../assets/peito.jpg');
  if (/(pernas|inferiores|quadr[íi]ceps|posterior|gl[úu]teo|agachamento)/.test(text)) return require('../../../assets/pernas.jpg');
  if (/(costas|dorsal|b[íi]ceps|remada|puxada)/.test(text)) return require('../../../assets/costas.jpg');
  if (/(ombros|deltoide|eleva[çc][ãa]o)/.test(text)) return require('../../../assets/ombros.jpg');
  if (/(abd[ôo]men|core|abdominal)/.test(text)) return require('../../../assets/abdomen.jpg');

  return require('../../../assets/peito.jpg');
}

function Thumb({ focus, title }: { focus?: string | null; title?: string | null }) {
  const [failed, setFailed] = React.useState(false);
  const source = getMuscleImage(focus, title);

  React.useEffect(() => setFailed(false), [source]);

  if (failed) {
    return (
      <View style={[ps.thumb, ps.thumbFallback]}>
        <Ionicons name="barbell-outline" size={22} color="#6B7280" />
      </View>
    );
  }

  return (
    <Image
      source={source}
      style={ps.thumb}
      resizeMode="cover"
      onError={() => setFailed(true)}
    />
  );
}

/** Card de treino inalterado — agora reaproveitado nas duas secoes. */
function WorkoutCard({ workout, onOpen }: { workout: Workout; onOpen: () => void }) {
  const { primary } = useBrandTheme();
  const withVideo = workout.items.filter((item) => !!getVideoUrl(item.exId, item.video)).length;
  const allVideo = workout.items.length > 0 && withVideo === workout.items.length;

  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`Abrir ${workout.title}`}
      style={({ pressed }) => [ps.card, pressed && ps.pressed]}
    >
      <Thumb focus={workout.focus} title={workout.title} />
      <View style={ps.info}>
        <Text style={ps.name} numberOfLines={1}>{workout.title}</Text>
        <Text style={ps.meta} numberOfLines={1}>
          {workout.items.length} exercícios • ~{estMinutes(workout.items)} min
        </Text>
        <View style={ps.badges}>
          {!!workout.focus && (
            <View style={[ps.focusPill, { backgroundColor: alpha(primary, 0.1), borderColor: alpha(primary, 0.24) }]}>
              <Text style={[ps.focusLabel, { color: primary }]} numberOfLines={1}>{workout.focus}</Text>
            </View>
          )}
          <Text style={[ps.videoLabel, !allVideo && ps.videoPartial]} numberOfLines={1}>
            {allVideo ? 'Vídeos ok' : `${withVideo}/${workout.items.length} vídeos`}
          </Text>
        </View>
      </View>
      <Ionicons name="chevron-forward" size={18} color="#6B7280" />
    </Pressable>
  );
}

function statusStyle(status: ProgramStatus) {
  if (status === 'ativo') return { pill: ps.statusActive, label: ps.statusLabelActive };
  if (status === 'futuro') return { pill: ps.statusFuture, label: ps.statusLabelFuture };
  return { pill: ps.statusDone, label: ps.statusLabelDone };
}

const STATUS_LABEL: Record<ProgramStatus, string> = {
  ativo: 'Ativo', expirado: 'Concluído', futuro: 'Futuro',
};

const STATUS_RANK: Record<ProgramStatus, number> = { ativo: 0, futuro: 1, expirado: 2 };

export default function Plans() {
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { primary, secondary } = useBrandTheme();
  const { students, workouts, programs, activeStudentId, coach } = useApp();
  const syncStudentUpdates = useApp((state) => state.syncStudentUpdates);
  const [downloadingId, setDownloadingId] = React.useState<string | null>(null);

  useFocusEffect(React.useCallback(() => {
    void syncStudentUpdates();
  }, [syncStudentUpdates]));

  const st = students.find((item) => item.id === activeStudentId) ?? students[0];
  const coachName = coach?.brandName || coach?.name || 'seu personal';
  const profileId = st ? studentProfileId(st) : null;

  const mine = visibleWorkouts(programs, workouts)
    .filter((w) => w.studentId === st?.id || (!!w.programId && programs.some((p) => p.id === w.programId && !!profileId && p.studentId === profileId)));

  const assigned = programs
    .filter((program) => !!profileId && program.studentId === profileId)
    .map((program) => ({
      program,
      status: programStatus(program),
      items: sortWorkoutsByDay(mine.filter((w) => w.programId === program.id)),
    }))
    .sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status]
      || a.program.startDate.localeCompare(b.program.startDate));

  const others = sortWorkoutsByDay(mine.filter((w) => !w.programId));

  const download = async (program: Program) => {
    if (downloadingId) return;
    setDownloadingId(program.id);
    try {
      await generateProgramPDF(program.id);
      toast('Plano compartilhado com sucesso.', 'ok');
    } catch (e: any) {
      toast(e?.message ?? 'Não foi possível gerar o PDF do plano.', 'err');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <Screen pad={false} padTop={0}>
      <View style={[ps.root, { paddingTop: insets.top + S.sm, backgroundColor: secondary }]}>
        <Text style={ps.title}>Meus treinos</Text>
        <Text style={ps.subtitle}>Criados para você por {coachName}.</Text>

        <View style={ps.countPill}>
          <Text style={ps.countLabel}>
            {mine.length} {mine.length === 1 ? 'treino atribuído' : 'treinos atribuídos'}
          </Text>
        </View>

        {!!assigned.length && (
          <View style={ps.section}>
            <Text style={ps.sectionTitle}>MEUS PROGRAMAS</Text>
            {assigned.map(({ program, status, items }) => {
              const badge = statusStyle(status);
              const expired = status === 'expirado';
              const loading = downloadingId === program.id;
              return (
                <View key={program.id} style={ps.programBlock}>
                  <View style={[ps.programCard, expired && ps.programCardExpired, { borderColor: expired ? '#2A2B30' : primary }]}>
                    <View style={ps.programHeader}>
                      <View style={ps.programCopy}>
                        <Text style={ps.programName} numberOfLines={2}>{program.name}</Text>
                        <Text style={ps.programPeriod}>{programPeriod(program)}</Text>
                      </View>
                      <View style={[ps.statusPill, badge.pill]}>
                        <Text style={[ps.statusLabel, badge.label]}>{STATUS_LABEL[status]}</Text>
                      </View>
                    </View>

                    <View style={ps.programActions}>
                      <View style={ps.programCount}>
                        <Text style={ps.programCountLabel}>
                          {items.length} {items.length === 1 ? 'treino' : 'treinos'}
                        </Text>
                      </View>
                      {!!program.settings.allow_pdf_download && !expired && (
                        <Pressable
                          onPress={() => download(program)}
                          disabled={loading || !!downloadingId}
                          accessibilityRole="button"
                          accessibilityLabel="Baixar plano em PDF"
                          style={({ pressed }) => [ps.pdfButton, { backgroundColor: primary }, (pressed || loading) && ps.pressed]}
                        >
                          {loading ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <Ionicons name="download-outline" size={15} color="#FFFFFF" />
                          )}
                          <Text style={ps.pdfLabel}>Baixar Plano</Text>
                        </Pressable>
                      )}
                    </View>
                  </View>

                  {expired ? (
                    <View style={ps.finished}>
                      <Ionicons name="checkmark-circle-outline" size={18} color="#8E8E93" />
                      <Text style={ps.finishedLabel}>Programa finalizado. Parabéns!</Text>
                    </View>
                  ) : (
                    <View style={ps.programWorkouts}>
                      {items.map((workout) => (
                        <WorkoutCard
                          key={workout.id}
                          workout={workout}
                          onOpen={() => nav.navigate('WorkoutDetail', { workoutId: workout.id })}
                        />
                      ))}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}

        {!!others.length && (
          <View style={ps.section}>
            <Text style={ps.sectionTitle}>OUTROS TREINOS</Text>
            <View style={ps.list}>
              {others.map((workout) => (
                <WorkoutCard
                  key={workout.id}
                  workout={workout}
                  onOpen={() => nav.navigate('WorkoutDetail', { workoutId: workout.id })}
                />
              ))}
            </View>
          </View>
        )}

        {!assigned.length && !others.length && (
          <Card>
            <Empty
              icon="barbell-outline"
              title="Nenhum treino atribuído ainda"
              body="Seu personal está preparando seu programa."
              action={<Btn label="Entender as técnicas" size="sm" variant="quiet" onPress={() => openModal({ type: 'guide' })} />}
            />
          </Card>
        )}

        {!!mine.length && (
          <View style={ps.note}>
            <Text style={ps.noteTitle}>Seu treino tem intenção.</Text>
            <Text style={ps.noteBody}>
              Acompanhe os vídeos e respeite a cadência indicada pelo seu personal.
            </Text>
          </View>
        )}
      </View>
    </Screen>
  );
}

const ps = StyleSheet.create({
  root: { paddingHorizontal: 16, paddingBottom: 90 },
  title: { color: '#FFFFFF', fontFamily: F.dispX, fontSize: 24, lineHeight: 30, fontWeight: '700' },
  subtitle: { color: '#8E8E93', fontFamily: F.body, fontSize: 14, marginTop: 4 },
  countPill: {
    alignSelf: 'flex-start', marginVertical: 16, paddingVertical: 7, paddingHorizontal: 12,
    borderRadius: 999, backgroundColor: '#2A2B30',
  },
  countLabel: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 12 },
  section: { marginTop: 8 },
  sectionTitle: { color: '#8E8E93', fontFamily: F.bodyS, fontSize: 10, letterSpacing: 1, marginBottom: 10 },
  programBlock: { marginBottom: 22 },
  programCard: {
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#E8112D',
    borderRadius: 16, padding: 14,
  },
  programCardExpired: { borderColor: '#2A2B30' },
  programHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  programCopy: { flex: 1, minWidth: 0 },
  programName: { color: '#FFFFFF', fontFamily: F.disp, fontSize: 18, fontWeight: '700' },
  programPeriod: { color: '#D1D5DB', fontFamily: F.body, fontSize: 12, marginTop: 6 },
  statusPill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  statusLabel: { fontFamily: F.bodyS, fontSize: 11 },
  statusActive: { backgroundColor: 'rgba(34,197,94,0.15)' },
  statusLabelActive: { color: '#22C55E' },
  statusFuture: { backgroundColor: 'rgba(59,130,246,0.15)' },
  statusLabelFuture: { color: '#3B82F6' },
  statusDone: { backgroundColor: 'rgba(142,142,147,0.15)' },
  statusLabelDone: { color: '#8E8E93' },
  programActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 14 },
  programCount: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: '#2A2B30' },
  programCountLabel: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 11 },
  pdfButton: {
    minHeight: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingHorizontal: 12, borderRadius: 17, backgroundColor: '#E8112D',
  },
  pdfLabel: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 12 },
  programWorkouts: {
    marginTop: 10, marginLeft: 10, paddingLeft: 12,
    borderLeftWidth: 1, borderLeftColor: '#2A2B30',
  },
  finished: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 12, paddingVertical: 14, marginTop: 10,
  },
  finishedLabel: { color: '#8E8E93', fontFamily: F.body, fontSize: 13 },
  list: { gap: 0 },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 16, padding: 12, marginBottom: 12,
  },
  thumb: { width: 64, height: 64, borderRadius: 12, overflow: 'hidden' },
  thumbFallback: { backgroundColor: '#1C1D22', alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1, minWidth: 0 },
  name: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 16 },
  meta: { color: '#8E8E93', fontFamily: F.body, fontSize: 12, marginTop: 3 },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 7 },
  focusPill: {
    borderRadius: 999, backgroundColor: 'rgba(232,17,45,0.12)',
    borderWidth: 1, borderColor: 'rgba(232,17,45,0.24)',
    paddingHorizontal: 8, paddingVertical: 3, maxWidth: 150,
  },
  focusLabel: { color: '#E8112D', fontFamily: F.bodyS, fontSize: 11 },
  videoLabel: { color: '#22C55E', fontFamily: F.bodyS, fontSize: 11 },
  videoPartial: { color: '#8E8E93' },
  note: {
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 16, padding: 24, marginTop: 24, marginBottom: 24,
  },
  noteTitle: { color: '#FFFFFF', fontFamily: F.disp, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  noteBody: { color: '#8E8E93', fontFamily: F.body, fontSize: 14, textAlign: 'center', marginTop: 8 },
  pressed: { opacity: 0.82 },
});
