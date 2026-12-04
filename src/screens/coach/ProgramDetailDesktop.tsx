import React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { F } from '../../theme';
import { Screen } from '../../components/ui';
import { Topbar } from '../../components/Topbar';
import { WEB } from '../../components/dashboard';
import { useApp } from '../../state/appStore';
import { useExec } from '../../state/execStore';
import { openModal, toast } from '../../state/uiStore';
import { estMinutes } from '../../domain/library';
import { programPeriod, programStatus, ProgramStatus, sortWorkoutsByDay, studentProfileId } from '../../domain/programs';
import { Workout } from '../../domain/types';
import { shareProgramPdf } from '../../services/programPdf';

const STATUS_LABEL: Record<ProgramStatus, string> = {
  ativo: 'Ativo',
  expirado: 'Encerrado',
  futuro: 'Agendado',
};

const DAY_LABEL: Record<string, string> = {
  monday: 'Seg', tuesday: 'Ter', wednesday: 'Qua', thursday: 'Qui',
  friday: 'Sex', saturday: 'Sáb', sunday: 'Dom',
};

export default function ProgramDetailWeb() {
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const { width } = useWindowDimensions();
  const isMobile = width < 760;
  const programs = useApp((state) => state.programs);
  const workouts = useApp((state) => state.workouts);
  const students = useApp((state) => state.students);
  const activeProgramId = useApp((state) => state.activeProgramId);
  const setActiveProgram = useApp((state) => state.setActiveProgram);
  const deleteWorkout = useApp((state) => state.deleteWorkout);
  const start = useExec((state) => state.start);

  const programId = route.params?.programId ?? activeProgramId;
  const program = programs.find((item) => item.id === programId);

  React.useEffect(() => {
    if (program && activeProgramId !== program.id) setActiveProgram(program.id);
  }, [program?.id, activeProgramId, setActiveProgram]);

  if (!program) {
    return (
      <View style={styles.root}>
        <Screen pad={false}>
          <SafeAreaView style={styles.safeArea} edges={['top']}>
            <View style={[styles.content, { paddingHorizontal: width >= 768 ? 32 : 16 }]}>
              <Topbar current="Programas" />
              <View style={styles.missing}>
                <View style={styles.missingIcon}>
                  <Ionicons name="alert-circle-outline" size={24} color={WEB.redSoft} />
                </View>
                <Text style={styles.missingTitle}>Programa não encontrado</Text>
                <Text style={styles.missingBody}>Selecione o programa novamente na lista.</Text>
                <Pressable onPress={() => nav.navigate('Programs')} style={styles.backButton}>
                  <Ionicons name="arrow-back" size={14} color={WEB.muted} />
                  <Text style={styles.backButtonText}>Voltar para programas</Text>
                </Pressable>
              </View>
            </View>
          </SafeAreaView>
        </Screen>
      </View>
    );
  }

  const status = programStatus(program);
  const list = sortWorkoutsByDay(workouts.filter((workout) => workout.programId === program.id));
  const student = students.find((item) => studentProfileId(item) === program.studentId);
  const workoutCount = list.length;
  const exerciseCount = list.reduce((total, workout) => total + workout.items.length, 0);
  const duration = list.reduce((total, workout) => total + estMinutes(workout.items), 0);

  const addWorkout = () => {
    nav.navigate('Builder', { programId: program.id, studentId: student?.id ?? null });
  };
  const exportPdf = async () => {
    if (!program.settings.allow_pdf_download) {
      toast('Permita o download em PDF nas configurações do programa.', 'warn');
      return;
    }
    try {
      await shareProgramPdf(program, workouts, student?.name);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Não foi possível gerar o PDF.', 'err');
    }
  };
  const editProgram = () => openModal({ type: 'programForm', id: program.id });
  const statusStyle = status === 'ativo'
    ? styles.statusActive
    : status === 'futuro' ? styles.statusFuture : styles.statusExpired;
  const statusTextStyle = status === 'ativo'
    ? styles.statusTextActive
    : status === 'futuro' ? styles.statusTextFuture : styles.statusTextExpired;

  return (
    <View style={styles.root}>
      <Screen pad={false}>
        <SafeAreaView style={styles.safeArea} edges={['top']}>
          <View style={[styles.content, { paddingHorizontal: width >= 768 ? 32 : 16 }]}>
            <Topbar current={`Programas / ${program.name}`} />

            <View style={[styles.pageHeader, isMobile && styles.pageHeaderMobile]}>
              <View style={styles.headerCopy}>
                <Text style={styles.kicker}>PROGRAMAS / {program.name.toUpperCase()}</Text>
                <Text style={styles.pageTitle}>Detalhes do programa</Text>
                <Text style={styles.pageSubtitle}>Organize a prescrição e acompanhe o próximo passo da sua aluna.</Text>
              </View>
              <Pressable
                onPress={editProgram}
                accessibilityRole="button"
                style={({ hovered, pressed }: any) => [
                  styles.primaryButton,
                  (hovered || pressed) && styles.primaryButtonHover,
                ]}
              >
                <Ionicons name="create-outline" size={15} color="#FFFFFF" />
                <Text style={styles.primaryButtonText}>Editar programa</Text>
              </Pressable>
            </View>

            <View style={styles.programHero}>
              <View style={styles.heroMain}>
                <View style={styles.heroIcon}>
                  <Ionicons name="layers-outline" size={19} color={WEB.redSoft} />
                </View>
                <View style={styles.heroCopy}>
                  <Text style={styles.programName}>{program.name}</Text>
                  <View style={styles.heroMeta}>
                    <Text style={styles.heroMetaText}>{student?.name ?? 'Modelo (sem aluno)'}</Text>
                    <View style={styles.metaSeparator} />
                    <Text style={styles.heroMetaText}>{programPeriod(program)}</Text>
                    <View style={styles.metaSeparator} />
                    <Text style={styles.heroMetaText}>
                      {`${workoutCount} ${workoutCount === 1 ? 'treino atribuído' : 'treinos atribuídos'}`}
                    </Text>
                  </View>
                </View>
              </View>
              <View style={[styles.statusBadge, statusStyle]}>
                <View style={[styles.statusDot, statusTextStyle === styles.statusTextActive && styles.statusDotActive]} />
                <Text style={[styles.statusText, statusTextStyle]}>{STATUS_LABEL[status]}</Text>
              </View>
            </View>

            <View style={[styles.metrics, isMobile && styles.metricsMobile]}>
              <Metric label="Treinos no programa" value={String(workoutCount).padStart(2, '0')} icon="barbell-outline" />
              <Metric label="Exercícios no total" value={String(exerciseCount).padStart(2, '0')} icon="fitness-outline" />
              <Metric label="Duração somada dos treinos" value={`~${duration} min`} icon="time-outline" />
            </View>

            <View style={[styles.detailLayout, width < 980 && styles.detailLayoutStack]}>
              <View style={styles.workoutsColumn}>
                <View style={[styles.sectionHeader, isMobile && styles.sectionHeaderMobile]}>
                  <View style={styles.sectionCopy}>
                    <Text style={styles.sectionTitle}>Treinos do programa</Text>
                    <Text style={styles.sectionSubtitle}>
                      {`${workoutCount} ${workoutCount === 1 ? 'treino' : 'treinos'} · qualquer ordem`}
                    </Text>
                  </View>
                  <Pressable
                    onPress={addWorkout}
                    accessibilityRole="button"
                    style={({ hovered, pressed }: any) => [
                      styles.secondaryButton,
                      (hovered || pressed) && styles.secondaryButtonHover,
                    ]}
                  >
                    <Ionicons name="add" size={15} color={WEB.muted} />
                    <Text style={styles.secondaryButtonText}>Adicionar treino</Text>
                  </Pressable>
                </View>

                {list.length ? (
                  <View style={styles.workoutList}>
                    {list.map((workout) => (
                      <WorkoutCard
                        key={workout.id}
                        workout={workout}
                        onEdit={() => nav.navigate('Builder', { id: workout.id, programId: program.id })}
                        onStart={() => { void start(workout); }}
                        onDelete={() => { void deleteWorkout(workout.id); }}
                      />
                    ))}
                  </View>
                ) : (
                  <View style={styles.empty}>
                    <Ionicons name="barbell-outline" size={24} color={WEB.dim} />
                    <Text style={styles.emptyTitle}>Nenhum treino neste programa</Text>
                    <Text style={styles.emptyText}>Adicione treinos para montar a sequência da sua aluna.</Text>
                  </View>
                )}
              </View>

              <View style={styles.rulesCard}>
                <View style={styles.rulesHeading}>
                  <View style={styles.rulesIcon}>
                    <Ionicons name="options-outline" size={16} color={WEB.redSoft} />
                  </View>
                  <Text style={styles.rulesTitle}>Regras do programa</Text>
                </View>

                <Rule
                  label="Download em PDF"
                  value={program.settings.allow_pdf_download ? 'Permitido' : 'Bloqueado'}
                  allowed={program.settings.allow_pdf_download}
                />
                <Rule
                  label="Exclusão após vencimento"
                  value={program.settings.auto_delete_expired ? 'Automática' : 'Desativada'}
                  allowed={program.settings.auto_delete_expired}
                />

                {program.settings.auto_delete_expired ? (
                  <View style={styles.expiryNotice}>
                    <View style={styles.noticeHeading}>
                      <Ionicons name="alert-circle-outline" size={14} color="#FBBF24" />
                      <Text style={styles.noticeTitle}>Atenção ao vencimento</Text>
                    </View>
                    <Text style={styles.noticeText}>Os treinos vinculados serão removidos após a data final do programa.</Text>
                  </View>
                ) : (
                  <View style={styles.expiryNoticeMuted}>
                    <Ionicons name="information-circle-outline" size={15} color={WEB.dim} />
                    <Text style={styles.noticeText}>Os treinos permanecerão disponíveis após o fim do período.</Text>
                  </View>
                )}

                <Pressable
                  onPress={() => { void exportPdf(); }}
                  accessibilityRole="button"
                  style={({ hovered, pressed }: any) => [
                    styles.exportButton,
                    (hovered || pressed) && styles.secondaryButtonHover,
                    !program.settings.allow_pdf_download && styles.disabledButton,
                  ]}
                >
                  <Ionicons name="document-text-outline" size={15} color={WEB.muted} />
                  <Text style={styles.secondaryButtonText}>Exportar PDF</Text>
                </Pressable>
              </View>
            </View>

            <Pressable
              onPress={() => nav.navigate('Programs')}
              accessibilityRole="button"
              style={({ hovered, pressed }: any) => [
                styles.backLink,
                (hovered || pressed) && styles.backLinkHover,
              ]}
            >
              <Ionicons name="arrow-back" size={14} color={WEB.muted} />
              <Text style={styles.backLinkText}>Voltar para programas</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </Screen>
    </View>
  );
}

