import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Btn, Card, Empty, Input, Loader, Row, Screen, Select, Spacer } from '../../components/ui';
import { useApp, streakOf } from '../../state/appStore';
import { Student } from '../../domain/types';
import { timeAgo } from '../../domain/library';
import { SUBSCRIPTION_LIMITS, studentLimitLabel } from '../../domain/subscriptions';
import { C, F, S, T, alpha, initials } from '../../theme';
import { openModal, toast } from '../../state/uiStore';
import { haptic } from '../../services/native';
import { useIsDesktop } from '../../hooks/useIsDesktop';

type Filter = 'todos' | 'ativo' | 'pendente' | 'pausado';
type Sort = 'nome' | 'adesao' | 'recente';

const FILTERS: { key: Filter; label: string; color?: string }[] = [
  { key: 'todos', label: 'Todos' },
  { key: 'ativo', label: 'Ativos', color: C.green },
  { key: 'pendente', label: 'Pendentes', color: C.amber },
  { key: 'pausado', label: 'Pausados', color: C.dim },
];

const STATUS_LABEL: Record<string, string> = {
  ativo: 'Ativo', pendente: 'Pendente', pausado: 'Pausado',
};

export default function Students() {
  const nav = useNavigation<any>();
  const ready = useApp((s) => s.ready);
  const students = useApp((s) => s.students);
  const sessions = useApp((s) => s.sessions);
  const subscriptionTier = useApp((s) => s.coach.subscriptionTier);
  const deleteStudents = useApp((s) => s.deleteStudents);
  const [q, setQ] = React.useState('');
  const [filter, setFilter] = React.useState<Filter>('todos');
  const [sort, setSort] = React.useState<Sort>('nome');
  const [sel, setSel] = React.useState<Set<string>>(new Set());
  const [selectMode, setSelectMode] = React.useState(false);
  const insets = useSafeAreaInsets();
  const isDesktop = useIsDesktop();

  const list = React.useMemo(() => {
    let arr = [...students];
    const term = q.trim().toLocaleLowerCase('pt-BR');
    if (term) {
      arr = arr.filter((s) =>
        s.name.toLocaleLowerCase('pt-BR').includes(term)
        || s.goal.toLocaleLowerCase('pt-BR').includes(term)
        || s.email.toLocaleLowerCase('pt-BR').includes(term),
      );
    }
    if (filter !== 'todos') arr = arr.filter((s) => s.status === filter);
    arr.sort((a, b) =>
      sort === 'adesao' ? (b.adherence ?? -1) - (a.adherence ?? -1)
        : sort === 'recente' ? b.since.localeCompare(a.since)
          : a.name.localeCompare(b.name, 'pt-BR'));
    return arr;
  }, [students, q, filter, sort]);

  const count = (f: Filter) => f === 'todos'
    ? students.length
    : students.filter((s) => s.status === f).length;

  const tier = subscriptionTier ?? 'free';
  const studentLimit = SUBSCRIPTION_LIMITS[tier];
  const activeCount = count('ativo');
  const atLimit = activeCount >= studentLimit;
  const limitLabel = studentLimitLabel(studentLimit);
  const openAddStudent = () => {
    if (atLimit) { openModal({ type: 'studentLimit' }); return; }
    openModal({ type: 'studentForm' });
  };

  const toggle = (id: string) => {
    const next = new Set(sel);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSel(next);
    setSelectMode(next.size > 0);
    haptic.tap();
  };
  const allSelected = list.length > 0 && list.every((s) => sel.has(s.id));

  const askDelete = () => {
    const ids = [...sel];
    openModal({
      type: 'confirm',
      title: 'Excluir alunos selecionados?',
      body: `${ids.length} aluno(s) serão removidos. Os treinos vinculados ficarão como modelos.`,
      confirmLabel: 'Excluir',
      danger: true,
      onConfirm: async () => {
        await deleteStudents(ids);
        setSel(new Set());
        setSelectMode(false);
      },
    });
  };

  return (
    <Screen padTop={insets.top + S.sm} floatingTabs>
      <Row gap={12} style={{ alignItems: 'flex-start' }}>
        <View style={ss.headerText}>
          <Text style={ss.title}>Alunos</Text>
          <Text style={ss.subtitle}>
            {activeCount} ativos • {count('pendente')} aguardando convite
          </Text>
        </View>
        {atLimit ? (
          <Pressable
            onPress={openAddStudent}
            accessibilityRole="button"
            accessibilityLabel="Limite de alunos atingido — fazer upgrade"
            accessibilityState={{ disabled: true }}
            hitSlop={8}
            style={ss.limitButton}
          >
            <Ionicons name="lock-closed" size={14} color="#8E8E93" />
            <Text style={ss.limitButtonLabel}>Limite Atingido</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={openAddStudent}
            accessibilityRole="button"
            accessibilityLabel="Convidar aluno"
            hitSlop={8}
            style={ss.addButton}
          >
            <Ionicons name="add" size={22} color="#FFFFFF" />
          </Pressable>
        )}
      </Row>

      <Row gap={8} style={ss.planSortRow}>
        <Text
          style={[ss.planLabel, atLimit ? ss.subtitleLimit : ss.subtitlePlan]}
          numberOfLines={1}
        >
          {atLimit ? 'Limite do plano atingido' : limitLabel}
        </Text>
        <View style={ss.sortSelect}>
          <Select<Sort>
            value={sort}
            onChange={setSort}
            options={[
              { value: 'nome', label: 'Nome A–Z' },
              { value: 'adesao', label: 'Maior adesão' },
              { value: 'recente', label: 'Mais recentes' },
            ]}
            placeholder="Ordenar"
          />
        </View>
      </Row>

      <View style={ss.searchRow}>
        <Ionicons name="search" size={17} color="#8E8E93" style={ss.searchIcon} />
        <Input value={q} onChangeText={setQ} placeholder="Buscar por nome" style={ss.searchInput} />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={ss.filterScroll}
        style={ss.filterScrollerRow}
      >
        {FILTERS.map((item) => {
          const active = filter === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => { setFilter(item.key); haptic.phase(); }}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[ss.filter, active ? ss.filterActive : ss.filterInactive]}
            >
              <Text style={[ss.filterLabel, active ? ss.filterLabelActive : ss.filterLabelInactive]} numberOfLines={1}>
                {item.label} ({count(item.key)})
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <Row style={{ justifyContent: 'space-between', marginTop: 14, marginBottom: 8 }}>
        <Text style={[T.label, { color: C.dim }]}>{list.length} aluno(s)</Text>
        {!!list.length && (
          <Pressable
            onPress={() => {
              const next = allSelected ? new Set<string>() : new Set(list.map((s) => s.id));
              setSel(next);
              setSelectMode(next.size > 0);
            }}
            hitSlop={8}
          >
            <Text style={{ fontFamily: F.bodyS, color: C.brand, fontSize: 11.5 }}>
              {allSelected ? 'Desmarcar todos' : 'Selecionar todos'}
            </Text>
          </Pressable>
        )}
      </Row>

      {!ready ? (
        <View style={ss.loading}><Loader label="Carregando alunos" /></View>
      ) : (
        <View style={[ss.listWrap, isDesktop && ss.listWrapDesktop]}>
          {list.length ? list.map((student) => (
            <StudentCard
              key={student.id}
              student={student}
              sessions={sessions}
              selected={sel.has(student.id)}
              selectionMode={selectMode}
              grid={isDesktop}
              onToggle={() => toggle(student.id)}
              onDetails={() => nav.navigate('StudentDetail', { studentId: student.id, tab: 'overview' })}
              onCreateWorkout={() => nav.navigate('Builder', { studentId: student.id })}
            />
          )) : (
            <Card>
              {students.length === 0 ? (
                <Empty
                  icon="person-add-outline"
                  title="Sua equipe começa com uma conexão."
                  body="Crie um convite e acompanhe cada etapa da evolução dos seus alunos."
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
                  action={<Btn label="Limpar filtros" size="sm" onPress={() => { setQ(''); setFilter('todos'); }} />}
                />
              )}
            </Card>
          )}
        </View>
      )}

      {sel.size > 0 && (
        <Row gap={10} style={[ss.selection, { borderColor: alpha(C.brand, 0.35) }]}>
          <Text style={[T.monoB, { color: C.brand }]}>{sel.size} selecionado(s)</Text>
          <Spacer />
          <Btn
            label="Lembrar"
            icon="notifications-outline"
            size="sm"
            onPress={() => { toast(`Lembrete enviado para ${sel.size} aluno(s) 🔔`); setSel(new Set()); setSelectMode(false); }}
          />
          <Btn label="Excluir" icon="trash-outline" size="sm" variant="danger" onPress={askDelete} />
          <Btn label="Limpar" size="sm" variant="quiet" onPress={() => { setSel(new Set()); setSelectMode(false); }} />
        </Row>
      )}
    </Screen>
  );
}

function StudentCard({
  student, sessions, selected, selectionMode, grid, onToggle, onDetails, onCreateWorkout,
}: {
  student: Student;
  sessions: ReturnType<typeof useApp.getState>['sessions'];
  selected: boolean;
  selectionMode: boolean;
  grid?: boolean;
  onToggle: () => void;
  onDetails: () => void;
  onCreateWorkout: () => void;
}) {
  const mine = sessions.filter((s) => s.studentId === student.id);
  const latest = mine.slice().sort((a, b) => b.ts - a.ts)[0];
  const streak = streakOf(student.id, sessions);

  // Aceita tanto 92 quanto 0.92. Nulo/zero resulta em largura 0%.
  const adherence = React.useMemo(() => {
    const raw = student.adherence;
    if (raw == null || raw <= 0) return 0;
    const value = raw <= 1 ? raw * 100 : raw;
    return Math.max(0, Math.min(100, value));
  }, [student.adherence]);

  const fill = React.useMemo(
    () => StyleSheet.create({ fill: { width: `${adherence}%` } }).fill,
    [adherence],
  );

  const status = student.status === 'ativo'
    ? { badge: ss.statusBadgeActive, text: ss.statusTextActive }
    : student.status === 'pendente'
      ? { badge: ss.statusBadgePending, text: ss.statusTextPending }
      : { badge: ss.statusBadgePaused, text: ss.statusTextPaused };

  const footerText = latest
    ? `${timeAgo(latest.ts)} • ${streak} dias de sequência`
    : 'Ainda não treinou';

  return (
    <View style={[ss.card, grid && ss.cardGrid]}>
      {selectionMode && (
        <Pressable
          onPress={onToggle}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: selected }}
          style={ss.cardCheckbox}
          hitSlop={8}
        >
          <Ionicons name={selected ? 'checkbox' : 'square-outline'} size={18} color={selected ? '#E8112D' : '#8E8E93'} />
        </Pressable>
      )}

      <View style={ss.cardLayout}>
        <Pressable
          onPress={onDetails}
          onLongPress={onToggle}
          accessibilityRole="button"
          accessibilityLabel={`Ver visão geral de ${student.name}`}
          style={({ pressed }) => [ss.cardMain, pressed && ss.cardPressed]}
        >
          <Row gap={12} style={ss.cardTop}>
            <View style={ss.avatar}>
              <Text style={ss.avatarText}>{initials(student.name)}</Text>
            </View>
            <View style={ss.cardIdentity}>
              <Text style={ss.cardName} numberOfLines={1}>{student.name}</Text>
              <Text style={ss.cardGoal} numberOfLines={1}>{student.goal}</Text>
            </View>
          </Row>

          <View style={ss.adherenceBlock}>
            <Text style={ss.adherenceLabel}>Adesão {Math.round(adherence)}%</Text>
            <View style={ss.adherenceTrack}>
              <View style={[ss.adherenceFill, fill]} />
            </View>
          </View>

          <Text style={ss.cardFooterText} numberOfLines={1}>{footerText}</Text>
        </Pressable>

        <View style={ss.cardRight}>
          <View style={[ss.statusBadge, status.badge]}>
            <Text style={[ss.statusText, status.text]} numberOfLines={1}>
              {STATUS_LABEL[student.status] ?? student.status}
            </Text>
          </View>

          <Row gap={8} style={ss.cardActions}>
            <Pressable
              onPress={onDetails}
              accessibilityRole="button"
              accessibilityLabel="Ver visão geral"
              hitSlop={8}
              style={({ pressed }) => [ss.actionButton, pressed && ss.actionPressed]}
            >
              <Ionicons name="eye-outline" size={20} color="#8E8E93" />
            </Pressable>
            <Pressable
              onPress={onCreateWorkout}
              accessibilityRole="button"
              accessibilityLabel="Criar treino para o aluno"
              hitSlop={8}
              style={({ pressed }) => [ss.actionButton, pressed && ss.actionPressed]}
            >
              <Ionicons name="add" size={20} color="#8E8E93" />
            </Pressable>
            <Pressable
              onPress={() => {
                useApp.getState().setActiveStudent(student.id);
                openModal({ type: 'message' });
              }}
              accessibilityRole="button"
              accessibilityLabel="Abrir conversa"
              hitSlop={8}
              style={({ pressed }) => [ss.actionButton, pressed && ss.actionPressed]}
            >
              <Ionicons name="chatbubble-outline" size={20} color="#8E8E93" />
            </Pressable>
          </Row>
        </View>
      </View>
    </View>
  );
}

