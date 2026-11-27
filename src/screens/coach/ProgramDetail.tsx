import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { F } from '../../theme';
import { Btn, Screen } from '../../components/ui';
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
          {list.map((workout) => (
            <WorkoutRow
              key={workout.id}
              workout={workout}
              onEdit={() => nav.navigate('Builder', { id: workout.id, programId: program.id })}
              onStart={() => start(workout)}
              onDelete={() => deleteWorkout(workout.id)}
            />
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

function WorkoutRow({ workout, onEdit, onStart, onDelete }: {
  workout: Workout;
  onEdit: () => void;
  onStart: () => void;
  onDelete: () => void;
}) {
  return (
    <View style={pd.card}>
      <View style={pd.cardTop}>
        <View style={pd.cardCopy}>
          <Text style={pd.cardTitle} numberOfLines={1}>{workout.title || 'Treino sem nome'}</Text>
          <Text style={pd.cardMeta}>
            {`${workout.dayOfWeek ? DAY_LABEL[workout.dayOfWeek] ?? workout.dayOfWeek : 'Livre'} · ${workout.items.length} exercícios · ~${estMinutes(workout.items)} min`}
          </Text>
        </View>
        <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel="Editar treino" hitSlop={8} style={pd.iconButton}>
          <Ionicons name="create-outline" size={19} color="#8E8E93" />
        </Pressable>
        <Pressable onPress={onDelete} accessibilityRole="button" accessibilityLabel="Excluir treino" hitSlop={8} style={pd.iconButton}>
          <Ionicons name="trash-outline" size={19} color="#E8112D" />
        </Pressable>
      </View>
      <Pressable
        onPress={onStart}
        accessibilityRole="button"
        style={({ pressed }) => [pd.startButton, pressed && pd.pressed]}
      >
        <Ionicons name="play" size={14} color="#22C55E" />
        <Text style={pd.startLabel}>Executar treino</Text>
      </Pressable>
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
  list: { gap: 10 },
  card: {
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 16, padding: 14,
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  cardCopy: { flex: 1, minWidth: 0 },
  cardTitle: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 16 },
  cardMeta: { color: '#8E8E93', fontFamily: F.body, fontSize: 12, marginTop: 5 },
  iconButton: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  startButton: {
    marginTop: 12, minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    borderRadius: 18, backgroundColor: 'rgba(34,197,94,0.12)', borderWidth: 1, borderColor: 'rgba(34,197,94,0.3)',
  },
  startLabel: { color: '#22C55E', fontFamily: F.bodyS, fontSize: 12 },
  empty: {
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30', borderRadius: 16,
    padding: 28, alignItems: 'center',
  },
  emptyTitle: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 15, marginTop: 12 },
  emptyBody: { color: '#8E8E93', fontFamily: F.body, fontSize: 13, marginTop: 6, textAlign: 'center' },
  footer: { flexDirection: 'row', gap: 10, marginTop: 20, marginBottom: 12 },
  pressed: { opacity: 0.75 },
});
