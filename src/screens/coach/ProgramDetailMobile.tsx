import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ImageSourcePropType } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { F } from '../../theme';
import { Btn, Screen } from '../../components/ui';
import { LinearGradient } from '../../components/LinearGradient';
import { RightAlignedCoverImage } from '../../components/RightAlignedCoverImage';
import { useApp } from '../../state/appStore';
import { useExec } from '../../state/execStore';
import { openModal, toast } from '../../state/uiStore';
import { estMinutes } from '../../domain/library';
import { programPeriod, programStatus, ProgramStatus, sortWorkoutsByDay, studentProfileId } from '../../domain/programs';
import { Workout } from '../../domain/types';
import { shareProgramPdf } from '../../services/programPdf';

const STATUS_LABEL: Record<ProgramStatus, string> = {
  ativo: 'Ativo', expirado: 'Expirado', futuro: 'Futuro',
};

const DAY_LABEL: Record<string, string> = {
  monday: 'Seg', tuesday: 'Ter', wednesday: 'Qua', thursday: 'Qui',
  friday: 'Sex', saturday: 'Sáb', sunday: 'Dom',
};

const DAY_CARD_STYLE: Record<string, { accent: string; background: string }> = {
  monday: { accent: '#E11D48', background: 'rgba(225, 29, 72, 0.15)' },
  tuesday: { accent: '#3B82F6', background: 'rgba(59, 130, 246, 0.15)' },
  wednesday: { accent: '#22C55E', background: 'rgba(34, 197, 94, 0.15)' },
  thursday: { accent: '#F59E0B', background: 'rgba(245, 158, 11, 0.15)' },
  friday: { accent: '#A855F7', background: 'rgba(168, 85, 247, 0.15)' },
  saturday: { accent: '#6B7280', background: 'rgba(107, 114, 128, 0.15)' },
  sunday: { accent: '#6B7280', background: 'rgba(107, 114, 128, 0.15)' },
  default: { accent: '#6B7280', background: 'rgba(107, 114, 128, 0.15)' },
};

const PROGRAM_WORKOUT_IMAGES: Record<string, ImageSourcePropType> = {
  biceps: require('../../../assets/images/workouts/treino-biceps.png'),
  peito: require('../../../assets/images/workouts/treino-peito.png'),
  pernas: require('../../../assets/images/workouts/treino-pernas.png'),
  costas: require('../../../assets/images/workouts/treino-costas.png'),
  funcional: require('../../../assets/images/workouts/treino-funcional.png'),
};