function Metric({ label, value, icon }: { label: string; value: string; icon: keyof typeof Ionicons.glyphMap }) {
  return (
    <View style={styles.metric}>
      <View style={styles.metricTop}>
        <Text style={styles.metricLabel}>{label}</Text>
        <Ionicons name={icon} size={15} color={WEB.dim} />
      </View>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  );
}

function Rule({ label, value, allowed }: { label: string; value: string; allowed: boolean }) {
  return (
    <View style={styles.rule}>
      <Text style={styles.ruleLabel}>{label}</Text>
      <Text style={[styles.ruleValue, allowed && styles.ruleValueAllowed]}>{value}</Text>
    </View>
  );
}

function WorkoutCard({ workout, onEdit, onStart, onDelete }: {
  workout: Workout;
  onEdit: () => void;
  onStart: () => void;
  onDelete: () => void;
}) {
  const day = workout.dayOfWeek ? DAY_LABEL[workout.dayOfWeek] ?? workout.dayOfWeek : 'Livre';
  return (
    <View style={styles.workoutCard}>
      <View style={styles.workoutTop}>
        <View style={styles.workoutIcon}>
          <Ionicons name="barbell-outline" size={16} color={WEB.redSoft} />
        </View>
        <View style={styles.workoutCopy}>
          <Text style={styles.workoutTitle} numberOfLines={1}>{workout.title || 'Treino sem nome'}</Text>
          <Text style={styles.workoutMeta}>
            {`${workout.items.length} ${workout.items.length === 1 ? 'exercício' : 'exercícios'} · ~${estMinutes(workout.items)} min`}
          </Text>
        </View>
        <View style={styles.dayBadge}><Text style={styles.dayBadgeText}>{day}</Text></View>
      </View>

      <View style={styles.workoutActions}>
        <Pressable
          onPress={onStart}
          accessibilityRole="button"
          style={({ hovered, pressed }: any) => [
            styles.startButton,
            (hovered || pressed) && styles.startButtonHover,
          ]}
        >
          <Ionicons name="play" size={13} color="#FFFFFF" />
          <Text style={styles.startButtonText}>Executar treino</Text>
        </Pressable>
        <Pressable
          onPress={onEdit}
          accessibilityRole="button"
          accessibilityLabel="Editar treino"
          style={({ hovered, pressed }: any) => [
            styles.iconButton,
            (hovered || pressed) && styles.secondaryButtonHover,
          ]}
        >
          <Ionicons name="create-outline" size={15} color={WEB.muted} />
        </Pressable>
        <Pressable
          onPress={onDelete}
          accessibilityRole="button"
          accessibilityLabel="Excluir treino"
          style={({ hovered, pressed }: any) => [
            styles.iconButton,
            styles.deleteButton,
            (hovered || pressed) && styles.deleteButtonHover,
          ]}
        >
          <Ionicons name="trash-outline" size={15} color={WEB.redSoft} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WEB.bg },
  safeArea: { flex: 1 },
  content: { width: '100%', maxWidth: 1400, alignSelf: 'center', paddingTop: 16, paddingBottom: 36 },
  pageHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 20, marginTop: 22, marginBottom: 18 },
  pageHeaderMobile: { flexDirection: 'column', alignItems: 'stretch', gap: 14 },
  headerCopy: { flex: 1, minWidth: 0 },
  kicker: { color: WEB.red, fontFamily: F.bodyB, fontSize: 9, letterSpacing: 1.1, marginBottom: 6 },
  pageTitle: { color: WEB.text, fontFamily: F.disp, fontSize: 22, fontWeight: '700' },
  pageSubtitle: { color: WEB.muted, fontFamily: F.body, fontSize: 11, marginTop: 5 },
  primaryButton: {
    minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
    paddingHorizontal: 16, backgroundColor: WEB.red, borderRadius: 9,
  },
  primaryButtonHover: { backgroundColor: '#BE123C' },
  primaryButtonText: { color: WEB.text, fontFamily: F.bodyB, fontSize: 10 },
  programHero: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16,
    padding: 18, backgroundColor: WEB.card, borderWidth: 1, borderColor: WEB.border, borderRadius: 12,
  },
  heroMain: { flexDirection: 'row', alignItems: 'center', gap: 13, flex: 1, minWidth: 0 },
  heroIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(225, 29, 72, 0.12)', borderRadius: 12 },
  heroCopy: { flex: 1, minWidth: 0 },
  programName: { color: WEB.text, fontFamily: F.bodyB, fontSize: 15 },
  heroMeta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 9, marginTop: 7 },
  heroMetaText: { color: WEB.muted, fontFamily: F.body, fontSize: 9.5 },
  metaSeparator: { width: 3, height: 3, borderRadius: 2, backgroundColor: '#4B5563' },
  statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20 },
  statusActive: { backgroundColor: 'rgba(34, 197, 94, 0.09)' },
  statusFuture: { backgroundColor: 'rgba(59, 130, 246, 0.12)' },
  statusExpired: { backgroundColor: 'rgba(107, 114, 128, 0.15)' },
  statusDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#60A5FA' },
  statusDotActive: { backgroundColor: WEB.green },
  statusText: { fontFamily: F.bodyB, fontSize: 8.5 },
  statusTextActive: { color: WEB.green },
  statusTextFuture: { color: '#60A5FA' },
  statusTextExpired: { color: WEB.muted },
  metrics: { flexDirection: 'row', gap: 14, marginTop: 14 },
  metricsMobile: { flexWrap: 'wrap' },
  metric: {
    flex: 1, minWidth: 170, minHeight: 74, justifyContent: 'space-between',
    padding: 14, backgroundColor: WEB.card, borderWidth: 1, borderColor: WEB.border, borderRadius: 10,
  },
  metricTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  metricLabel: { color: WEB.muted, fontFamily: F.body, fontSize: 9.5 },
  metricValue: { color: WEB.text, fontFamily: F.monoB, fontSize: 19, marginTop: 9 },
  detailLayout: { flexDirection: 'row', alignItems: 'flex-start', gap: 16, marginTop: 16 },
  detailLayoutStack: { flexDirection: 'column' },
  workoutsColumn: { flex: 2, minWidth: 0 },
  rulesCard: { flex: 1, minWidth: 250, padding: 16, backgroundColor: WEB.card, borderWidth: 1, borderColor: WEB.border, borderRadius: 12 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 11 },
  sectionHeaderMobile: { flexDirection: 'column', alignItems: 'stretch', gap: 10 },
  sectionCopy: { flex: 1, minWidth: 0 },
  sectionTitle: { color: WEB.text, fontFamily: F.disp, fontSize: 13 },
  sectionSubtitle: { color: WEB.dim, fontFamily: F.body, fontSize: 9, marginTop: 4 },
  secondaryButton: {
    minHeight: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingHorizontal: 11, backgroundColor: WEB.card, borderWidth: 1, borderColor: WEB.border, borderRadius: 8,
  },
  secondaryButtonHover: { backgroundColor: '#20242C', borderColor: '#343944' },
  secondaryButtonText: { color: WEB.muted, fontFamily: F.bodyM, fontSize: 9 },
  workoutList: { gap: 10 },
  workoutCard: { padding: 14, backgroundColor: WEB.card, borderWidth: 1, borderColor: WEB.border, borderRadius: 11 },
  workoutTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  workoutIcon: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: '#20232B', borderRadius: 9 },
  workoutCopy: { flex: 1, minWidth: 0 },
  workoutTitle: { color: WEB.text, fontFamily: F.bodyB, fontSize: 11.5 },
  workoutMeta: { color: WEB.muted, fontFamily: F.body, fontSize: 9, marginTop: 4 },
  dayBadge: { minWidth: 34, alignItems: 'center', paddingVertical: 5, paddingHorizontal: 7, backgroundColor: '#20232B', borderRadius: 7 },
  dayBadgeText: { color: WEB.muted, fontFamily: F.bodyB, fontSize: 8 },
  workoutActions: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 12 },
  startButton: {
    minHeight: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingHorizontal: 12, marginRight: 'auto', backgroundColor: WEB.red, borderRadius: 8,
  },
  startButtonHover: { backgroundColor: '#BE123C' },
  startButtonText: { color: WEB.text, fontFamily: F.bodyB, fontSize: 9 },
  iconButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: WEB.border, borderRadius: 8 },
  deleteButton: { backgroundColor: '#0A0B0E' },
  deleteButtonHover: { backgroundColor: 'rgba(225, 29, 72, 0.12)', borderColor: 'rgba(225, 29, 72, 0.35)' },
  rulesHeading: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 14 },
  rulesIcon: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(225, 29, 72, 0.12)', borderRadius: 8 },
  rulesTitle: { color: WEB.text, fontFamily: F.bodyB, fontSize: 12 },
  rule: { paddingVertical: 9, borderTopWidth: 1, borderTopColor: WEB.border },
  ruleLabel: { color: WEB.muted, fontFamily: F.body, fontSize: 9 },
  ruleValue: { color: WEB.text, fontFamily: F.bodyM, fontSize: 10, marginTop: 5 },
  ruleValueAllowed: { color: WEB.green },
  expiryNotice: { padding: 10, marginTop: 6, backgroundColor: '#0D0F13', borderRadius: 9 },
  noticeHeading: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  noticeTitle: { color: '#FBBF24', fontFamily: F.bodyB, fontSize: 9 },
  noticeText: { color: WEB.muted, fontFamily: F.body, fontSize: 9, lineHeight: 14, marginTop: 6 },
  expiryNoticeMuted: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, padding: 10, marginTop: 6, backgroundColor: '#0D0F13', borderRadius: 9 },
  exportButton: {
    minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
    paddingHorizontal: 10, marginTop: 12, borderWidth: 1, borderColor: WEB.border, borderRadius: 8,
  },
  disabledButton: { opacity: 0.5 },
  empty: { alignItems: 'center', padding: 24, backgroundColor: WEB.card, borderWidth: 1, borderColor: WEB.border, borderRadius: 11 },
  emptyTitle: { color: WEB.text, fontFamily: F.bodyB, fontSize: 11, marginTop: 9 },
  emptyText: { color: WEB.muted, fontFamily: F.body, fontSize: 9, marginTop: 5, textAlign: 'center' },
  backLink: { alignSelf: 'flex-start', minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 8, marginTop: 14, borderRadius: 7 },
  backLinkHover: { backgroundColor: '#1A1D24' },
  backLinkText: { color: WEB.muted, fontFamily: F.bodyM, fontSize: 9 },
  missing: { flex: 1, minHeight: 300, alignItems: 'center', justifyContent: 'center' },
  missingIcon: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', backgroundColor: WEB.card, borderRadius: 14 },
  missingTitle: { color: WEB.text, fontFamily: F.disp, fontSize: 16, marginTop: 12 },
  missingBody: { color: WEB.muted, fontFamily: F.body, fontSize: 10, marginTop: 5 },
  backButton: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 16, paddingHorizontal: 12, borderWidth: 1, borderColor: WEB.border, borderRadius: 8 },
  backButtonText: { color: WEB.muted, fontFamily: F.bodyM, fontSize: 9 },
});
