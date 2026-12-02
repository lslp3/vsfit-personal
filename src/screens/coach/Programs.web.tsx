import React from 'react';
import {
  Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { F } from '../../theme';
import { Loader, Screen } from '../../components/ui';
import { Topbar } from '../../components/Topbar';
import { WEB } from '../../components/dashboard';
import { useApp } from '../../state/appStore';
import { openModal, toast } from '../../state/uiStore';
import { checkProgramExpiration, ProgramStatus, programPeriod, ProgramView, studentProfileId } from '../../domain/programs';
import { Program } from '../../domain/types';
import { shareProgramPdf } from '../../services/programPdf';

type StatusFilter = 'all' | ProgramStatus;
type SortMode = 'recent' | 'oldest' | 'name';
type TabMode = 'all' | 'active' | 'expired';

const STATUS_LABEL: Record<ProgramStatus, string> = {
  ativo: 'Ativo',
  expirado: 'Encerrado',
  futuro: 'Agendado',
};

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Todos os status' },
  { value: 'ativo', label: 'Ativos' },
  { value: 'futuro', label: 'Agendados' },
  { value: 'expirado', label: 'Encerrados' },
];

const SORT_OPTIONS: { value: SortMode; label: string }[] = [
  { value: 'recent', label: 'Mais recentes' },
  { value: 'oldest', label: 'Mais antigos' },
  { value: 'name', label: 'Nome do programa' },
];

