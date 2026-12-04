import React from 'react';
import {
  Platform, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Btn, Card, Empty, Loader, Row, Screen, Select, Spacer } from '../../components/ui';
import { useApp, streakOf } from '../../state/appStore';
import { Student } from '../../domain/types';
import { timeAgo } from '../../domain/library';
import { SUBSCRIPTION_LIMITS, isUnlimitedStudents } from '../../domain/subscriptions';
import { F, S, alpha, initials } from '../../theme';
import { openModal, toast } from '../../state/uiStore';
import { haptic } from '../../services/native';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { Topbar } from '../../components/Topbar';
import { MetricCard, WEB } from '../../components/dashboard';
import {
  AdherenceMeter,
  GoalSelect,
  InviteCta,
  StudentTableRow,
  StudentSort,
  StudentsPagination,
  StudentsTable,
  StatusBadge,
  StatusTab,
  StatusTabs,
  adherencePct,
} from '../../components/students';

type Filter = 'todos' | 'ativo' | 'pendente' | 'pausado';
type Sort = StudentSort;

const PAGE_SIZE = 8;

const GOALS = [
  { value: 'todos', label: 'todos' },
  { value: 'hipertrofia', label: 'hipertrofia' },
  { value: 'forca', label: 'forÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â§a' },
  { value: 'emagrecimento', label: 'emagrecimento' },
  { value: 'condicionamento', label: 'condicionamento' },
];

const SORTS: { value: Sort; label: string }[] = [
  { value: 'nome', label: 'Nome AÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œZ' },
  { value: 'adesao', label: 'Maior adesÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£o' },
  { value: 'recente', label: 'Mais recentes' },
];

/** Remove acentos para comparar objetivos ("ForÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â§a" -> "forca"). */
const normalize = (value: string) =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');

