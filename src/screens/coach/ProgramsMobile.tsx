import React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { F } from '../../theme';
import { Loader, Screen } from '../../components/ui';
import { Topbar } from '../../components/Topbar';
import { useBrandTheme } from '../../hooks/useBrandTheme';
import { useApp } from '../../state/appStore';
import { openModal, toast } from '../../state/uiStore';
import { haptic } from '../../services/native';
import { checkProgramExpiration, programPeriod, ProgramView, ProgramStatus, studentProfileId } from '../../domain/programs';
import { Program } from '../../domain/types';
import { shareProgramPdf } from '../../services/programPdf';

type IconName = keyof typeof Ionicons.glyphMap;

const STATUS_LABEL: Record<ProgramStatus, string> = {
  ativo: 'Ativo',
  expirado: 'Expirado',
  futuro: 'Futuro',
};

function statusStyle(status: ProgramStatus) {
  if (status === 'ativo') return { badge: ps.badgeActive, label: ps.labelActive };
  if (status === 'futuro') return { badge: ps.badgeFuture, label: ps.labelFuture };
  return { badge: ps.badgeExpired, label: ps.labelExpired };
}

export default function Programs() {
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const narrow = width < 420;
  const ready = useApp((s) => s.ready);
  const programs = useApp((s) => s.programs);
  const workouts = useApp((s) => s.workouts);
  const students = useApp((s) => s.students);
  const { primary } = useBrandTheme();
  const duplicateProgram = useApp((s) => s.duplicateProgram);
  const deleteProgram = useApp((s) => s.deleteProgram);
  const setActiveProgram = useApp((s) => s.setActiveProgram);

  const views = React.useMemo(
    () => checkProgramExpiration(programs).sort((a, b) => b.program.startDate.localeCompare(a.program.startDate)),
    [programs],
  );

  const openNew = () => { haptic.phase(); openModal({ type: 'programForm' }); };

  const openProgram = (program: Program) => {
    setActiveProgram(program.id);
    nav.navigate('ProgramDetail', { programId: program.id });
  };

  const exportPdf = async (program: Program) => {
    if (!program.settings.allow_pdf_download) {
      toast('Ative "Permitir download em PDF" para exportar.', 'warn');
      return;
    }
    try {
      const student = students.find((s) => studentProfileId(s) === program.studentId);
      await shareProgramPdf(program, workouts, student?.name);
    } catch (e: any) {
      toast(e?.message ?? 'Não foi possível gerar o PDF.', 'err');
    }
  };

  const countWorkouts = (programId: string) => workouts.filter((w) => w.programId === programId).length;

  return (
    <Screen padTop={insets.top + 12} floatingTabs>
      <Topbar current="Programas" />
      <View style={[ps.header, narrow && ps.headerNarrow]}>
        <View style={ps.headerCopy}>
          <Text style={ps.title}>Meus Programas</Text>
          <Text style={ps.subtitle}>{`${programs.length} ${programs.length === 1 ? 'programa' : 'programas'} cadastrado(s)`}</Text>
        </View>
        <Pressable
          onPress={openNew}
          accessibilityRole="button"
          accessibilityLabel="Novo programa"
          style={({ pressed }) => [ps.newButton, narrow && ps.newButtonNarrow, { backgroundColor: primary }, pressed && ps.pressed]}
        >
          <Ionicons name="add" size={18} color="#FFFFFF" />
          <Text style={ps.newButtonLabel}>{narrow ? 'Novo' : 'Novo Programa'}</Text>
        </Pressable>
      </View>

      {!ready ? (
        <View style={ps.loading}><Loader label="Carregando programas" /></View>
      ) : views.length ? (
        <View style={ps.list}>
          {views.map((view) => (
            <ProgramCard
              key={view.program.id}
              view={view}
              workoutCount={countWorkouts(view.program.id)}
              studentName={students.find((s) => studentProfileId(s) === view.program.studentId)?.name}
              onOpen={() => openProgram(view.program)}
              onEdit={() => openModal({ type: 'programForm', id: view.program.id })}
              onDuplicate={() => duplicateProgram(view.program.id)}
              onPdf={() => exportPdf(view.program)}
              onDelete={() => deleteProgram(view.program.id)}
            />
          ))}
        </View>
      ) : (
        <View style={ps.empty}>
          <View style={ps.emptyArt}>
            <Ionicons name="folder-open-outline" size={42} color="#E8112D" />
          </View>
          <Text style={ps.emptyTitle}>Crie seu primeiro programa de treino</Text>
          <Text style={ps.emptyBody}>
            Agrupe treinos em um plano com data de início, fim e aluno responsável.
          </Text>
          <Pressable
            onPress={openNew}
            accessibilityRole="button"
            style={({ pressed }) => [ps.emptyButton, { backgroundColor: primary }, pressed && ps.pressed]}
          >
            <Ionicons name="add" size={18} color="#FFFFFF" />
            <Text style={ps.emptyButtonLabel}>Novo Programa</Text>
          </Pressable>
        </View>
      )}
    </Screen>
  );
}