export default function ProgramsWeb() {
  const nav = useNavigation<any>();
  const { width } = useWindowDimensions();
  const isMobile = width < 720;
  const ready = useApp((state) => state.ready);
  const programs = useApp((state) => state.programs);
  const workouts = useApp((state) => state.workouts);
  const students = useApp((state) => state.students);
  const duplicateProgram = useApp((state) => state.duplicateProgram);
  const deleteProgram = useApp((state) => state.deleteProgram);
  const setActiveProgram = useApp((state) => state.setActiveProgram);
  const [query, setQuery] = React.useState('');
  const [tab, setTab] = React.useState<TabMode>('all');
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>('all');
  const [sortMode, setSortMode] = React.useState<SortMode>('recent');
  const [openMenu, setOpenMenu] = React.useState<'status' | 'sort' | null>(null);

  const views = React.useMemo(
    () => checkProgramExpiration(programs),
    [programs],
  );
  const studentsById = React.useMemo(
    () => new Map(students.map((student) => [studentProfileId(student), student])),
    [students],
  );
  const activeCount = views.filter((view) => view.status === 'ativo').length;
  const expiredCount = views.filter((view) => view.status === 'expirado').length;
  const linkedStudentCount = new Set(
    programs.map((program) => program.studentId).filter((studentId): studentId is string => !!studentId),
  ).size;

  const filtered = React.useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('pt-BR');
    return [...views]
      .filter((view) => {
        if (tab === 'active' && view.status !== 'ativo') return false;
        if (tab === 'expired' && view.status !== 'expirado') return false;
        if (statusFilter !== 'all' && view.status !== statusFilter) return false;
        if (!normalizedQuery) return true;
        const studentName = studentsById.get(view.program.studentId ?? '')?.name ?? '';
        return `${view.program.name} ${studentName}`.toLocaleLowerCase('pt-BR').includes(normalizedQuery);
      })
      .sort((a, b) => {
        if (sortMode === 'name') return a.program.name.localeCompare(b.program.name, 'pt-BR');
        if (sortMode === 'oldest') return a.program.createdAt - b.program.createdAt;
        return b.program.createdAt - a.program.createdAt
          || b.program.startDate.localeCompare(a.program.startDate);
      });
  }, [query, sortMode, statusFilter, studentsById, tab, views]);

  const openNew = () => openModal({ type: 'programForm' });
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
      const student = studentsById.get(program.studentId ?? '');
      await shareProgramPdf(program, workouts, student?.name);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Não foi possível gerar o PDF.', 'err');
    }
  };

  const tabs: { value: TabMode; label: string; count: number }[] = [
    { value: 'all', label: 'Todos', count: views.length },
    { value: 'active', label: 'Ativos', count: activeCount },
    { value: 'expired', label: 'Encerrados', count: expiredCount },
  ];

  return (
    <View style={styles.root}>
      <Screen pad={false}>
        <SafeAreaView style={styles.safeArea} edges={['top']}>
          <View style={[styles.content, { paddingHorizontal: width >= 768 ? 32 : 16 }]}>
            <Topbar current="Programas" />

            <View style={[styles.pageHeader, isMobile && styles.pageHeaderMobile]}>
              <View style={styles.headerCopy}>
                <Text style={styles.kicker}>PERIODIZAÇÃO E ACOMPANHAMENTO</Text>
                <Text style={styles.pageTitle}>Meus programas</Text>
                <Text style={styles.pageSubtitle}>
                  {`${programs.length} ${programs.length === 1 ? 'programa cadastrado' : 'programas cadastrados'} para acompanhar a evolução dos seus alunos.`}
                </Text>
              </View>
              <Pressable
                onPress={openNew}
                accessibilityRole="button"
                style={({ pressed, hovered }: any) => [
                  styles.primaryButton,
                  (pressed || hovered) && styles.primaryButtonHover,
                ]}
              >
                <Ionicons name="add" size={17} color="#FFFFFF" />
                <Text style={styles.primaryButtonText}>Novo programa</Text>
              </Pressable>
            </View>

            <View style={[styles.metrics, isMobile && styles.metricsMobile]}>
              <Metric label="Programas cadastrados" value={programs.length} />
              <Metric label="Programas ativos" value={activeCount} tone="green" />
              <Metric label="Alunas vinculadas" value={linkedStudentCount} />
            </View>

            <View style={[styles.filterRow, isMobile && styles.filterStack]}>
              <View style={styles.searchBox}>
                <Ionicons name="search-outline" size={17} color={WEB.dim} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Buscar programa ou aluno"
                  placeholderTextColor={WEB.dim}
                  accessibilityLabel="Buscar programa ou aluno"
                  style={styles.searchInput}
                />
                {!!query && (
                  <Pressable
                    onPress={() => setQuery('')}
                    accessibilityRole="button"
                    accessibilityLabel="Limpar busca"
                    style={styles.clearSearch}
                  >
                    <Ionicons name="close-circle" size={16} color={WEB.dim} />
                  </Pressable>
                )}
              </View>
              <View style={[styles.filterControls, isMobile && styles.filterControlsMobile]}>
                <FilterMenu
                  label={STATUS_OPTIONS.find((option) => option.value === statusFilter)?.label ?? 'Status'}
                  options={STATUS_OPTIONS}
                  selected={statusFilter}
                  isOpen={openMenu === 'status'}
                  onToggle={() => setOpenMenu(openMenu === 'status' ? null : 'status')}
                  onSelect={(value) => { setStatusFilter(value); setOpenMenu(null); }}
                />
                <FilterMenu
                  label={SORT_OPTIONS.find((option) => option.value === sortMode)?.label ?? 'Ordenar'}
                  options={SORT_OPTIONS}
                  selected={sortMode}
                  isOpen={openMenu === 'sort'}
                  onToggle={() => setOpenMenu(openMenu === 'sort' ? null : 'sort')}
                  onSelect={(value) => { setSortMode(value); setOpenMenu(null); }}
                />
              </View>
            </View>

            <View style={styles.tabs}>
              {tabs.map((item) => {
                const active = tab === item.value;
                return (
                  <Pressable
                    key={item.value}
                    onPress={() => setTab(item.value)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    style={[styles.tab, active && styles.tabActive]}
                  >
                    <Text style={[styles.tabText, active && styles.tabTextActive]}>{item.label}</Text>
                    <Text style={[styles.tabCount, active && styles.tabCountActive]}>{item.count}</Text>
                  </Pressable>
                );
              })}
            </View>

            {!ready ? (
              <View style={styles.loading}><Loader label="Carregando programas" /></View>
            ) : filtered.length ? (
              <View style={styles.programList}>
                {filtered.map((view) => {
                  const program = view.program;
                  const studentName = studentsById.get(program.studentId ?? '')?.name;
                  const workoutCount = workouts.filter((workout) => workout.programId === program.id).length;
                  return (
                    <ProgramCard
                      key={program.id}
                      view={view}
                      studentName={studentName}
                      workoutCount={workoutCount}
                      mobile={isMobile}
                      onOpen={() => openProgram(program)}
                      onEdit={() => openModal({ type: 'programForm', id: program.id })}
                      onDuplicate={() => { void duplicateProgram(program.id); }}
                      onExport={() => { void exportPdf(program); }}
                      onDelete={() => { void deleteProgram(program.id); }}
                    />
                  );
                })}
              </View>
            ) : (
              <View style={styles.empty}>
                <View style={styles.emptyIcon}>
                  <Ionicons name={query || tab !== 'all' || statusFilter !== 'all' ? 'search-outline' : 'layers-outline'} size={25} color={WEB.redSoft} />
                </View>
                <Text style={styles.emptyTitle}>
                  {programs.length ? 'Nenhum programa encontrado' : 'Organize seus treinos em programas'}
                </Text>
                <Text style={styles.emptyText}>
                  {programs.length
                    ? 'Ajuste a busca ou os filtros e tente novamente.'
                    : 'Crie um programa com período, aluno e treinos para acompanhar cada etapa.'}
                </Text>
                {programs.length ? (
                  <Pressable
                    onPress={() => { setQuery(''); setTab('all'); setStatusFilter('all'); }}
                    style={({ hovered, pressed }: any) => [styles.clearFilters, (hovered || pressed) && styles.actionHover]}
                  >
                    <Text style={styles.clearFiltersText}>Limpar filtros</Text>
                  </Pressable>
                ) : (
                  <Pressable onPress={openNew} style={styles.emptyButton}>
                    <Ionicons name="add" size={16} color="#FFFFFF" />
                    <Text style={styles.primaryButtonText}>Criar programa</Text>
                  </Pressable>
                )}
              </View>
            )}
          </View>
        </SafeAreaView>
      </Screen>
    </View>
  );
}