function csvCell(value: string | number) {
  let text = String(value).replace(/[\r\n]+/g, ' ');
  if (/^\s*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export default function Students() {
  const nav = useNavigation<any>();
  const ready = useApp((s) => s.ready);
  const students = useApp((s) => s.students);
  const sessions = useApp((s) => s.sessions);
  const mode = useApp((s) => s.mode);
  const subscriptionTier = useApp((s) => s.coach.subscriptionTier);
  const deleteStudents = useApp((s) => s.deleteStudents);
  const syncStudents = useApp((s) => s.syncStudents);

  const isDesktop = useIsDesktop();
  const { width } = useWindowDimensions();
  const isWide = width >= 768;
  const metricsInline = isWide || Platform.OS === 'android';

  const [q, setQ] = React.useState('');
  const [filter, setFilter] = React.useState<Filter>('todos');
  const [goal, setGoal] = React.useState('todos');
  const [sort, setSort] = React.useState<Sort>('nome');
  const [page, setPage] = React.useState(1);
  const [sel, setSel] = React.useState<Set<string>>(new Set());
  const [selectMode, setSelectMode] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);

  useFocusEffect(React.useCallback(() => {
    if (mode === 'supabase') void syncStudents();
  }, [mode, syncStudents]));

  const list = React.useMemo(() => {
    let arr = [...students];
    const term = q.trim().toLocaleLowerCase('pt-BR');
    if (term) {
      arr = arr.filter((student) =>
        student.name.toLocaleLowerCase('pt-BR').includes(term)
        || student.email.toLocaleLowerCase('pt-BR').includes(term),
      );
    }
    if (filter !== 'todos') arr = arr.filter((student) => student.status === filter);
    if (goal !== 'todos') arr = arr.filter((student) => normalize(student.goal).includes(goal));
    arr.sort((a, b) =>
      sort === 'adesao' ? adherencePct(b) - adherencePct(a)
        : sort === 'recente' ? b.since.localeCompare(a.since)
          : a.name.localeCompare(b.name, 'pt-BR'));
    return arr;
  }, [students, q, filter, goal, sort]);

  // Paginacao sempre volta ao topo quando um filtro muda.
  React.useEffect(() => { setPage(1); }, [q, filter, goal, sort]);

  const lastSession = React.useMemo(() => {
    const map = new Map<string, number>();
    sessions.forEach((session) => {
      const current = map.get(session.studentId) ?? 0;
      if (session.ts > current) map.set(session.studentId, session.ts);
    });
    return map;
  }, [sessions]);

  const count = (value: Filter) => value === 'todos'
    ? students.length
    : students.filter((student) => student.status === value).length;

  const activeCount = count('ativo');
  const pendingCount = count('pendente');

  const activeStudents = students.filter((student) => student.status === 'ativo');
  const withAdherence = activeStudents.filter((student) => student.adherence != null);
  const averageAdherence = withAdherence.length
    ? Math.round(withAdherence.reduce((acc, student) => acc + adherencePct(student), 0) / withAdherence.length)
    : 0;

  const tier = subscriptionTier ?? (mode === 'demo' ? 'pro' : 'free');
  const canExport = tier !== 'free';
  const studentLimit = SUBSCRIPTION_LIMITS[tier];
  const unlimited = isUnlimitedStudents(studentLimit);
  const studentCount = students.length;
  const atLimit = studentCount >= studentLimit;
  const planHint = unlimited
    ? 'sem limite de vagas no seu plano'
    : `${studentCount} de ${studentLimit} vagas ocupadas`;

  const openAddStudent = () => {
    haptic.tap();
    if (atLimit) { openModal({ type: 'studentLimit' }); return; }
    openModal({ type: 'studentForm' });
  };

  const openDetails = (studentId: string) =>
    nav.navigate('StudentDetail', { studentId, tab: 'overview' });

  const openMessage = (studentId: string) => {
    useApp.getState().setActiveStudent(studentId);
    openModal({ type: 'message' });
  };

  const toggle = (id: string) => {
    const next = new Set(sel);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSel(next);
    setSelectMode(next.size > 0);
    haptic.tap();
  };

  const allSelected = list.length > 0 && list.every((student) => sel.has(student.id));
  const toggleAll = () => {
    const next = allSelected ? new Set<string>() : new Set(list.map((student) => student.id));
    setSel(next);
    setSelectMode(next.size > 0);
  };

  const askDelete = () => {
    const ids = [...sel];
    openModal({
      type: 'confirm',
      title: 'Excluir alunos selecionados?',
      body: `${ids.length} aluno(s) serÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£o removidos. Os treinos vinculados ficarÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£o como modelos.`,
      confirmLabel: 'Excluir',
      danger: true,
      onConfirm: async () => {
        await deleteStudents(ids);
        setSel(new Set());
        setSelectMode(false);
      },
    });
  };

  const pageCount = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(1, page), pageCount);
  const start = (safePage - 1) * PAGE_SIZE;
  const tableRows: StudentTableRow[] = list.slice(start, start + PAGE_SIZE).map((student) => ({
    student,
    adherence: adherencePct(student),
    lastSessionTs: lastSession.get(student.id) ?? null,
  }));

  const tabs: StatusTab[] = [
    { key: 'todos', label: 'Todos', count: count('todos') },
    { key: 'ativo', label: 'Ativos', count: activeCount },
    { key: 'pendente', label: 'Pendentes', count: pendingCount },
    { key: 'pausado', label: 'Pausados', count: count('pausado') },
  ];

  const exportStudents = async () => {
    if (!canExport) {
      haptic.tap();
      openModal({ type: 'subscription' });
      return;
    }
    if (exporting) return;
    if (!list.length) {
      toast('NÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£o hÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¡ alunos para exportar com os filtros atuais.', 'info');
      return;
    }

    setExporting(true);
    let temporaryUri: string | null = null;
    try {
      const headers = ['Nome', 'E-mail', 'Objetivo', 'Status', 'AdesÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£o', 'Cadastro', 'ÃƒÆ’Ã†â€™Ãƒâ€¦Ã‚Â¡ltimo treino'];
      const rows = list.map((student) => {
        const lastSessionTs = lastSession.get(student.id);
        const statusLabel = student.status === 'ativo' ? 'Ativo'
          : student.status === 'pendente' ? 'Pendente' : 'Pausado';
        return [
          student.name,
          student.email,
          student.goal,
          statusLabel,
          `${adherencePct(student)}%`,
          student.since,
          lastSessionTs ? new Date(lastSessionTs).toLocaleDateString('pt-BR') : 'Ainda nÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£o treinou',
        ];
      });
      const csv = `\uFEFF${[headers, ...rows].map((row) => row.map(csvCell).join(';')).join('\r\n')}`;
      const fileName = `vsfit-alunos-${new Date().toISOString().slice(0, 10)}.csv`;

      if (Platform.OS === 'web') {
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        if (!FileSystem.cacheDirectory) throw new Error('O armazenamento temporÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¡rio nÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£o estÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¡ disponÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â­vel.');
        temporaryUri = `${FileSystem.cacheDirectory}${fileName}`;
        await FileSystem.writeAsStringAsync(temporaryUri, csv, { encoding: FileSystem.EncodingType.UTF8 });
        const sharingAvailable = await Sharing.isAvailableAsync();
        if (!sharingAvailable) throw new Error('O compartilhamento de arquivos nÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£o estÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¡ disponÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â­vel neste dispositivo.');
        await Sharing.shareAsync(temporaryUri, {
          mimeType: 'text/csv',
          dialogTitle: 'Exportar lista de alunos',
          UTI: 'public.comma-separated-values-text',
        });
      }
      toast(`Lista de ${list.length} alunos exportada.`, 'ok');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'NÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£o foi possÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â­vel exportar a lista de alunos.', 'err');
    } finally {
      if (temporaryUri) {
        await FileSystem.deleteAsync(temporaryUri, { idempotent: true }).catch((error) => {
          console.warn('NÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£o foi possÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â­vel remover o arquivo CSV temporÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¡rio:', error);
        });
      }
      setExporting(false);
    }
  };

  return (
    <View style={ss.root}>
      <Screen pad={false}>
        <SafeAreaView style={ss.safeArea} edges={['top']}>
          <View style={[ss.content, { paddingHorizontal: width >= 768 ? 32 : 16 }]}>
            <Topbar current="Alunos" />

            {/* Cabecalho da pagina */}
            <View style={[ss.pageHead, isWide && ss.pageHeadWide]}>
              <View style={ss.pageHeadCopy}>
                <Text style={ss.eyebrow}>GESTÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢O DE ALUNOS</Text>
                <Text style={[ss.title, isDesktop && ss.titleDesktop]}>Cada aluno, uma evoluÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â§ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£o.</Text>
                <Text style={ss.subtitle}>
                  Acompanhe a consistÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Âªncia e mantenha seus alunos por perto.
                </Text>
              </View>

              <Pressable
                onPress={openAddStudent}
                accessibilityRole="button"
                accessibilityLabel={atLimit ? 'Limite de alunos atingido ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ver planos' : 'Convidar aluno'}
                style={({ pressed, hovered }: any) => [
                  ss.inviteButton,
                  atLimit && ss.inviteButtonLocked,
                  (hovered || pressed) && ss.inviteButtonHover,
                ]}
              >
                <Ionicons name={atLimit ? 'lock-closed' : 'add'} size={18} color="#FFFFFF" />
                <Text style={ss.inviteLabel}>{atLimit ? 'Limite atingido' : 'Convidar aluno'}</Text>
              </Pressable>
            </View>

            {atLimit && (
              <Pressable
                onPress={() => openModal({ type: 'studentLimit' })}
                accessibilityRole="button"
                accessibilityLabel="Limite do plano atingido ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ver planos"
                style={({ pressed, hovered }: any) => [ss.limitNotice, (hovered || pressed) && ss.limitNoticeHover]}
              >
                <Ionicons name="alert-circle-outline" size={16} color={WEB.amber} />
                <Text style={ss.limitNoticeText}>
                  Limite do plano atingido ({studentCount}/{studentLimit}). FaÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â§a upgrade para convidar mais alunos.
                </Text>
                <Text style={ss.limitNoticeLink}>Ver planos ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢</Text>
              </Pressable>
            )}

            {/* Metricas */}
            <View style={[ss.metrics, metricsInline ? ss.metricsRow : ss.metricsColumn]}>
              <MetricCard
                label="Ativos"
                value={String(activeCount)}
                hint={planHint}
                tone="green"
                compact={!isDesktop}
                style={metricsInline ? [ss.metricWide, Platform.OS === 'android' && ss.metricAndroid] : undefined}
              />
              <MetricCard
                label="Pendentes"
                value={String(pendingCount)}
                hint="aguardando aceite"
                tone="amber"
                compact={!isDesktop}
                style={metricsInline ? [ss.metricWide, Platform.OS === 'android' && ss.metricAndroid] : undefined}
              />
              <MetricCard
                label="AdesÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£o"
                value={`${averageAdherence}%`}
                hint="consistÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Âªncia da base"
                compact={!isDesktop}
                style={metricsInline ? [ss.metricWide, Platform.OS === 'android' && ss.metricAndroid] : undefined}
              />
            </View>

            {/* Barra de ferramentas */}
            <View style={[ss.toolbar, isWide ? ss.toolbarWide : ss.toolbarStack]}>
              <View style={ss.searchBox}>
                <Ionicons name="search-outline" size={17} color={WEB.dim} />
                <TextInput
                  value={q}
                  onChangeText={setQ}
                  placeholder="Buscar por nome ou e-mail"
                  placeholderTextColor={WEB.dim}
                  accessibilityLabel="Buscar por nome ou e-mail"
                  style={ss.searchInput}
                />
                {!!q && (
                  <Pressable onPress={() => setQ('')} accessibilityLabel="Limpar busca" hitSlop={6}>
                    <Ionicons name="close-circle" size={16} color={WEB.dim} />
                  </Pressable>
                )}
              </View>

              <View style={[ss.toolbarFilters, !isWide && ss.toolbarFiltersWrap]}>
                <GoalSelect
                  value={goal}
                  options={GOALS}
                  onChange={setGoal}
                  style={!isWide ? ss.goalMobile : undefined}
                />

                {!isWide && (
                  <View style={ss.sortMobile}>
                    <Select<Sort>
                      value={sort}
                      onChange={setSort}
                      options={SORTS}
                      placeholder="Ordenar"
                    />
                  </View>
                )}

                <View>
                  <Pressable
                    onPress={() => { void exportStudents(); }}
                    disabled={exporting}
                    accessibilityRole="button"
                    accessibilityLabel={canExport
                      ? 'Exportar lista de alunos em CSV'
                      : 'Exportar lista de alunos em CSV, bloqueado no plano Free. Toque para conhecer os planos'}
                    style={({ pressed, hovered }: any) => [
                      ss.exportButton,
                      !canExport && ss.exportButtonLocked,
                      (hovered || pressed) && !exporting && ss.exportButtonHover,
                      exporting && ss.exportButtonDisabled,
                    ]}
                  >
                    <Ionicons
                      name={exporting ? 'hourglass-outline' : canExport ? 'download-outline' : 'lock-closed'}
                      size={16}
                      color={!canExport ? WEB.redSoft : WEB.muted}
                    />
                    <Text style={[ss.exportLabel, !canExport && ss.exportLabelLocked]}>
                      {exporting ? 'Exportando...' : canExport ? 'Exportar lista' : 'Bloqueado no Free'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>

            {/* Tabs de status */}
            <StatusTabs
              value={filter}
              tabs={tabs}
              compact={!isWide}
              onChange={(key) => { setFilter(key as Filter); haptic.phase(); }}
            />

            <Row style={ss.listSummary}>
              <Text style={ss.listCount}>
                {list.length} {list.length === 1 ? 'aluno' : 'alunos'}
              </Text>
              {!!list.length && (
                <Pressable onPress={toggleAll} hitSlop={8} accessibilityRole="button">
                  <Text style={ss.selectAll}>{allSelected ? 'Desmarcar todos' : 'Selecionar todos'}</Text>
                </Pressable>
              )}
            </Row>

            {!ready ? (
              <View style={ss.loading}><Loader label="Carregando alunos" /></View>
            ) : !list.length ? (
              <Card>
                {students.length === 0 ? (
                  <Empty
                    icon="person-add-outline"
                    title="Sua equipe comeÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â§a com uma conexÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£o."
                    body="Crie um convite e acompanhe cada etapa da evoluÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â§ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£o dos seus alunos."
                    action={
                      <Btn
                        label={atLimit ? 'Limite atingido' : 'Convidar aluno'}
                        icon={atLimit ? 'lock-closed' : undefined}
                        variant={atLimit ? 'secondary' : 'solid'}
                        size="sm"
                        onPress={openAddStudent}
                      />
                    }
                  />
                ) : (
                  <Empty
                    icon="search-outline"
                    title="Nenhum aluno encontrado"
                    body="Ajuste a busca ou os filtros para ver seus alunos."
                    action={(
                      <Btn
                        label="Limpar filtros"
                        size="sm"
                        onPress={() => { setQ(''); setFilter('todos'); setGoal('todos'); }}
                      />
                    )}
                  />
                )}
              </Card>
            ) : (
              <View style={ss.tableCard}>
                <StudentsTable
                  rows={tableRows}
                  selected={sel}
                  selectMode={selectMode}
                  allSelected={allSelected}
                  sort={sort}
                  onToggle={toggle}
                  onToggleAll={toggleAll}
                  onOpen={openDetails}
                  onCreateWorkout={(studentId) => nav.navigate('Builder', { studentId })}
                  onMessage={openMessage}
                  onSort={setSort}
                />
                <StudentsPagination
                  page={safePage}
                  pageSize={PAGE_SIZE}
                  total={list.length}
                  onPage={setPage}
                />
              </View>
            )}

            {sel.size > 0 && (
              <Row gap={10} style={[ss.selection, { borderColor: alpha('#E11D48', 0.35) }]}>
                <Text style={ss.selectionLabel}>{sel.size} selecionado(s)</Text>
                <Spacer />
                <Btn
                  label="Lembrar"
                  icon="notifications-outline"
                  size="sm"
                  onPress={() => {
                    toast(`Lembrete enviado para ${sel.size} aluno(s) ÃƒÆ’Ã‚Â°Ãƒâ€¦Ã‚Â¸ÃƒÂ¢Ã¢â€šÂ¬Ã‚ÂÃƒÂ¢Ã¢â€šÂ¬Ã‚Â`);
                    setSel(new Set());
                    setSelectMode(false);
                  }}
                />
                <Btn label="Excluir" icon="trash-outline" size="sm" variant="danger" onPress={askDelete} />
                <Btn
                  label="Limpar"
                  size="sm"
                  variant="quiet"
                  onPress={() => { setSel(new Set()); setSelectMode(false); }}
                />
              </Row>
            )}

            {!!list.length && (
              <InviteCta atLimit={atLimit} onInvite={openAddStudent} compact={!isWide} />
            )}
          </View>
        </SafeAreaView>
      </Screen>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Card mobile (preservado do layout anterior)                                 */
/* -------------------------------------------------------------------------- */

function StudentCard({
  student, sessions, selected, selectionMode, onToggle, onDetails, onCreateWorkout, onMessage,
}: {
  student: Student;
  sessions: ReturnType<typeof useApp.getState>['sessions'];
  selected: boolean;
  selectionMode: boolean;
  onToggle: () => void;
  onDetails: () => void;
  onCreateWorkout: () => void;
  onMessage: () => void;
}) {
  const mine = sessions.filter((session) => session.studentId === student.id);
  const latest = mine.slice().sort((a, b) => b.ts - a.ts)[0];
  const streak = streakOf(student.id, sessions);
  const pct = adherencePct(student);
  const footer = latest
    ? `${timeAgo(latest.ts)} ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¢ ${streak} dias de sequÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Âªncia`
    : 'Ainda nÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£o treinou';

  return (
    <View style={[cs.card, selected && cs.cardSelected]}>
      {selectionMode && (
        <Pressable
          onPress={onToggle}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: selected }}
          style={cs.checkbox}
          hitSlop={8}
        >
          <Ionicons
            name={selected ? 'checkbox' : 'square-outline'}
            size={18}
            color={selected ? '#E11D48' : WEB.muted}
          />
        </Pressable>
      )}

      <View style={cs.layout}>
        <Pressable
          onPress={onDetails}
          onLongPress={onToggle}
          accessibilityRole="button"
          accessibilityLabel={`Ver visÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£o geral de ${student.name}`}
          style={({ pressed }) => [cs.main, pressed && cs.pressed]}
        >
          <Row gap={12} style={cs.top}>
            <View style={cs.avatar}>
              <Text style={cs.avatarText}>{initials(student.name)}</Text>
            </View>
            <View style={cs.identity}>
              <Text style={cs.name} numberOfLines={1}>{student.name}</Text>
              <Text style={cs.goal} numberOfLines={1}>{student.goal}</Text>
            </View>
          </Row>

          <View style={cs.adherenceBlock}>
            <AdherenceMeter pct={pct} compact />
          </View>

          <Text style={cs.footer} numberOfLines={1}>{footer}</Text>
        </Pressable>

        <View style={cs.right}>
          <StatusBadge status={student.status} />

          <Row gap={8} style={cs.actions}>
            <Pressable
              onPress={onDetails}
              accessibilityRole="button"
              accessibilityLabel="Ver visÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£o geral"
              hitSlop={8}
              style={({ pressed }) => [cs.actionButton, pressed && cs.actionPressed]}
            >
              <Ionicons name="eye-outline" size={20} color={WEB.muted} />
            </Pressable>
            <Pressable
              onPress={onCreateWorkout}
              accessibilityRole="button"
              accessibilityLabel="Criar treino para o aluno"
              hitSlop={8}
              style={({ pressed }) => [cs.actionButton, pressed && cs.actionPressed]}
            >
              <Ionicons name="add" size={20} color={WEB.muted} />
            </Pressable>
            <Pressable
              onPress={onMessage}
              accessibilityRole="button"
              accessibilityLabel="Abrir conversa"
              hitSlop={8}
              style={({ pressed }) => [cs.actionButton, pressed && cs.actionPressed]}
            >
              <Ionicons name="chatbubble-outline" size={20} color={WEB.muted} />
            </Pressable>
          </Row>
        </View>
      </View>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Estilos da tela                                                             */
/* -------------------------------------------------------------------------- */

const ss = StyleSheet.create({
  root: { flex: 1, backgroundColor: WEB.bg },
  safeArea: { flex: 1, backgroundColor: WEB.bg },
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 40 },
  contentDesktop: { paddingHorizontal: 32, paddingTop: 12, paddingBottom: 48 },

  /* Cabecalho --------------------------------------------------------------- */
  pageHead: { marginTop: 24, gap: 18 },
  pageHeadWide: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 24,
    marginTop: 28,
  },
  pageHeadCopy: { flex: 1, minWidth: 0 },
  eyebrow: {
    color: WEB.red,
    fontFamily: F.bodyB,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.4,
  },
  title: {
    color: WEB.text,
    fontFamily: F.disp,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '700',
    letterSpacing: -0.4,
    marginTop: 8,
  },
  titleDesktop: { fontSize: 34, lineHeight: 40, marginTop: 10 },
  subtitle: {
    color: WEB.muted,
    fontFamily: F.body,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  inviteButton: {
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
  inviteButtonHover: { backgroundColor: '#BE123C' },
  inviteButtonLocked: { backgroundColor: '#2A1119', borderWidth: 1, borderColor: 'rgba(245, 158, 11, 0.4)' },
  inviteLabel: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 13.5 },

  limitNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    marginTop: 16,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.32)',
    backgroundColor: 'rgba(245, 158, 11, 0.07)',
  },
  limitNoticeHover: { backgroundColor: 'rgba(245, 158, 11, 0.12)' },
  limitNoticeText: { flexShrink: 1, color: '#FBD38D', fontFamily: F.body, fontSize: 12.5 },
  limitNoticeLink: { color: WEB.amber, fontFamily: F.bodyS, fontSize: 12.5 },

  /* Metricas ---------------------------------------------------------------- */
  metrics: { gap: 16, marginTop: 24 },
  metricsRow: { flexDirection: 'row', alignItems: 'stretch', gap: 12 },
  metricsColumn: { flexDirection: 'column' },
  metricWide: { flex: 1, minWidth: 0 },
  metricAndroid: { padding: 12 },

  /* Toolbar ----------------------------------------------------------------- */
  toolbar: { gap: 12, marginTop: 22, zIndex: 20 },
  toolbarWide: { flexDirection: 'row', alignItems: 'center' },
  toolbarStack: { flexDirection: 'column', alignItems: 'stretch' },
  searchBox: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    height: 42,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.card,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    color: WEB.text,
    fontFamily: F.body,
    fontSize: Platform.select({ web: 16, default: 14 }),
    paddingVertical: 0,
    ...Platform.select({ web: { outlineStyle: 'none' } as any, default: {} }),
  },
  toolbarFilters: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  toolbarFiltersWrap: { flexWrap: 'wrap' },
  goalMobile: { flexGrow: 1, flexShrink: 0, width: 160, minWidth: 140 },
  sortMobile: { width: 140 },
  exportButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 42,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: 'transparent',
  },
  exportButtonLocked: { backgroundColor: 'rgba(225,29,72,0.08)', borderColor: 'rgba(225,29,72,0.35)' },
  exportButtonHover: { backgroundColor: WEB.hover, borderColor: '#333741' },
  exportButtonDisabled: { opacity: 0.6 },
  exportLabel: { color: WEB.muted, fontFamily: F.bodyM, fontSize: 13 },
  exportLabelLocked: { color: WEB.redSoft },

  /* Lista ------------------------------------------------------------------- */
  listSummary: { justifyContent: 'space-between', alignItems: 'center', marginTop: 14, marginBottom: 10 },
  listCount: { color: WEB.dim, fontFamily: F.body, fontSize: 12 },
  selectAll: { color: WEB.redSoft, fontFamily: F.bodyS, fontSize: 11.5 },
  tableCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.card,
    overflow: 'hidden',
  },
  cards: { gap: 10 },
  loading: { paddingVertical: 56, alignItems: 'center', justifyContent: 'center' },

  selection: {
    marginTop: 14,
    backgroundColor: WEB.card,
    borderWidth: 1,
    borderColor: WEB.border,
    borderRadius: 12,
    padding: 12,
    flexWrap: 'wrap',
    gap: 10,
  },
  selectionLabel: { color: WEB.redSoft, fontFamily: F.monoB, fontSize: 12 },
});

