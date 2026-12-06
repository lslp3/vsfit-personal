import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { F, S } from '../../theme';
import { useApp } from '../../state/appStore';
import { getVideoUrl } from '../../data/videoMap';
import { estMinutes } from '../../domain/library';
import { openModal } from '../../state/uiStore';
import { Student, Workout } from '../../domain/types';
import { haptic } from '../../services/native';
import { getWorkoutPhotoBackground } from '../../domain/workoutImages';
import { Loader, Screen } from '../../components/ui';
import { Topbar } from '../../components/Topbar';
import { LinearGradient } from '../../components/LinearGradient';
import { RightAlignedCoverImage } from '../../components/RightAlignedCoverImage';
import { useIsDesktop } from '../../hooks/useIsDesktop';

type Filter = 'todos' | 'modelos' | 'atribuidos' | 'recentes';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'todos', label: 'Todos' },
  { key: 'modelos', label: 'Modelos' },
  { key: 'atribuidos', label: 'Atribuídos' },
  { key: 'recentes', label: 'Recentes' },
];

type IconName = keyof typeof Ionicons.glyphMap;

export default function Workouts() {
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const isDesktop = useIsDesktop();
  const ready = useApp((s) => s.ready);
  const { workouts, students, deleteWorkout, duplicateWorkout } = useApp();
  const [filter, setFilter] = React.useState<Filter>('todos');
  const [query, setQuery] = React.useState('');

  const models = workouts.filter((workout) => !workout.studentId).length;

  const list = React.useMemo(() => {
    const term = query.trim().toLocaleLowerCase('pt-BR');
    const seen = new Set<string>();
    return workouts
      .filter((workout) => {
        if (seen.has(workout.id)) return false;
        seen.add(workout.id);
        return true;
      })
      .filter((workout) => {
        if (filter === 'modelos' && workout.studentId) return false;
        if (filter === 'atribuidos' && !workout.studentId) return false;
        if (filter === 'recentes' && workout.updatedAt < Date.now() - 7 * 864e5) return false;
        if (!term) return true;
        const studentName = students.find((student) => student.id === workout.studentId)?.name ?? '';
        return `${workout.title} ${workout.focus} ${workout.desc} ${studentName}`
          .toLocaleLowerCase('pt-BR')
          .includes(term);
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [filter, query, workouts, students]);

  const askDelete = (workout: Workout) => openModal({
    type: 'confirm',
    title: 'Excluir treino?',
    body: `“${workout.title}” será removido. Você pode desfazer pelo aviso que aparece em seguida.`,
    confirmLabel: 'Excluir',
    danger: true,
    onConfirm: () => deleteWorkout(workout.id),
  });

  const renderCard = (workout: Workout) => (
    <WorkoutCard
      key={workout.id}
      workout={workout}
      student={students.find((student) => student.id === workout.studentId)}
      grid={isDesktop}
      onEdit={() => nav.navigate('Builder', { id: workout.id })}
      onStudent={() => workout.studentId && nav.navigate('StudentDetail', { studentId: workout.studentId })}
      onPreview={() => openModal({ type: 'workoutPreview', workoutId: workout.id })}
      onDuplicate={() => duplicateWorkout(workout.id)}
      onDelete={() => askDelete(workout)}
    />
  );

  return (
    <Screen padTop={insets.top + S.sm} floatingTabs>
      <Topbar current="Treinos" />
      <View style={ss.header}>
        <View style={ss.headerCopy}>
          <Text style={ss.title}>Treinos</Text>
          <Text style={ss.subtitle}>{workouts.length} treinos • {models} modelos</Text>
        </View>
        <Pressable
          onPress={() => openModal({ type: 'guide' })}
          accessibilityRole="button"
          accessibilityLabel="Guia de treinos"
          hitSlop={8}
          style={({ pressed }) => [ss.headerIcon, pressed && ss.pressed]}
        >
          <Ionicons name="help-circle-outline" size={22} color="#8E8E93" />
        </Pressable>
        <Pressable
          onPress={() => nav.navigate('Builder', {})}
          accessibilityRole="button"
          accessibilityLabel="Criar treino"
          hitSlop={8}
          style={({ pressed }) => [ss.addButton, pressed && ss.pressed]}
        >
          <Ionicons name="add" size={24} color="#E8112D" />
        </Pressable>
      </View>

      {workouts.length > 0 && (
        <>
          <View style={ss.searchBox}>
            <Ionicons name="search" size={18} color="#8E8E93" />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Buscar treino"
              placeholderTextColor="#8E8E93"
              accessibilityLabel="Buscar treino"
              style={ss.searchInput}
            />
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={ss.filterContent}
            style={ss.filterScroll}
          >
            {FILTERS.map((item) => {
              const active = filter === item.key;
              return (
                <Pressable
                  key={item.key}
                  onPress={() => { setFilter(item.key); haptic.phase(); }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={({ pressed }) => [ss.filter, active && ss.filterActive, pressed && ss.pressed]}
                >
                  <Text style={[ss.filterLabel, active && ss.filterLabelActive]} numberOfLines={1}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </>
      )}

      {!ready ? (
        <View style={ss.loading}><Loader label="Carregando treinos" /></View>
      ) : list.length ? (
        <View style={[ss.list, isDesktop && ss.listDesktop]}>{list.map(renderCard)}</View>
      ) : workouts.length === 0 ? (
        <View style={ss.emptyWrap}>
          <Ionicons name="barbell-outline" size={32} color="#E8112D" />
          <Text style={ss.emptyTitle}>Seu método merece ganhar forma.</Text>
          <Text style={ss.emptyHero}>Crie seu primeiro treino</Text>
          <Text style={ss.emptyBody}>
            Combine exercícios, vídeos e técnicas para guiar cada repetição.
          </Text>
          <Pressable
            onPress={() => nav.navigate('Builder', {})}
            accessibilityRole="button"
            style={({ pressed }) => [ss.primaryButton, pressed && ss.pressed]}
          >
            <Ionicons name="add" size={18} color="#FFFFFF" />
            <Text style={ss.primaryButtonLabel}>Criar treino</Text>
          </Pressable>
        </View>
      ) : (
        <View style={ss.emptyCard}>
          <Ionicons name="search-outline" size={26} color="#8E8E93" />
          <Text style={ss.emptyTitle}>Nenhum treino encontrado</Text>
          <Text style={ss.emptyBody}>Ajuste a busca ou os filtros para ver seus treinos.</Text>
          <Pressable
            onPress={() => { setQuery(''); setFilter('todos'); }}
            accessibilityRole="button"
            style={({ pressed }) => [ss.secondaryButton, pressed && ss.pressed]}
          >
            <Text style={ss.secondaryButtonLabel}>Ver todos</Text>
          </Pressable>
        </View>
      )}
    </Screen>
  );
}

function WorkoutCard({
  workout, student, grid, onEdit, onStudent, onPreview, onDuplicate, onDelete,
}: {
  workout: Workout;
  student?: Student;
  grid?: boolean;
  onEdit: () => void;
  onStudent: () => void;
  onPreview: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const withVideo = workout.items.filter((item) => !!getVideoUrl(item.exId, item.video)).length;
  const allVideo = workout.items.length > 0 && withVideo === workout.items.length;
  const videoLabel = `${withVideo}/${workout.items.length} vídeos`;
  const videoStyle = withVideo > 0 ? ss.videoPartial : ss.videoMissing;
  const category = categoryStyle(workout.focus);

  return (
    <View style={[ss.card, grid && ss.cardGrid]}>
      <RightAlignedCoverImage
        source={getWorkoutPhotoBackground(workout.focus, workout.title)}
        sourceAspectRatio={3}
      />
      <LinearGradient
        colors={['rgba(10,11,14,0.62)', 'rgba(10,11,14,0.38)', 'rgba(10,11,14,0.16)']}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFill}
      />
      <Pressable
        onPress={onPreview}
        accessibilityRole="button"
        style={({ pressed }) => [ss.cardTop, pressed && ss.pressed]}
      >
        <View style={ss.cardCopy}>
          <Text style={ss.cardTitle} numberOfLines={1}>{workout.title || 'Treino sem título'}</Text>
          <View style={[ss.badge, category.badge]}>
            <Text style={[ss.badgeLabel, category.label]}>{workout.focus || 'Treino'}</Text>
          </View>

          <View style={ss.metaRow}>
            <Text style={ss.metaText}>{workout.items.length} exercícios</Text>
            <Text style={ss.metaDot}>•</Text>
            <Text style={ss.metaText}>~{estMinutes(workout.items)} min</Text>
            {!allVideo && (
              <>
                <Text style={ss.metaDot}>•</Text>
                <Text style={[ss.metaText, videoStyle]}>{videoLabel}</Text>
              </>
            )}
          </View>
        </View>

      </Pressable>

      <View style={ss.footer}>
        {student ? (
          <Pressable
            onPress={onStudent}
            accessibilityRole="button"
            hitSlop={4}
            style={ss.studentRow}
          >
            <Text style={ss.studentName} numberOfLines={1}>{student.name}</Text>
          </Pressable>
        ) : <View />}

        <View style={ss.actions}>
          <ActionIcon name="create-outline" label="Editar treino" color="#8E8E93" onPress={onEdit} />
          <ActionIcon name="copy-outline" label="Duplicar treino" color="#8E8E93" onPress={onDuplicate} />
          <ActionIcon name="eye-outline" label="Visualizar treino" color="#8E8E93" onPress={onPreview} />
          <ActionIcon name="trash-outline" label="Excluir treino" color="#E8112D" onPress={onDelete} />
        </View>
      </View>
    </View>
  );
}

function ActionIcon({ name, label, color, onPress }: {
  name: IconName;
  label: string;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => [ss.actionButton, pressed && ss.pressed]}
    >
      <Ionicons name={name} size={20} color={color} />
    </Pressable>
  );
}

function categoryStyle(focus: string) {
  const value = (focus || '').toLocaleLowerCase('pt-BR');
  if (value.includes('hipertrofia')) return { badge: ss.badgeHyper, label: ss.badgeLabelHyper };
  if (value.includes('força') || value.includes('forca')) return { badge: ss.badgeStrength, label: ss.badgeLabelStrength };
  if (value.includes('condicionamento')) return { badge: ss.badgeConditioning, label: ss.badgeLabelConditioning };
  return { badge: ss.badgeDefault, label: ss.badgeLabelDefault };
}

const ss = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerCopy: { flex: 1, minWidth: 0 },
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
  },
  headerIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  addButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(232, 17, 45, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 12,
    padding: 12,
    marginTop: 24,
  },
  searchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontFamily: F.body,
    fontSize: 14,
    padding: 0,
  },
  filterScroll: { marginTop: 14 },
  filterContent: { gap: 8, paddingRight: 16 },
  filter: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#2A2B30',
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterActive: {
    backgroundColor: '#E8112D',
    borderColor: '#E8112D',
  },
  filterLabel: {
    color: '#D1D5DB',
    fontFamily: F.bodyS,
    fontSize: 14,
  },
  filterLabelActive: { color: '#FFFFFF' },
  list: { marginTop: 16 },
  listDesktop: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  card: {
    flexDirection: 'column',
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  cardGrid: {
    flexBasis: 320,
    flexGrow: 1,
    maxWidth: 460,
    marginBottom: 0,
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  cardCopy: { flex: 1, minWidth: 0 },
  cardTitle: {
    color: '#FFFFFF',
    fontFamily: F.bodyB,
    fontSize: 18,
    fontWeight: '700',
  },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginTop: 6,
  },
  badgeLabel: {
    fontFamily: F.bodyS,
    fontSize: 12,
    fontWeight: '600',
  },
  badgeHyper: { backgroundColor: 'rgba(232, 17, 45, 0.15)' },
  badgeLabelHyper: { color: '#E8112D' },
  badgeStrength: { backgroundColor: 'rgba(34, 197, 94, 0.15)' },
  badgeLabelStrength: { color: '#22C55E' },
  badgeConditioning: { backgroundColor: 'rgba(59, 130, 246, 0.15)' },
  badgeLabelConditioning: { color: '#3B82F6' },
  badgeDefault: { backgroundColor: 'rgba(142, 142, 147, 0.15)' },
  badgeLabelDefault: { color: '#8E8E93' },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  metaText: {
    color: '#8E8E93',
    fontFamily: F.body,
    fontSize: 14,
  },
  metaDot: { color: '#6B7280', fontFamily: F.body, fontSize: 14 },
  videoPartial: { color: '#8E8E93', fontFamily: F.bodyM, fontSize: 14 },
  videoMissing: { color: '#E8112D', fontFamily: F.bodyM, fontSize: 14 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 10,
  },
  studentRow: { flexShrink: 1, minWidth: 0 },
  studentName: {
    color: '#6B7280',
    fontFamily: F.body,
    fontSize: 14,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 16,
  },
  actionButton: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  loading: { paddingVertical: 48, alignItems: 'center' },
  emptyWrap: { paddingTop: 64, paddingHorizontal: 8, alignItems: 'center' },
  emptyCard: {
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginTop: 16,
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontFamily: F.bodyB,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 12,
  },
  emptyHero: {
    color: '#FFFFFF',
    fontFamily: F.disp,
    fontSize: 24,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 12,
  },
  emptyBody: {
    color: '#8E8E93',
    fontFamily: F.body,
    fontSize: 14,
    textAlign: 'center',
    marginTop: 10,
  },
  primaryButton: {
    height: 50,
    borderRadius: 12,
    backgroundColor: '#E8112D',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 24,
    paddingHorizontal: 24,
  },
  primaryButtonLabel: {
    color: '#FFFFFF',
    fontFamily: F.bodyB,
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryButton: {
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#2A2B30',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    marginTop: 16,
  },
  secondaryButtonLabel: {
    color: '#FFFFFF',
    fontFamily: F.bodyS,
    fontSize: 14,
  },
  pressed: { opacity: 0.82 },
});