function Metric({ label, value, tone = 'default' }: { label: string; value: number; tone?: 'default' | 'green' }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={[styles.metricValue, tone === 'green' && styles.metricValueGreen]}>
        {String(value).padStart(2, '0')}
      </Text>
    </View>
  );
}

function ProgramCard({
  view, studentName, workoutCount, mobile, onOpen, onEdit, onDuplicate, onExport, onDelete,
}: {
  view: ProgramView;
  studentName?: string;
  workoutCount: number;
  mobile: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onExport: () => void;
  onDelete: () => void;
}) {
  const { program, status } = view;
  const badgeStyle = status === 'ativo' ? styles.statusActive : status === 'futuro' ? styles.statusFuture : styles.statusExpired;

  return (
    <View style={[styles.programCard, mobile && styles.programCardMobile]}>
      <View style={styles.programInfo}>
        <View style={styles.programHeading}>
          <Text style={styles.programName} numberOfLines={1}>{program.name}</Text>
          <View style={[styles.statusBadge, badgeStyle]}>
            <Text style={[styles.statusText, status === 'ativo' ? styles.statusTextActive : status === 'futuro' ? styles.statusTextFuture : styles.statusTextExpired]}>
              {STATUS_LABEL[status]}
            </Text>
          </View>
        </View>
        <View style={styles.programMeta}>
          <Ionicons name="person-outline" size={13} color={WEB.dim} />
          <Text style={styles.metaText}>{studentName ?? 'Modelo (sem aluno)'}</Text>
          <View style={styles.metaSeparator} />
          <Ionicons name="calendar-outline" size={13} color={WEB.dim} />
          <Text style={styles.metaText}>{programPeriod(program)}</Text>
          <View style={styles.metaSeparator} />
          <Ionicons name="barbell-outline" size={13} color={WEB.dim} />
          <Text style={styles.metaText}>
            {`${workoutCount} ${workoutCount === 1 ? 'treino atribuído' : 'treinos atribuídos'}`}
          </Text>
        </View>
        <Pressable
          onPress={onOpen}
          accessibilityRole="button"
          style={({ pressed, hovered }: any) => [
            styles.detailButton,
            (pressed || hovered) && styles.detailButtonHover,
          ]}
        >
          <Text style={styles.detailButtonText}>Ver detalhes</Text>
          <Ionicons name="arrow-forward" size={14} color={WEB.redSoft} />
        </Pressable>
      </View>

      <View style={[styles.actionGroup, mobile && styles.actionGroupMobile]}>
        <ActionButton icon="create-outline" label="Editar" onPress={onEdit} />
        <ActionButton icon="copy-outline" label="Duplicar" onPress={onDuplicate} />
        <ActionButton
          icon="document-text-outline"
          label="Exportar PDF"
          onPress={onExport}
          disabled={!program.settings.allow_pdf_download}
        />
        <ActionButton icon="trash-outline" label="Excluir" onPress={onDelete} danger />
      </View>
    </View>
  );
}

function ActionButton({
  icon, label, onPress, danger, disabled,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ hovered, pressed }: any) => [
        styles.actionButton,
        danger && styles.actionDanger,
        disabled && styles.actionDisabled,
        (hovered || pressed) && !disabled && styles.actionHover,
      ]}
    >
      <Ionicons name={icon} size={14} color={danger ? WEB.redSoft : disabled ? WEB.dim : WEB.muted} />
      <Text style={[styles.actionText, danger && styles.actionTextDanger, disabled && styles.actionTextDisabled]}>
        {label}
      </Text>
    </Pressable>
  );
}