const ss = StyleSheet.create({
  headerText: { flex: 1, minWidth: 190 },
  title: {
    color: '#FFFFFF',
    fontFamily: F.disp,
    fontSize: 24,
    fontWeight: '700',
  },
  subtitle: {
    color: '#8E8E93',
    fontFamily: F.body,
    fontSize: 14,
    marginTop: 4,
    lineHeight: 19,
  },
  subtitlePlan: { color: '#22C55E', fontFamily: F.bodyB, fontSize: 12 },
  subtitleLimit: { color: '#E8112D', fontFamily: F.bodyB, fontSize: 12 },
  addButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E8112D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  limitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 12,
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#8E8E93',
    opacity: 0.75,
  },
  limitButtonLabel: { color: '#8E8E93', fontFamily: F.bodyB, fontSize: 12 },
  planSortRow: { marginTop: 2, alignItems: 'center', justifyContent: 'space-between' },
  planLabel: { flexShrink: 1, flex: 1 },
  sortSelect: { width: 132 },
  searchRow: { marginTop: S.sm, position: 'relative' },
  searchIcon: { position: 'absolute', left: 13, top: 13, zIndex: 1 },
  searchInput: {
    backgroundColor: '#141519',
    borderColor: '#2A2B30',
    borderRadius: 12,
    paddingLeft: 39,
    paddingVertical: 12,
  },
  filterScrollerRow: { marginTop: 10, minWidth: 0 },
  filterScroll: { gap: 6, paddingRight: 8 },
  filter: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
  },
  filterActive: { backgroundColor: '#E8112D', borderColor: '#E8112D' },
  filterInactive: { backgroundColor: 'transparent', borderColor: '#2A2B30' },
  filterLabel: { fontFamily: F.bodyS, fontSize: 12 },
  filterLabelActive: { color: '#FFFFFF' },
  filterLabelInactive: { color: '#C7C7CC' },
  card: {
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
  cardGrid: {
    flexBasis: 320,
    flexGrow: 1,
    maxWidth: 460,
    marginBottom: 0,
  },
  listWrap: { gap: 10 },
  listWrapDesktop: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, alignItems: 'stretch' },
  cardLayout: { flexDirection: 'row', alignItems: 'stretch', gap: 12 },
  cardMain: { flex: 1, minWidth: 0 },
  cardRight: {
    minWidth: 100,
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 12,
  },
  cardPressed: { opacity: 0.82 },
  cardCheckbox: {
    position: 'absolute',
    top: 8,
    left: 8,
    zIndex: 2,
    backgroundColor: '#141519',
    borderRadius: 10,
    padding: 2,
  },
  cardTop: { alignItems: 'center' },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#2A2B30',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontFamily: F.disp,
    fontSize: 18,
    fontWeight: '700',
  },
  cardIdentity: { flex: 1, minWidth: 0 },
  cardName: {
    color: '#FFFFFF',
    fontFamily: F.bodyB,
    fontSize: 18,
    fontWeight: '700',
  },
  cardGoal: {
    color: '#8E8E93',
    fontFamily: F.body,
    fontSize: 14,
    marginTop: 4,
  },
  statusBadge: {
    alignSelf: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    maxWidth: 100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusText: {
    fontFamily: F.bodyB,
    fontSize: 12,
    fontWeight: '700',
  },
  statusBadgeActive: {
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    borderColor: 'rgba(34, 197, 94, 0.3)',
  },
  statusTextActive: { color: '#22C55E' },
  statusBadgePending: {
    backgroundColor: 'rgba(234, 179, 8, 0.15)',
    borderColor: 'rgba(234, 179, 8, 0.3)',
  },
  statusTextPending: { color: '#EAB308' },
  statusBadgePaused: {
    backgroundColor: 'rgba(107, 114, 128, 0.15)',
    borderColor: 'rgba(107, 114, 128, 0.3)',
  },
  statusTextPaused: { color: '#6B7280' },
  adherenceBlock: { marginTop: 14 },
  adherenceLabel: {
    color: '#D1D5DB',
    fontFamily: F.body,
    fontSize: 12,
    textAlign: 'left',
  },
  adherenceTrack: {
    alignSelf: 'stretch',
    height: 6,
    borderRadius: 3,
    backgroundColor: '#2A2B30',
    marginTop: 8,
    marginRight: 8,
    overflow: 'hidden',
  },
  adherenceFill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E8112D',
  },
  cardFooterText: {
    color: '#6B7280',
    fontFamily: F.body,
    fontSize: 12,
    flexShrink: 1,
    marginTop: 12,
  },
  cardActions: { alignItems: 'center', justifyContent: 'center' },
  actionButton: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  actionPressed: { opacity: 0.5 },
  loading: { paddingVertical: 56, alignItems: 'center', justifyContent: 'center' },
  selection: {
    marginTop: 12,
    backgroundColor: '#1C1D22',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 12,
    padding: 12,
    flexWrap: 'wrap',
    gap: 10,
  },
});
