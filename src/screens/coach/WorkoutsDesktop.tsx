import React from 'react';
import {
  Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { F } from '../../theme';
import { useApp } from '../../state/appStore';
import { getVideoUrl } from '../../data/videoMap';
import { estMinutes } from '../../domain/library';
import { openModal } from '../../state/uiStore';
import { Student, Workout } from '../../domain/types';
import { haptic } from '../../services/native';
import { Loader, Screen } from '../../components/ui';
import { Topbar } from '../../components/Topbar';
import { MetricCard, WEB } from '../../components/dashboard';
import { useIsDesktop } from '../../hooks/useIsDesktop';

/* -------------------------------------------------------------------------- */
/* Tipos e constantes                                                          */
/* -------------------------------------------------------------------------- */

type Filter = 'todos' | 'modelos' | 'atribuidos' | 'recentes';
type Sort = 'recentes' | 'antigos' | 'usados';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'todos', label: 'Todos' },
  { key: 'modelos', label: 'Modelos' },
  { key: 'atribuidos', label: 'Atribuídos' },
  { key: 'recentes', label: 'Recentes' },
];

const FOCUS_OPTIONS = [
  { value: 'todos', label: 'todos' },
  { value: 'hipertrofia', label: 'hipertrofia' },
  { value: 'forca', label: 'força' },
  { value: 'emagrecimento', label: 'emagrecimento' },
  { value: 'condicionamento', label: 'condicionamento' },
];

const SORT_OPTIONS: { value: Sort; label: string }[] = [
  { value: 'recentes', label: 'Mais recentes' },
  { value: 'antigos', label: 'Mais antigos' },
  { value: 'usados', label: 'Mais usados' },
];

const REVIEW_MS = 5 * 864e5;
const RECENT_MS = 7 * 864e5;

/** Remove acentos para comparar foco ("Força" -> "forca"). */
const normalize = (value: string) =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');

function editedLabel(updatedAt: number) {
  const diff = Date.now() - updatedAt;
  if (diff < 60 * 60e3) return 'Editado agora';
  const hours = Math.floor(diff / (60 * 60e3));
  if (diff < 864e5) return `Editado há ${hours} ${hours === 1 ? 'hora' : 'horas'}`;
  const days = Math.floor(diff / 864e5);
  if (days === 1) return 'Editado ontem';
  if (days < 30) return `Editado há ${days} dias`;
  const months = Math.floor(days / 30);
  return `Editado há ${months} ${months === 1 ? 'mês' : 'meses'}`;
}

function firstName(name: string, parts = 1) {
  return name.trim().split(/\s+/).slice(0, parts).join(' ');
}

/* -------------------------------------------------------------------------- */
/* Dropdown local                                                              */
/* -------------------------------------------------------------------------- */