/* -------------------------------------------------------------------------- */
/* Estilos do card mobile                                                      */
/* -------------------------------------------------------------------------- */

const cs = StyleSheet.create({
  card: {
    backgroundColor: WEB.card,
    borderWidth: 1,
    borderColor: WEB.border,
    borderRadius: 16,
    padding: S.md,
  },
  cardSelected: { borderColor: 'rgba(225, 29, 72, 0.45)' },
  checkbox: {
    position: 'absolute',
    top: 8,
    left: 8,
    zIndex: 2,
    backgroundColor: WEB.card,
    borderRadius: 10,
    padding: 2,
  },
  layout: { flexDirection: 'row', alignItems: 'stretch', gap: 12 },
  main: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.82 },
  top: { alignItems: 'center' },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: WEB.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: WEB.text, fontFamily: F.disp, fontSize: 18, fontWeight: '700' },
  identity: { flex: 1, minWidth: 0 },
  name: { color: WEB.text, fontFamily: F.bodyB, fontSize: 18, fontWeight: '700' },
  goal: { color: WEB.muted, fontFamily: F.body, fontSize: 14, marginTop: 4 },
  adherenceBlock: { marginTop: 14 },
  footer: { color: WEB.dim, fontFamily: F.body, fontSize: 12, marginTop: 12 },
  right: { minWidth: 86, alignItems: 'flex-end', justifyContent: 'center', gap: 12 },
  actions: { alignItems: 'center', justifyContent: 'center' },
  actionButton: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  actionPressed: { opacity: 0.5 },
});