function ProgramCard({
  view, workoutCount, studentName, onOpen, onEdit, onDuplicate, onPdf, onDelete,
}: {
  view: ProgramView;
  workoutCount: number;
  studentName?: string;
  onOpen: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onPdf: () => void;
  onDelete: () => void;
}) {
  const { program, status } = view;
  const badge = statusStyle(status);
  const workoutLabel = `${workoutCount} ${workoutCount === 1 ? 'treino atribuído' : 'treinos atribuídos'}`;

  return (
    <View style={ps.card}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        style={({ pressed }) => [ps.cardTop, pressed && ps.pressed]}
      >
        <View style={ps.cardCopy}>
          <Text style={ps.cardTitle} numberOfLines={1}>{program.name}</Text>
          <View style={ps.metaRow}>
            <Text style={ps.metaText}>{programPeriod(program)}</Text>
            <Text style={ps.metaDot}>•</Text>
            <Text style={ps.metaText}>{workoutLabel}</Text>
          </View>
          <Text style={ps.studentText} numberOfLines={1}>
            {studentName ?? 'Modelo (sem aluno)'}
          </Text>
        </View>
        <View style={[ps.badge, badge.badge]}>
          <Text style={[ps.badgeLabel, badge.label]}>{STATUS_LABEL[status]}</Text>
        </View>
      </Pressable>

      <View style={ps.actions}>
        <IconAction name="create-outline" label="Editar programa" onPress={onEdit} />
        <IconAction name="copy-outline" label="Duplicar programa" onPress={onDuplicate} />
        <IconAction
          name="document-outline"
          label="Exportar PDF"
          color={program.settings.allow_pdf_download ? '#D1D5DB' : '#6B7280'}
          onPress={onPdf}
        />
        <IconAction name="trash-outline" label="Excluir programa" color="#E8112D" onPress={onDelete} />
      </View>
    </View>
  );
}

function IconAction({ name, label, color = '#8E8E93', onPress }: {
  name: IconName;
  label: string;
  color?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => [ps.action, pressed && ps.pressed]}
    >
      <Ionicons name={name} size={19} color={color} />
    </Pressable>
  );
}

const ps = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  headerNarrow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  headerCopy: { flex: 1, minWidth: 0 },
  title: { color: '#FFFFFF', fontFamily: F.disp, fontSize: 24, fontWeight: '700' },
  subtitle: { color: '#8E8E93', fontFamily: F.body, fontSize: 14, marginTop: 4 },
  newButton: {
    minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingHorizontal: 14, borderRadius: 20, backgroundColor: '#E8112D', flexShrink: 0, alignSelf: 'flex-start',
  },
  newButtonNarrow: { alignSelf: 'center', marginLeft: 'auto' },
  newButtonLabel: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 14 },
  pressed: { opacity: 0.78 },
  loading: { paddingVertical: 48, alignItems: 'center' },
  list: { marginTop: 20 },
  card: {
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 16, padding: 14, marginBottom: 10, overflow: 'hidden',
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  cardCopy: { flex: 1, minWidth: 0 },
  cardTitle: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 18, fontWeight: '700' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7, marginTop: 6 },
  metaText: { color: '#8E8E93', fontFamily: F.body, fontSize: 14, flexShrink: 1 },
  metaDot: { color: '#6B7280', fontFamily: F.body, fontSize: 14 },
  studentText: { color: '#6B7280', fontFamily: F.body, fontSize: 13, marginTop: 6 },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, flexShrink: 0 },
  badgeLabel: { fontFamily: F.bodyS, fontSize: 11, fontWeight: '600' },
  badgeActive: { backgroundColor: 'rgba(34,197,94,0.15)' },
  labelActive: { color: '#22C55E' },
  badgeExpired: { backgroundColor: 'rgba(142,142,147,0.15)' },
  labelExpired: { color: '#8E8E93' },
  badgeFuture: { backgroundColor: 'rgba(59,130,246,0.15)' },
  labelFuture: { color: '#3B82F6' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 18, marginTop: 12, flexWrap: 'wrap' },
  action: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  empty: { paddingTop: 72, alignItems: 'center', paddingHorizontal: 12 },
  emptyArt: {
    width: 88, height: 88, borderRadius: 44, backgroundColor: '#141519',
    borderWidth: 1, borderColor: '#2A2B30', alignItems: 'center', justifyContent: 'center',
  },
  emptyTitle: { color: '#FFFFFF', fontFamily: F.disp, fontSize: 20, fontWeight: '700', marginTop: 20, textAlign: 'center' },
  emptyBody: { color: '#8E8E93', fontFamily: F.body, fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 10 },
  emptyButton: {
    minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingHorizontal: 22, borderRadius: 24, backgroundColor: '#E8112D', marginTop: 24,
  },
  emptyButtonLabel: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 15 },
});