function Dropdown<T extends string>({ label, value, options, onChange, style }: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  style?: any;
}) {
  const [open, setOpen] = React.useState(false);
  const current = options.find((option) => option.value === value);

  return (
    <View style={[s.dropWrap, open && s.dropWrapOpen, style]}>
      <Pressable
        onPress={() => setOpen((value) => !value)}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ expanded: open }}
        style={({ pressed, hovered }: any) => [s.dropButton, (hovered || pressed) && s.dropHover, open && s.dropOpen]}
      >
        <Text style={s.dropLabel} numberOfLines={1}>{label}: {current?.label ?? 'todos'}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={15} color={WEB.muted} />
      </Pressable>

      {open && (
        <View style={s.dropMenu}>
          {options.map((option) => {
            const selected = option.value === value;
            return (
              <Pressable
                key={option.value}
                onPress={() => { onChange(option.value); setOpen(false); haptic.phase(); }}
                accessibilityRole="button"
                style={({ pressed, hovered }: any) => [
                  s.dropOption,
                  (hovered || pressed) && s.dropOptionHover,
                  selected && s.dropOptionActive,
                ]}
              >
                <Text style={[s.dropOptionLabel, selected && s.dropOptionLabelActive]}>{option.label}</Text>
                {selected && <Ionicons name="checkmark" size={15} color={WEB.red} />}
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Card de treino                                                              */
/* -------------------------------------------------------------------------- */

function WorkoutCard({ workout, student, columns, onEdit, onStudent, onPreview, onDuplicate, onDelete }: {
  workout: Workout;
  student?: Student;
  columns: number;
  onEdit: () => void;
  onStudent: () => void;
  onPreview: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const withVideo = workout.items.filter((item) => !!getVideoUrl(item.exId, item.video)).length;
  const allVideo = workout.items.length > 0 && withVideo === workout.items.length;
  const category = (workout.focus || 'Treino').toLocaleUpperCase('pt-BR');
  // No desktop/tablet o gap de 16px é descontado da largura de cada card.
  const width = (columns === 1
    ? '100%'
    : `calc(${100 / columns}% - ${(16 * (columns - 1)) / columns}px)`) as any;

  return (
    <Pressable
      onPress={onEdit}
      accessibilityRole="button"
      accessibilityLabel={`Editar treino ${workout.title}`}
      style={({ pressed, hovered }: any) => [
        s.card,
        { width, maxWidth: width },
        (hovered || pressed) && s.cardHover,
        pressed && s.cardPressed,
      ]}
    >
      <View style={s.cardTop}>
        <View style={s.cardCopy}>
          <Text style={[s.cardTitle, s.cardTitleLead]} numberOfLines={2}>
            {workout.title || 'Treino sem título'}
          </Text>
          <Text style={[s.cardCategory, s.cardCategoryBelow]} numberOfLines={1}>{category}</Text>
        </View>
        <Pressable
          onPress={(event: any) => { event?.stopPropagation?.(); onPreview(); }}
          accessibilityRole="button"
          accessibilityLabel={`Visualizar treino ${workout.title}`}
          style={({ pressed, hovered }: any) => [s.cardIcon, (hovered || pressed) && s.cardIconHover]}
        >
          <Ionicons name="eye-outline" size={17} color={WEB.muted} />
        </Pressable>
      </View>

      <View style={s.metaRow}>
        <Text style={s.metaText}>{workout.items.length} exercícios</Text>
        <Text style={s.metaDot}>·</Text>
        <Text style={s.metaText}>~{estMinutes(workout.items)} min</Text>
      </View>

      <View style={s.badgeRow}>
        {allVideo ? (
          <View style={s.videoBadge}>
            <Ionicons name="checkmark" size={11} color={WEB.green} />
            <Text style={s.videoBadgeLabel}>Vídeos ok</Text>
          </View>
        ) : (
          <View style={s.videoBadgeMuted}>
            <Text style={s.videoBadgeMutedLabel}>
              {workout.items.length ? `${withVideo}/${workout.items.length} vídeos` : 'Sem exercícios'}
            </Text>
          </View>
        )}
      </View>

      <View style={s.cardDivider} />

      <View style={s.cardFooter}>
        <View style={s.cardOwner}>
          {student ? (
            <Pressable
              onPress={(event: any) => { event?.stopPropagation?.(); onStudent(); }}
              accessibilityRole="button"
              accessibilityLabel={`Abrir aluno ${student.name}`}
              style={({ hovered }: any) => [s.ownerPress, hovered && s.ownerPressHover]}
            >
              <Text style={s.ownerName} numberOfLines={1}>{firstName(student.name, 2)}</Text>
            </Pressable>
          ) : (
            <Text style={s.ownerModel}>Modelo reutilizável</Text>
          )}
          <Text style={s.ownerTime} numberOfLines={1}>{editedLabel(workout.updatedAt)}</Text>
        </View>

        <View style={s.actions}>
          <Pressable
            onPress={(event: any) => { event?.stopPropagation?.(); onDuplicate(); }}
            accessibilityRole="button"
            accessibilityLabel={`Duplicar treino ${workout.title}`}
            hitSlop={6}
            style={({ pressed, hovered }: any) => [s.actionIcon, (hovered || pressed) && s.actionIconHover]}
          >
            <Ionicons name="copy-outline" size={16} color={WEB.muted} />
          </Pressable>
          <Pressable
            onPress={(event: any) => { event?.stopPropagation?.(); onDelete(); }}
            accessibilityRole="button"
            accessibilityLabel={`Excluir treino ${workout.title}`}
            hitSlop={6}
            style={({ pressed, hovered }: any) => [s.actionIcon, (hovered || pressed) && s.actionIconDanger]}
          >
            <Ionicons name="trash-outline" size={16} color={WEB.redSoft} />
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

/* -------------------------------------------------------------------------- */
/* Tela                                                                        */
/* -------------------------------------------------------------------------- */

export default function WorkoutsWeb() {
  const nav = useNavigation<any>();
  const { width } = useWindowDimensions();
  const isDesktop = useIsDesktop();
  const isWide = width >= 768;
  const columns = isDesktop ? 3 : isWide ? 2 : 1;

  const ready = useApp((state) => state.ready);
  const workouts = useApp((state) => state.workouts);
  const students = useApp((state) => state.students);
  const sessions = useApp((state) => state.sessions);
  const deleteWorkout = useApp((state) => state.deleteWorkout);
  const duplicateWorkout = useApp((state) => state.duplicateWorkout);

  const [filter, setFilter] = React.useState<Filter>('todos');
  const [query, setQuery] = React.useState('');
  const [focus, setFocus] = React.useState('todos');
  const [sort, setSort] = React.useState<Sort>('recentes');

  /* Deduplica por id (o store pode conter duplicatas em alguns fluxos). */
  const uniqueWorkouts = React.useMemo(() => {
    const seen = new Set<string>();
    return workouts.filter((workout) => {
      if (seen.has(workout.id)) return false;
      seen.add(workout.id);
      return true;
    });
  }, [workouts]);

  const reviewList = React.useMemo(
    () => uniqueWorkouts
      .filter((workout) => Date.now() - workout.updatedAt >= REVIEW_MS)
      .sort((a, b) => a.updatedAt - b.updatedAt),
    [uniqueWorkouts],
  );

  const usage = React.useMemo(() => {
    const map = new Map<string, number>();
    // "Mais usados" usa a contagem real de sessões concluídas com o mesmo título.
    sessions.forEach((session) => {
      uniqueWorkouts
        .filter((workout) => workout.title === session.title)
        .forEach((workout) => map.set(workout.id, (map.get(workout.id) ?? 0) + 1));
    });
    return map;
  }, [uniqueWorkouts, sessions]);

  const counts = React.useMemo(() => ({
    todos: uniqueWorkouts.length,
    modelos: uniqueWorkouts.filter((workout) => !workout.studentId).length,
    atribuidos: uniqueWorkouts.filter((workout) => !!workout.studentId).length,
    recentes: uniqueWorkouts.filter((workout) => Date.now() - workout.updatedAt < RECENT_MS).length,
  }), [uniqueWorkouts]);

  const list = React.useMemo(() => {
    const term = normalize(query.trim());
    const arr = uniqueWorkouts.filter((workout) => {
      if (filter === 'modelos' && workout.studentId) return false;
      if (filter === 'atribuidos' && !workout.studentId) return false;
      if (filter === 'recentes' && Date.now() - workout.updatedAt >= RECENT_MS) return false;

      if (focus !== 'todos' && !normalize(workout.focus).includes(focus)) return false;

      if (!term) return true;
      const studentName = students.find((student) => student.id === workout.studentId)?.name ?? '';
      return normalize(`${workout.title} ${workout.focus} ${workout.desc} ${studentName}`).includes(term);
    });

    return arr.sort((a, b) => {
      if (sort === 'antigos') return a.updatedAt - b.updatedAt;
      if (sort === 'usados') return (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0) || b.updatedAt - a.updatedAt;
      return b.updatedAt - a.updatedAt;
    });
  }, [uniqueWorkouts, students, filter, focus, query, sort, usage]);

  const askDelete = (workout: Workout) => openModal({
    type: 'confirm',
    title: 'Excluir treino?',
    body: `“${workout.title}” será removido. Você pode desfazer pelo aviso que aparece em seguida.`,
    confirmLabel: 'Excluir',
    danger: true,
    onConfirm: () => deleteWorkout(workout.id),
  });

  const openWorkout = (workout: Workout) => nav.navigate('Builder', { id: workout.id });
  const newWorkout = () => nav.navigate('Builder', {});
  const openStudent = (studentId: string) => nav.navigate('StudentDetail', { studentId });

  const clearFilters = () => { setQuery(''); setFocus('todos'); setFilter('todos'); };

  return (
    <View style={s.root}>
      <Screen pad={false}>
        <SafeAreaView style={s.safeArea} edges={['top']}>
          <View style={[s.content, isDesktop && s.contentDesktop]}>
            <Topbar current="Treinos" />

            {/* Cabeçalho ------------------------------------------------- */}
            <View style={[s.pageHead, isWide && s.pageHeadWide]}>
              <View style={s.pageHeadCopy}>
                <Text style={s.eyebrow}>PRESCRIÇÃO DE TREINOS</Text>
                <Text style={[s.title, isDesktop && s.titleDesktop]}>Feitos para evoluir.</Text>
                <Text style={s.subtitle}>Crie, organize e atribua treinos com a sua metodologia.</Text>
              </View>

              <Pressable
                onPress={newWorkout}
                accessibilityRole="button"
                accessibilityLabel="Novo treino"
                style={({ pressed, hovered }: any) => [s.primaryButton, (hovered || pressed) && s.primaryButtonHover]}
              >
                <Ionicons name="add" size={18} color={WEB.text} />
                <Text style={s.primaryButtonLabel}>Novo treino</Text>
              </Pressable>
            </View>

            {/* Métricas -------------------------------------------------- */}
            <View style={[s.metrics, isWide ? s.metricsRow : s.metricsColumn]}>
              <MetricCard
                label="Treinos criados"
                value={String(uniqueWorkouts.length)}
                hint="no seu workspace"
                compact={!isDesktop}
                style={isWide ? s.metricWide : undefined}
              />
              <MetricCard
                label="Modelos reutilizáveis"
                value={String(counts.modelos)}
                hint="sem aluno vinculado"
                compact={!isDesktop}
                style={isWide ? s.metricWide : undefined}
              />
              <MetricCard
                label="Aguardando revisão"
                value={String(reviewList.length)}
                hint="5+ dias sem edição"
                tone="red"
                compact={!isDesktop}
                style={isWide ? s.metricWide : undefined}
              />
            </View>

            {/* Toolbar --------------------------------------------------- */}
            <View style={[s.toolbar, !isWide && s.toolbarStack]}>
              <View style={s.search}>
                <Ionicons name="search-outline" size={16} color={WEB.dim} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Buscar treino por nome"
                  placeholderTextColor={WEB.dim}
                  accessibilityLabel="Buscar treino por nome"
                  style={s.searchInput}
                />
                {!!query && (
                  <Pressable
                    onPress={() => setQuery('')}
                    accessibilityRole="button"
                    accessibilityLabel="Limpar busca"
                    style={s.clearButton}
                  >
                    <Ionicons name="close-circle" size={16} color={WEB.dim} />
                  </Pressable>
                )}
              </View>

              <View style={[s.toolbarFilters, !isWide && s.toolbarFiltersStack]}>
                <Dropdown
                  label="Foco"
                  value={focus}
                  options={FOCUS_OPTIONS}
                  onChange={setFocus}
                />
                <Dropdown
                  label="Ordenar"
                  value={sort}
                  options={SORT_OPTIONS}
                  onChange={setSort}
                  style={s.sortDrop}
                />
              </View>
            </View>

            {/* Tabs ------------------------------------------------------ */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={s.tabsScroller}
              contentContainerStyle={s.tabs}
            >
              {FILTERS.map((item) => {
                const active = filter === item.key;
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => { setFilter(item.key); haptic.phase(); }}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`${item.label}, ${counts[item.key]} treinos`}
                    style={({ pressed, hovered }: any) => [
                      s.tab,
                      (hovered || pressed) && !active && s.tabHover,
                      active && s.tabActive,
                    ]}
                  >
                    <Text style={[s.tabLabel, active && s.tabLabelActive]}>
                      {item.label} ({counts[item.key]})
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Lista ----------------------------------------------------- */}
            {!ready ? (
              <View style={s.loading}><Loader label="Carregando treinos" /></View>
            ) : list.length ? (
              <View style={[s.grid, !isWide && s.gridStack]}>
                {list.map((workout) => (
                  <WorkoutCard
                    key={workout.id}
                    workout={workout}
                    student={students.find((student) => student.id === workout.studentId)}
                    columns={columns}
                    onEdit={() => openWorkout(workout)}
                    onStudent={() => workout.studentId && openStudent(workout.studentId)}
                    onPreview={() => openModal({ type: 'workoutPreview', workoutId: workout.id })}
                    onDuplicate={() => duplicateWorkout(workout.id)}
                    onDelete={() => askDelete(workout)}
                  />
                ))}
              </View>
            ) : uniqueWorkouts.length === 0 ? (
              <View style={s.emptyHero}>
                <Ionicons name="barbell-outline" size={34} color={WEB.redSoft} />
                <Text style={s.emptyTitle}>Seu método merece ganhar forma.</Text>
                <Text style={s.emptyBody}>
                  Combine exercícios, vídeos e técnicas para guiar cada repetição.
                </Text>
                <Pressable
                  onPress={newWorkout}
                  accessibilityRole="button"
                  style={({ pressed, hovered }: any) => [s.primaryButton, (hovered || pressed) && s.primaryButtonHover]}
                >
                  <Ionicons name="add" size={18} color={WEB.text} />
                  <Text style={s.primaryButtonLabel}>Criar treino</Text>
                </Pressable>
              </View>
            ) : (
              <View style={s.emptyCard}>
                <Ionicons name="search-outline" size={26} color={WEB.dim} />
                <Text style={s.emptyTitle}>Nenhum treino encontrado</Text>
                <Text style={s.emptyBody}>Ajuste a busca ou os filtros para ver seus treinos.</Text>
                <Pressable
                  onPress={clearFilters}
                  accessibilityRole="button"
                  style={({ pressed, hovered }: any) => [s.softButton, (hovered || pressed) && s.softButtonHover]}
                >
                  <Text style={s.softButtonLabel}>Ver todos</Text>
                </Pressable>
              </View>
            )}

            {/* Continue de onde parou ------------------------------------ */}
            <View style={s.reviewCard}>
              <View style={s.reviewHead}>
                <View style={s.reviewHeadCopy}>
                  <Text style={s.cardTitle}>Continue de onde parou</Text>
                  <Text style={s.cardSub}>Sua prescrição, sempre à mão.</Text>
                </View>
                {!!reviewList.length && (
                  <Text style={s.reviewCount}>
                    {reviewList.length} {reviewList.length === 1 ? 'pendente' : 'pendentes'}
                  </Text>
                )}
              </View>

              {reviewList.length ? (
                <View style={s.reviewList}>
                  {reviewList.slice(0, 5).map((workout) => {
                    const student = students.find((item) => item.id === workout.studentId);
                    return (
                      <Pressable
                        key={workout.id}
                        onPress={() => openWorkout(workout)}
                        accessibilityRole="button"
                        accessibilityLabel={`Editar treino ${workout.title}`}
                        style={({ pressed, hovered }: any) => [s.reviewRow, (hovered || pressed) && s.reviewRowHover]}
                      >
                        <View style={s.reviewCopy}>
                          <Text style={s.reviewTitle} numberOfLines={1}>{workout.title || 'Treino sem título'}</Text>
                          <Text style={s.reviewMeta} numberOfLines={1}>
                            {student ? student.name : 'Modelo reutilizável'}
                          </Text>
                        </View>
                        <View style={s.reviewBadge}>
                          <Text style={s.reviewBadgeLabel}>Revisão pendente</Text>
                        </View>
                        <Text style={s.reviewLink}>Editar →</Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : (
                <View style={s.reviewEmpty}>
                  <Ionicons name="checkmark-circle-outline" size={22} color={WEB.green} />
                  <Text style={s.reviewEmptyText}>Tudo em dia! Nenhum treino precisa de revisão.</Text>
                </View>
              )}
            </View>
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
  eyebrow: {
    color: WEB.redSoft,
    fontFamily: F.bodyB,
    fontSize: 10.5,
    letterSpacing: 1.4,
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

  /* Métricas ---------------------------------------------------------------- */
  metrics: { gap: 16, marginTop: 24 },
  metricsRow: { flexDirection: 'row', alignItems: 'stretch' },
  metricsColumn: { flexDirection: 'column' },
  metricWide: { flex: 1, minWidth: 0 },

  /* Toolbar ----------------------------------------------------------------- */
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 22,
    // Mantém o menu dos dropdowns acima dos cards do grid no web.
    zIndex: 30,
  },
  toolbarStack: { flexDirection: 'column', alignItems: 'stretch' },
  search: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    height: 42,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.input,
  },
  searchInput: {
    flex: 1,
    color: WEB.text,
    fontFamily: F.body,
    fontSize: 13,
    padding: 0,
    ...Platform.select({ web: { outlineStyle: 'none' } as any, default: {} }),
  },
  clearButton: { padding: 2 },
  toolbarFilters: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  toolbarFiltersStack: { flexDirection: 'row', alignItems: 'stretch' },
  sortDrop: { width: 170 },

  /* Dropdown ---------------------------------------------------------------- */
  dropWrap: { position: 'relative', zIndex: 20 },
  dropWrapOpen: { zIndex: 40 },
  dropButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    height: 42,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.input,
    minWidth: 150,
  },
  dropHover: { borderColor: '#333741', backgroundColor: WEB.hover },
  dropOpen: { borderColor: '#3F434B' },
  dropLabel: { color: WEB.muted, fontFamily: F.bodyM, fontSize: 12.5 },
  dropMenu: {
    position: 'absolute',
    top: 46,
    right: 0,
    // A largura acompanha o botão para o menu não vazar a tela no mobile.
    width: '100%',
    padding: 5,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.card,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
    zIndex: 1,
  },
  dropOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 7,
  },
  dropOptionHover: { backgroundColor: WEB.hover },
  dropOptionActive: { backgroundColor: 'rgba(225, 29, 72, 0.08)' },
  dropOptionLabel: { color: WEB.muted, fontFamily: F.bodyM, fontSize: 12.5 },
  dropOptionLabelActive: { color: WEB.text },

  /* Tabs -------------------------------------------------------------------- */
  tabsScroller: { marginTop: 20, borderBottomWidth: 1, borderBottomColor: WEB.border },
  tabs: { flexDirection: 'row' },
  tab: {
    paddingVertical: 12,
    paddingHorizontal: 2,
    marginRight: 24,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabHover: { borderBottomColor: '#333741' },
  tabActive: { borderBottomColor: WEB.red },
  tabLabel: { color: WEB.muted, fontFamily: F.bodyM, fontSize: 13 },
  tabLabelActive: { color: WEB.text, fontFamily: F.bodyS },

  /* Grid -------------------------------------------------------------------- */
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    marginTop: 20,
  },
  gridStack: { flexDirection: 'column', flexWrap: 'nowrap', gap: 12 },

  /* Card -------------------------------------------------------------------- */
  card: {
    minWidth: 0,
    padding: 18,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.card,
  },
  cardHover: { borderColor: '#333741', backgroundColor: '#171A20' },
  cardPressed: { opacity: 0.95 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  cardCopy: { flex: 1, minWidth: 0 },
  cardCategory: {
    color: WEB.redSoft,
    fontFamily: F.bodyB,
    fontSize: 10.5,
    letterSpacing: 1.1,
  },
  cardCategoryBelow: { marginTop: 7 },
  cardTitle: {
    color: WEB.text,
    fontFamily: F.disp,
    fontSize: 16.5,
    lineHeight: 22,
    fontWeight: '700',
    letterSpacing: -0.2,
    marginTop: 6,
  },
  cardTitleLead: { marginTop: 0 },
  cardIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -4,
    marginTop: -2,
  },
  cardIconHover: { backgroundColor: WEB.hover },

  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 9 },
  metaText: { color: WEB.muted, fontFamily: F.body, fontSize: 12.5 },
  metaDot: { color: WEB.dim, fontFamily: F.body, fontSize: 12.5 },

  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  videoBadge: {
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
  videoBadgeLabel: { color: WEB.green, fontFamily: F.bodyS, fontSize: 10.5 },
  videoBadgeMuted: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.input,
  },
  videoBadgeMutedLabel: { color: WEB.dim, fontFamily: F.bodyM, fontSize: 10.5 },

  cardDivider: { height: 1, backgroundColor: WEB.divider, marginTop: 14, marginBottom: 12 },
  cardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  cardOwner: { flex: 1, minWidth: 0 },
  ownerPress: { alignSelf: 'flex-start' },
  ownerPressHover: { opacity: 0.75 },
  ownerName: { color: WEB.text, fontFamily: F.bodyS, fontSize: 12.5 },
  ownerModel: { color: WEB.muted, fontFamily: F.bodyM, fontSize: 12.5 },
  ownerTime: { color: WEB.dim, fontFamily: F.body, fontSize: 11.5, marginTop: 3 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 },
  actionIcon: {
    width: 30,
    height: 30,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionIconHover: { backgroundColor: WEB.hover },
  actionIconDanger: { backgroundColor: 'rgba(225, 29, 72, 0.1)' },

  /* Estados ----------------------------------------------------------------- */
  loading: { paddingVertical: 56, alignItems: 'center' },
  emptyHero: { alignItems: 'center', gap: 10, paddingVertical: 56, paddingHorizontal: 12 },
  emptyCard: {
    alignItems: 'center',
    gap: 8,
    marginTop: 20,
    paddingVertical: 44,
    paddingHorizontal: 24,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.card,
  },
  emptyTitle: {
    color: WEB.text,
    fontFamily: F.bodyS,
    fontSize: 15,
    textAlign: 'center',
    marginTop: 4,
  },
  emptyBody: { color: WEB.muted, fontFamily: F.body, fontSize: 13, textAlign: 'center' },
  softButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 38,
    paddingHorizontal: 16,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: 'transparent',
    marginTop: 6,
  },
  softButtonHover: { backgroundColor: WEB.hover, borderColor: '#333741' },
  softButtonLabel: { color: WEB.text, fontFamily: F.bodyS, fontSize: 12.5 },

  /* Continue de onde parou -------------------------------------------------- */
  reviewCard: {
    marginTop: 22,
    padding: 20,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.card,
  },
  reviewHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  reviewHeadCopy: { flex: 1, minWidth: 0 },
  cardSub: {
    color: WEB.muted,
    fontFamily: F.body,
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 4,
  },
  reviewCount: { color: WEB.dim, fontFamily: F.bodyM, fontSize: 11.5 },
  reviewList: { marginTop: 10 },
  reviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 9,
    borderTopWidth: 1,
    borderTopColor: WEB.divider,
  },
  reviewRowHover: { backgroundColor: WEB.hover },
  reviewCopy: { flex: 1, minWidth: 0 },
  reviewTitle: { color: WEB.text, fontFamily: F.bodyS, fontSize: 13 },
  reviewMeta: { color: WEB.dim, fontFamily: F.body, fontSize: 11.5, marginTop: 2 },
  reviewBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
  },
  reviewBadgeLabel: { color: WEB.amber, fontFamily: F.bodyS, fontSize: 10.5 },
  reviewLink: { color: WEB.redSoft, fontFamily: F.bodyS, fontSize: 12, flexShrink: 0 },
  reviewEmpty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.2)',
    backgroundColor: 'rgba(34, 197, 94, 0.06)',
  },
  reviewEmptyText: { color: WEB.muted, fontFamily: F.body, fontSize: 12.5 },
});