function workoutCardImage(workout: Workout): ImageSourcePropType {
  const focus = `${workout.focus ?? ''} ${workout.title}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  if (/(biceps|bracos|rosca|triceps)/.test(focus)) return PROGRAM_WORKOUT_IMAGES.biceps;
  if (/(peito|peitoral|supino)/.test(focus)) return PROGRAM_WORKOUT_IMAGES.peito;
  if (/(pernas|inferiores|quadriceps|posterior|gluteo|agachamento)/.test(focus)) {
    return PROGRAM_WORKOUT_IMAGES.pernas;
  }
  if (/(costas|dorsal|remada|puxada)/.test(focus)) return PROGRAM_WORKOUT_IMAGES.costas;
  return PROGRAM_WORKOUT_IMAGES.funcional;
}

function workoutLetter(index: number): string {
  let value = index + 1;
  let label = '';
  while (value > 0) {
    const remainder = (value - 1) % 26;
    label = String.fromCharCode(65 + remainder) + label;
    value = Math.floor((value - 1) / 26);
  }
  return label;
}

export default function ProgramDetail() {
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const programs = useApp((s) => s.programs);
  const workouts = useApp((s) => s.workouts);
  const students = useApp((s) => s.students);
  const activeProgramId = useApp((s) => s.activeProgramId);
  const setActiveProgram = useApp((s) => s.setActiveProgram);
  const deleteWorkout = useApp((s) => s.deleteWorkout);
  const start = useExec((s) => s.start);

  const programId = route.params?.programId ?? activeProgramId;
  const program = programs.find((p) => p.id === programId);

  React.useEffect(() => {
    if (program && activeProgramId !== program.id) setActiveProgram(program.id);
  }, [program?.id, activeProgramId, setActiveProgram]);

  if (!program) {
    return (
      <Screen>
        <View style={pd.missing}>
          <Ionicons name="alert-circle-outline" size={36} color="#8E8E93" />
          <Text style={pd.missingTitle}>Programa não encontrado</Text>
          <Text style={pd.missingBody}>Selecione o programa novamente na lista.</Text>
        </View>
      </Screen>
    );
  }

  const status = programStatus(program);
  const list = sortWorkoutsByDay(workouts.filter((w) => w.programId === program.id));
  const student = students.find((s) => studentProfileId(s) === program.studentId);
  const studentWorkoutId = student?.id ?? null;

  const addWorkout = () => {
    nav.navigate('Builder', { programId: program.id, studentId: studentWorkoutId });
  };

  const exportPdf = async () => {
    if (!program.settings.allow_pdf_download) {
      toast('Permita o download em PDF nas configurações do programa.', 'warn');
      return;
    }
    try {
      await shareProgramPdf(program, workouts, student?.name);
    } catch (e: any) {
      toast(e?.message ?? 'Não foi possível gerar o PDF.', 'err');
    }
  };

  return (
    <Screen>
      <View style={pd.hero}>
        <View style={pd.heroTop}>
          <View style={pd.heroCopy}>
            <Text style={pd.title} numberOfLines={2}>{program.name}</Text>
            <Text style={pd.period}>{programPeriod(program)}</Text>
          </View>
          <View style={[pd.badge, status === 'ativo' ? pd.badgeActive : status === 'futuro' ? pd.badgeFuture : pd.badgeExpired]}>
            <Text style={[pd.badgeLabel, status === 'ativo' ? pd.labelActive : status === 'futuro' ? pd.labelFuture : pd.labelExpired]}>
              {STATUS_LABEL[status]}
            </Text>
          </View>
        </View>
        <Text style={pd.student}>{student?.name ?? 'Modelo (sem aluno)'}</Text>
      </View>

      <View style={pd.settings}>
        <SettingRow icon="document-outline" label="Download em PDF" value={program.settings.allow_pdf_download ? 'Permitido' : 'Bloqueado'} />
        <SettingRow icon="trash-outline" label="Exclusão após vencimento" value={program.settings.auto_delete_expired ? 'Automática' : 'Desativada'} />
      </View>

      <View style={pd.sectionHeader}>
        <View style={pd.sectionCopy}>
          <Text style={pd.sectionTitle}>Treinos do Programa</Text>
          <Text style={pd.sectionHint}>{`${list.length} ${list.length === 1 ? 'treino' : 'treinos'} · qualquer ordem`}</Text>
        </View>
        <Pressable
          onPress={addWorkout}
          accessibilityRole="button"
          accessibilityLabel="Adicionar treino"
          style={({ pressed }) => [pd.addButton, pressed && pd.pressed]}
        >
          <Ionicons name="add" size={18} color="#FFFFFF" />
          <Text style={pd.addButtonLabel}>Adicionar Treino</Text>
        </Pressable>
      </View>

      {list.length ? (
        <View style={pd.list}>
          {list.map((workout, index) => (
            <React.Fragment key={workout.id}>
              <WorkoutRow
                workout={workout}
                letter={workoutLetter(index)}
                onEdit={() => nav.navigate('Builder', { id: workout.id, programId: program.id })}
                onStart={() => start(workout)}
                onDelete={() => deleteWorkout(workout.id)}
              />
              {index < list.length - 1 && <View style={pd.divider} />}
            </React.Fragment>
          ))}
        </View>
      ) : (
        <View style={pd.empty}>
          <Ionicons name="barbell-outline" size={32} color="#8E8E93" />
          <Text style={pd.emptyTitle}>Nenhum treino neste programa</Text>
          <Text style={pd.emptyBody}>Adicione treinos para montar a sequência do aluno.</Text>
        </View>
      )}

      <View style={pd.footer}>
        <Btn label="Editar programa" variant="secondary" icon="create-outline" onPress={() => openModal({ type: 'programForm', id: program.id })} />
        <Btn label="Exportar PDF" variant="ghost" icon="document-outline" onPress={exportPdf} />
      </View>
    </Screen>
  );
}

function SettingRow({ icon, label, value }: { icon: 'document-outline' | 'trash-outline'; label: string; value: string }) {
  return (
    <View style={pd.settingRow}>
      <Ionicons name={icon} size={16} color="#8E8E93" />
      <Text style={pd.settingLabel}>{label}</Text>
      <Text style={pd.settingValue}>{value}</Text>
    </View>
  );
}

function WorkoutRow({ workout, letter, onEdit, onStart, onDelete }: {
  workout: Workout;
  letter: string;
  onEdit: () => void;
  onStart: () => void;
  onDelete: () => void;
}) {
  const day = workout.dayOfWeek ?? '';
  const dayLabel = day ? DAY_LABEL[day] ?? day : 'Livre';
  const dayStyle = DAY_CARD_STYLE[day] ?? DAY_CARD_STYLE.default;
  const duration = estMinutes(workout.items);
  const durationLabel = Number.isFinite(duration) ? `~${duration} min` : '— min';

  return (
    <View style={[pd.card, { borderLeftColor: dayStyle.accent }]}>
      <RightAlignedCoverImage source={workoutCardImage(workout)} sourceAspectRatio={3} />
      <LinearGradient
        colors={['rgba(10,11,14,0.94)', 'rgba(10,11,14,0.78)', 'rgba(10,11,14,0.48)']}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={[pd.dayIcon, { backgroundColor: dayStyle.background }]}>
        {letter ? (
          <Text style={pd.dayLetter}>{letter}</Text>
        ) : (
          <Ionicons name="barbell" size={20} color={dayStyle.accent} />
        )}
      </View>

      <View style={pd.cardCopy}>
        <Text style={pd.cardTitle} numberOfLines={1}>
          {workout.title || 'Treino sem nome'}
        </Text>

        <View style={pd.cardMeta}>
          <Text style={pd.metaText}>{dayLabel}</Text>
          <Text style={pd.metaSeparator}>•</Text>
          <Text style={pd.metaText}>
            {`${workout.items.length} ${workout.items.length === 1 ? 'exercício' : 'exercícios'}`}
          </Text>
          <Text style={pd.metaSeparator}>•</Text>
          <Text style={pd.metaText}>{durationLabel}</Text>
        </View>

        <Pressable
          onPress={onStart}
          accessibilityRole="button"
          accessibilityLabel={`Executar ${workout.title || 'treino'}`}
          style={({ pressed }) => [pd.startButton, pressed && pd.startButtonPressed]}
        >
          <Ionicons name="play-circle" size={14} color="#22C55E" />
          <Text style={pd.startLabel}>Executar</Text>
        </Pressable>
      </View>

      <View style={pd.actions}>
        <Pressable
          onPress={onEdit}
          accessibilityRole="button"
          accessibilityLabel="Editar treino"
          hitSlop={8}
          style={({ pressed, hovered }: any) => [pd.iconButton, (pressed || hovered) && pd.editButtonActive]}
        >
          {({ pressed, hovered }: any) => (
            <Ionicons
              name="create-outline"
              size={20}
              color={pressed || hovered ? '#FFFFFF' : '#6B7280'}
            />
          )}
        </Pressable>
        <Pressable
          onPress={onDelete}
          accessibilityRole="button"
          accessibilityLabel="Excluir treino"
          hitSlop={8}
          style={({ pressed, hovered }: any) => [pd.iconButton, (pressed || hovered) && pd.deleteButtonActive]}
        >
          {({ pressed, hovered }: any) => (
            <Ionicons
              name="trash-outline"
              size={20}
              color={pressed || hovered ? '#E11D48' : '#6B7280'}
            />
          )}
        </Pressable>
      </View>
    </View>
  );
}

const pd = StyleSheet.create({
  missing: { alignItems: 'center', paddingVertical: 64 },
  missingTitle: { color: '#FFFFFF', fontFamily: F.disp, fontSize: 20, marginTop: 12 },
  missingBody: { color: '#8E8E93', fontFamily: F.body, fontSize: 14, marginTop: 6 },
  hero: {
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 18, padding: 18,
  },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  heroCopy: { flex: 1, minWidth: 0 },
  title: { color: '#FFFFFF', fontFamily: F.disp, fontSize: 22, fontWeight: '700' },
  period: { color: '#D1D5DB', fontFamily: F.body, fontSize: 14, marginTop: 8 },
  student: { color: '#8E8E93', fontFamily: F.body, fontSize: 13, marginTop: 10 },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  badgeLabel: { fontFamily: F.bodyS, fontSize: 11 },
  badgeActive: { backgroundColor: 'rgba(34,197,94,0.15)' },
  labelActive: { color: '#22C55E' },
  badgeFuture: { backgroundColor: 'rgba(59,130,246,0.15)' },
  labelFuture: { color: '#3B82F6' },
  badgeExpired: { backgroundColor: 'rgba(142,142,147,0.15)' },
  labelExpired: { color: '#8E8E93' },
  settings: {
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 16, padding: 14, marginTop: 12,
  },
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  settingLabel: { color: '#D1D5DB', fontFamily: F.body, fontSize: 13, flex: 1 },
  settingValue: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 13 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 24, marginBottom: 12 },
  sectionCopy: { flex: 1, minWidth: 0 },
  sectionTitle: { color: '#FFFFFF', fontFamily: F.disp, fontSize: 19, fontWeight: '700' },
  sectionHint: { color: '#8E8E93', fontFamily: F.body, fontSize: 12, marginTop: 4 },
  addButton: {
    minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingHorizontal: 14, borderRadius: 20, backgroundColor: '#E8112D',
  },
  addButtonLabel: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 13 },
  list: { gap: 0 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: '#13151A',
    borderLeftWidth: 3,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  dayIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayLetter: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 18, fontWeight: '700' },
  cardCopy: { flex: 1, minWidth: 0 },
  cardTitle: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 15, fontWeight: '700', marginBottom: 4 },
  cardMeta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  metaText: { color: '#9CA3AF', fontFamily: F.body, fontSize: 12 },
  metaSeparator: { color: '#4B5563', fontFamily: F.body, fontSize: 12 },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
  },
  iconButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', padding: 4 },
  editButtonActive: { backgroundColor: 'rgba(255,255,255,0.03)' },
  deleteButtonActive: { backgroundColor: 'rgba(225, 29, 72, 0.12)' },
  startButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(34, 197, 94, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.3)',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginTop: 10,
  },
  startButtonPressed: { backgroundColor: 'rgba(34, 197, 94, 0.2)' },
  startLabel: { color: '#22C55E', fontFamily: F.bodyS, fontSize: 12 },
  divider: { height: 1, backgroundColor: '#1E2128', marginVertical: 4 },
  empty: {
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30', borderRadius: 16,
    padding: 28, alignItems: 'center',
  },
  emptyTitle: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 15, marginTop: 12 },
  emptyBody: { color: '#8E8E93', fontFamily: F.body, fontSize: 13, marginTop: 6, textAlign: 'center' },
  footer: { flexDirection: 'row', gap: 10, marginTop: 20, marginBottom: 12 },
  pressed: { opacity: 0.75 },
});