function FilterMenu<T extends string>({
  label, options, selected, isOpen, onToggle, onSelect,
}: {
  label: string;
  options: { value: T; label: string }[];
  selected: T;
  isOpen: boolean;
  onToggle: () => void;
  onSelect: (value: T) => void;
}) {
  return (
    <View style={[styles.filterMenu, isOpen && styles.filterMenuOpen]}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        style={({ hovered, pressed }: any) => [
          styles.filterButton,
          (hovered || pressed || isOpen) && styles.filterButtonHover,
        ]}
      >
        <Text style={styles.filterButtonText} numberOfLines={1}>{label}</Text>
        <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={13} color={WEB.muted} />
      </Pressable>
      {isOpen && (
        <View style={styles.dropdown}>
          {options.map((option) => (
            <Pressable
              key={option.value}
              onPress={() => onSelect(option.value)}
              style={({ hovered, pressed }: any) => [
                styles.dropdownOption,
                option.value === selected && styles.dropdownOptionSelected,
                (hovered || pressed) && styles.dropdownOptionHover,
              ]}
            >
              <Text style={[styles.dropdownLabel, option.value === selected && styles.dropdownLabelSelected]}>
                {option.label}
              </Text>
              {option.value === selected && <Ionicons name="checkmark" size={14} color={WEB.redSoft} />}
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WEB.bg },
  safeArea: { flex: 1 },
  content: {
    width: '100%', maxWidth: 1400, alignSelf: 'center',
    paddingTop: 16, paddingBottom: 36,
  },
  pageHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 20, marginTop: 22, marginBottom: 20 },
  pageHeaderMobile: { flexDirection: 'column', alignItems: 'stretch', gap: 14 },
  headerCopy: { flex: 1, minWidth: 0 },
  kicker: { color: WEB.red, fontFamily: F.bodyB, fontSize: 9, letterSpacing: 1.1, marginBottom: 6 },
  pageTitle: { color: WEB.text, fontFamily: F.disp, fontSize: 22, fontWeight: '700' },
  pageSubtitle: { color: WEB.muted, fontFamily: F.body, fontSize: 11, marginTop: 5 },
  primaryButton: {
    minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingHorizontal: 16, borderRadius: 9, backgroundColor: WEB.red,
  },
  primaryButtonHover: { backgroundColor: '#BE123C' },
  primaryButtonText: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 10 },
  metrics: { flexDirection: 'row', gap: 14, marginBottom: 16 },
  metricsMobile: { flexWrap: 'wrap' },
  metric: {
    flex: 1, minWidth: 160, minHeight: 72, justifyContent: 'space-between',
    padding: 14, backgroundColor: WEB.card, borderWidth: 1, borderColor: WEB.border, borderRadius: 10,
  },
  metricLabel: { color: WEB.muted, fontFamily: F.body, fontSize: 9.5 },
  metricValue: { color: WEB.text, fontFamily: F.monoB, fontSize: 20, marginTop: 8 },
  metricValueGreen: { color: WEB.green },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  filterStack: { flexDirection: 'column', alignItems: 'stretch' },
  searchBox: {
    flex: 1, minWidth: 0, minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 9,
    paddingHorizontal: 12, backgroundColor: WEB.card, borderWidth: 1, borderColor: WEB.border, borderRadius: 9,
  },
  searchInput: { flex: 1, minWidth: 0, color: WEB.text, fontFamily: F.body, fontSize: 11, paddingVertical: 0, outlineStyle: 'none' } as any,
  clearSearch: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  filterControls: { flexDirection: 'row', gap: 10, zIndex: 10 },
  filterControlsMobile: { width: '100%' },
  filterMenu: { flex: 1, minWidth: 120, position: 'relative', zIndex: 1 },
  filterMenuOpen: { zIndex: 20 },
  filterButton: {
    minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    paddingHorizontal: 12, backgroundColor: WEB.card, borderWidth: 1, borderColor: WEB.border, borderRadius: 9,
  },
  filterButtonHover: { borderColor: '#343944', backgroundColor: '#1A1D24' },
  filterButtonText: { flex: 1, color: WEB.muted, fontFamily: F.bodyM, fontSize: 9.5 },
  dropdown: {
    position: 'absolute', top: 44, right: 0, left: 0, zIndex: 100,
    backgroundColor: '#171A20', borderWidth: 1, borderColor: '#30343E', borderRadius: 9,
    padding: 4, shadowColor: '#000000', shadowOpacity: 0.3, shadowRadius: 12, elevation: 8,
  },
  dropdownOption: { minHeight: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 8, borderRadius: 6 },
  dropdownOptionSelected: { backgroundColor: 'rgba(225, 29, 72, 0.1)' },
  dropdownOptionHover: { backgroundColor: '#20242C' },
  dropdownLabel: { color: WEB.muted, fontFamily: F.body, fontSize: 9.5 },
  dropdownLabelSelected: { color: WEB.redSoft, fontFamily: F.bodyB },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  tab: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 11, borderRadius: 8 },
  tabActive: { backgroundColor: '#1C1F26' },
  tabText: { color: WEB.muted, fontFamily: F.bodyM, fontSize: 9.5 },
  tabTextActive: { color: WEB.text },
  tabCount: { color: WEB.dim, fontFamily: F.mono, fontSize: 8 },
  tabCountActive: { color: WEB.redSoft },
  loading: { paddingVertical: 56, alignItems: 'center' },
  programList: { gap: 10 },
  programCard: {
    flexDirection: 'row', alignItems: 'center', gap: 18,
    padding: 14, backgroundColor: WEB.card, borderWidth: 1, borderColor: WEB.border, borderRadius: 11,
  },
  programCardMobile: { flexDirection: 'column', alignItems: 'stretch', gap: 13 },
  programInfo: { flex: 1, minWidth: 0 },
  programHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  programName: { flex: 1, color: WEB.text, fontFamily: F.bodyB, fontSize: 12.5 },
  statusBadge: { minWidth: 64, alignItems: 'center', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 20 },
  statusActive: { backgroundColor: 'rgba(34, 197, 94, 0.08)' },
  statusFuture: { backgroundColor: 'rgba(59, 130, 246, 0.12)' },
  statusExpired: { backgroundColor: 'rgba(107, 114, 128, 0.15)' },
  statusText: { fontFamily: F.bodyB, fontSize: 8 },
  statusTextActive: { color: WEB.green },
  statusTextFuture: { color: '#60A5FA' },
  statusTextExpired: { color: WEB.muted },
  programMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7, marginTop: 8 },
  metaText: { color: WEB.muted, fontFamily: F.body, fontSize: 9 },
  metaSeparator: { width: 3, height: 3, borderRadius: 2, backgroundColor: '#4B5563', marginHorizontal: 2 },
  detailButton: {
    alignSelf: 'flex-start', minHeight: 29, flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 10, marginTop: 10, backgroundColor: '#0A0B0E', borderRadius: 7,
  },
  detailButtonHover: { backgroundColor: '#242832' },
  detailButtonText: { color: WEB.redSoft, fontFamily: F.bodyB, fontSize: 9 },
  actionGroup: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 7 },
  actionGroupMobile: { justifyContent: 'flex-start' },
  actionButton: {
    minHeight: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5,
    paddingHorizontal: 9, borderWidth: 1, borderColor: '#2A2D35', borderRadius: 7,
  },
  actionDanger: { backgroundColor: '#0A0B0E', borderColor: 'transparent' },
  actionDisabled: { opacity: 0.5 },
  actionHover: { backgroundColor: '#20242C', borderColor: '#3A3F4A' },
  actionText: { color: WEB.muted, fontFamily: F.bodyM, fontSize: 8.5 },
  actionTextDanger: { color: WEB.redSoft },
  actionTextDisabled: { color: WEB.dim },
  empty: {
    minHeight: 240, alignItems: 'center', justifyContent: 'center',
    padding: 24, backgroundColor: WEB.card, borderWidth: 1, borderColor: WEB.border, borderRadius: 12,
  },
  emptyIcon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1D2028', borderRadius: 14 },
  emptyTitle: { color: WEB.text, fontFamily: F.bodyB, fontSize: 13, marginTop: 13, textAlign: 'center' },
  emptyText: { maxWidth: 380, color: WEB.muted, fontFamily: F.body, fontSize: 10, lineHeight: 15, marginTop: 6, textAlign: 'center' },
  clearFilters: { minHeight: 32, justifyContent: 'center', marginTop: 8 },
  clearFiltersText: { color: WEB.redSoft, fontFamily: F.bodyB, fontSize: 10 },
  emptyButton: {
    minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingHorizontal: 14, marginTop: 16, backgroundColor: WEB.red, borderRadius: 8,
  },
});
