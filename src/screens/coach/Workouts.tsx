import React from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import { useNavigation } from '@react-navigation/native';
import { Avatar, Btn, Card, Chip, Empty, IconBtn, Input, Row, Screen, Spacer, TechBadge } from '../../components/ui';
import { LinearGradient } from '../../components/LinearGradient';
import { useApp } from '../../state/appStore';
import { estMinutes } from '../../domain/library';
import { C, F, R, T, alpha } from '../../theme';
import { openModal } from '../../state/uiStore';
import { useExec } from '../../state/execStore';
import { Student, Workout, WORKOUT_DAYS } from '../../domain/types';
import { haptic } from '../../services/native';

type Filter = 'todos' | 'ativo' | 'inativo';

export default function Workouts() {
  const nav = useNavigation<any>();
  const { coach, workouts, students, sessions, deleteWorkout, duplicateWorkout } = useApp();
  const start = useExec((state) => state.start);
  const { width } = useWindowDimensions();
  const [filter, setFilter] = React.useState<Filter>('todos');
  const [query, setQuery] = React.useState('');
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [libraryOpen, setLibraryOpen] = React.useState(false);

  const workoutByStudent = React.useMemo(() => {
    const latest = new Map<string, Workout>();
    [...workouts]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .forEach((workout) => {
        if (workout.studentId && !latest.has(workout.studentId)) latest.set(workout.studentId, workout);
      });
    return latest;
  }, [workouts]);

  const filteredStudents = React.useMemo(() => {
    const term = query.trim().toLocaleLowerCase('pt-BR');
    return students.filter((student) => {
      if (filter === 'ativo' && student.status !== 'ativo') return false;
      if (filter === 'inativo' && student.status === 'ativo') return false;
      if (!term) return true;
      const workout = workoutByStudent.get(student.id);
      return student.name.toLocaleLowerCase('pt-BR').includes(term)
        || (workout?.title ?? '').toLocaleLowerCase('pt-BR').includes(term)
        || (workout?.focus ?? '').toLocaleLowerCase('pt-BR').includes(term);
    });
  }, [filter, query, students, workoutByStudent]);

  const count = (value: Filter) => students.filter((student) => (
    value === 'todos' || (value === 'ativo' ? student.status === 'ativo' : student.status !== 'ativo')
  )).length;
  const activeCount = count('ativo');
  const withAdherence = students.filter((student) => student.adherence != null);
  const averageAdherence = withAdherence.length
    ? Math.round(withAdherence.reduce((sum, student) => sum + (student.adherence ?? 0), 0) / withAdherence.length)
    : 0;
  const completionRate = getWeeklyCompletion(workouts, students, sessions);

  return (
    <Screen>
      <View style={{
        marginTop: 2, padding: 18, minHeight: 140, overflow: 'hidden',
        borderRadius: R.xl, borderWidth: 1, borderColor: alpha(C.orange, 0.3),
        backgroundColor: C.s1,
      }}>
        <LinearGradient
          colors={[alpha(C.orange, 0.18), alpha(C.bg, 0.1), C.s1]}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        />
        <View style={{
          position: 'absolute', width: 170, height: 170, borderRadius: 100,
          right: -54, top: -50, borderWidth: 1, borderColor: alpha(C.orange, 0.16),
          backgroundColor: alpha(C.orange, 0.035),
        }} />
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={[T.hero, { fontSize: width < 380 ? 25 : 29 }]}>
              Olá, {coach.name.trim().split(/\s+/)[0] || 'Personal'}!
            </Text>
            <Text style={[T.small, { marginTop: 7, maxWidth: 320 }]}>
              Gerencie os treinos dos seus alunos e acompanhe a evolução deles.
            </Text>
          </View>
          <View style={{
            width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center',
            borderWidth: 1, borderColor: alpha(C.orange, 0.38), backgroundColor: alpha(C.orange, 0.12),
          }}>
            <Ionicons name="barbell" size={27} color={C.orange} />
          </View>
        </Row>
      </View>

      <Row gap={7} style={{ marginTop: 12 }}>
        <MetricCard icon="people" value={students.length} label="Alunos" color={C.magenta} />
        <MetricCard icon="barbell" value={activeCount} label="Ativos" color={C.green} />
        <MetricCard icon="stats-chart" value={withAdherence.length ? `${averageAdherence}%` : '—'} label="Adesão" color={C.amber} />
        <MetricCard icon="star" value={completionRate == null ? '—' : `${completionRate}%`} label="Conclusão" color={C.cyan} />
      </Row>

      <Pressable
        onPress={() => { haptic.tap(); nav.navigate('Builder', {}); }}
        accessibilityRole="button"
        style={({ pressed }) => ({
          minHeight: 56, marginTop: 15, paddingHorizontal: 18, overflow: 'hidden',
          borderRadius: R.lg, justifyContent: 'center', opacity: pressed ? 0.9 : 1,
        })}
      >
        <LinearGradient
          colors={[C.orange, C.hot]}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        />
        <Row gap={9}>
          <Ionicons name="add" size={25} color="#fff" />
          <Text style={{ color: '#fff', fontFamily: F.disp, fontSize: 16 }}>Novo Treino</Text>
          <Spacer />
          <Ionicons name="chevron-forward" size={23} color="#fff" />
        </Row>
      </Pressable>

      <Row gap={6} style={{ marginTop: 16 }}>
        {([
          ['todos', 'Todos'],
          ['ativo', 'Ativos'],
          ['inativo', 'Inativos'],
        ] as const).map(([value, label]) => {
          const selected = filter === value;
          return (
            <Pressable
              key={value}
              onPress={() => setFilter(value)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={{
                flex: 1, minHeight: 42, paddingHorizontal: 5, borderRadius: R.pill,
                alignItems: 'center', justifyContent: 'center',
                borderWidth: 1, borderColor: selected ? C.orange : C.line2,
                backgroundColor: selected ? C.orange : C.s1,
              }}
            >
              <Text
                numberOfLines={1}
                style={{ color: selected ? '#fff' : C.mut, fontFamily: F.bodyS, fontSize: width < 380 ? 10.5 : 12 }}
              >
                {label} ({count(value)})
              </Text>
            </Pressable>
          );
        })}
        <IconBtn
          name={searchOpen ? 'close' : 'search'}
          size={42}
          color={searchOpen ? C.orange : C.tx}
          onPress={() => {
            setSearchOpen((open) => !open);
            if (searchOpen) setQuery('');
          }}
        />
      </Row>

      {searchOpen && (
        <View style={{ marginTop: 10 }}>
          <Ionicons name="search" size={16} color={C.dim} style={{ position: 'absolute', left: 13, top: 13, zIndex: 1 }} />
          <Input
            autoFocus
            value={query}
            onChangeText={setQuery}
            placeholder="Buscar aluno ou treino..."
            style={{ paddingLeft: 39, borderRadius: R.pill }}
          />
        </View>
      )}

      <Row style={{ justifyContent: 'space-between', marginTop: 17, marginBottom: 9 }}>
        <Text style={T.h3}>Alunos e treinos</Text>
        <Text style={[T.tiny, { color: C.mut }]}>{filteredStudents.length} aluno(s)</Text>
      </Row>

      <View style={{ gap: 10 }}>
        {filteredStudents.length ? filteredStudents.map((student) => (
          <StudentWorkoutCard
            key={student.id}
            student={student}
            workout={workoutByStudent.get(student.id)}
            onDetails={() => openModal({ type: 'studentDetail', id: student.id })}
            onEditWorkout={(workout) => nav.navigate('Builder', { id: workout.id })}
          />
        )) : (
          <Card>
            <Empty
              icon={query ? 'search-outline' : 'people-outline'}
              title={query ? 'Nenhum resultado encontrado' : 'Nenhum aluno nesta lista'}
              body={query ? 'Tente buscar por outro nome ou treino.' : 'Cadastre alunos para organizar os treinos por pessoa.'}
              action={query ? (
                <Btn label="Limpar busca" size="sm" onPress={() => setQuery('')} />
              ) : (
                <Btn label="Ver todos" size="sm" onPress={() => setFilter('todos')} />
              )}
            />
          </Card>
        )}
      </View>

      <View style={{
        marginTop: 22, borderRadius: R.xl, borderWidth: 1, borderColor: C.line2,
        backgroundColor: C.s1, overflow: 'hidden',
      }}>
        <Pressable
          onPress={() => setLibraryOpen((open) => !open)}
          accessibilityRole="button"
          accessibilityState={{ expanded: libraryOpen }}
          style={({ pressed }) => ({
            flexDirection: 'row', alignItems: 'center', gap: 11,
            paddingHorizontal: 13, paddingVertical: 12,
            backgroundColor: pressed ? alpha(C.orange, 0.07) : 'transparent',
          })}
        >
          <View style={{
            width: 44, height: 44, borderRadius: R.lg,
            alignItems: 'center', justifyContent: 'center',
            backgroundColor: alpha(C.orange, 0.12),
            borderWidth: 1, borderColor: alpha(C.orange, 0.28),
          }}>
            <Ionicons name="library-outline" size={21} color={C.orange} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Row gap={6}>
              <Text style={T.h3}>Biblioteca de treinos</Text>
              <View style={{
                minWidth: 25, height: 20, borderRadius: R.pill,
                alignItems: 'center', justifyContent: 'center',
                backgroundColor: C.orange,
              }}>
                <Text style={{ color: '#fff', fontFamily: F.bodyS, fontSize: 9.5 }}>{workouts.length}</Text>
              </View>
            </Row>
            <Text numberOfLines={1} style={[T.tiny, { marginTop: 2 }]}>
              Prévia, duplicar e excluir
            </Text>
          </View>
          <Pressable
            onPress={() => openModal({ type: 'guide' })}
            accessibilityLabel="Abrir guia de técnicas"
            hitSlop={8}
            style={{
              width: 34, height: 34, borderRadius: R.sm,
              alignItems: 'center', justifyContent: 'center',
              backgroundColor: C.s2, borderWidth: 1, borderColor: C.line,
            }}
          >
            <Ionicons name="help-circle-outline" size={18} color={C.mut} />
          </Pressable>
          <Ionicons name={libraryOpen ? 'chevron-up' : 'chevron-down'} size={18} color={C.mut} />
        </Pressable>

        {libraryOpen && (
          <View style={{ padding: 8, gap: 8, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.bg }}>
            {workouts.length ? [...workouts].sort((a, b) => b.updatedAt - a.updatedAt).map((workout) => {
              const student = students.find((item) => item.id === workout.studentId);
              const techs = [...new Set(workout.items.map((item) => item.tech))];
              return (
                <View
                  key={workout.id}
                  style={{
                    padding: width < 380 ? 10 : 12,
                    borderRadius: R.lg, borderWidth: 1, borderColor: C.line,
                    backgroundColor: C.s1,
                  }}
                >
                  <Pressable
                    onPress={() => nav.navigate('Builder', { id: workout.id })}
                    accessibilityRole="button"
                    accessibilityLabel={`Editar treino ${workout.title}`}
                  >
                    <Row gap={9} style={{ alignItems: 'flex-start' }}>
                      <View style={{
                        width: 38, height: 38, borderRadius: R.md,
                        alignItems: 'center', justifyContent: 'center',
                        backgroundColor: alpha(C.orange, 0.11),
                        borderWidth: 1, borderColor: alpha(C.orange, 0.24),
                      }}>
                        <Ionicons name="barbell" size={19} color={C.orange} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text numberOfLines={1} style={T.label}>{workout.focus || 'TREINO'}</Text>
                        <Text numberOfLines={2} style={[T.h3, { marginTop: 3, fontSize: width < 380 ? 12.5 : 14 }]}>
                          {workout.title}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={C.dim} />
                    </Row>

                    <Row gap={5} style={{ marginTop: 9, flexWrap: 'wrap' }}>
                      <Chip label={student?.name ?? 'Modelo'} icon="person-outline" />
                      <Chip label={`${workout.items.length} ex.`} icon="barbell-outline" />
                      <Chip label={`~${estMinutes(workout.items)} min`} icon="time-outline" />
                    </Row>
                  </Pressable>

                  {!!techs.length && (
                    <Row gap={5} style={{ marginTop: 8, flexWrap: 'wrap' }}>
                      {techs.map((tech) => <TechBadge key={tech} tech={tech} small />)}
                    </Row>
                  )}

                  <Row gap={7} style={{
                    marginTop: 10, paddingTop: 9, borderTopWidth: 1, borderTopColor: C.line,
                  }}>
                    <Btn
                      label="Prévia"
                      icon="eye-outline"
                      size="sm"
                      variant="orange"
                      full={width < 380}
                      onPress={() => start(workout, true)}
                      style={width < 380 ? { flex: 1 } : undefined}
                    />
                    {width >= 380 && <Spacer />}
                    <IconBtn name="copy-outline" size={32} onPress={() => duplicateWorkout(workout.id)} />
                    <IconBtn name="trash-outline" size={32} color={C.red} onPress={() => deleteWorkout(workout.id)} />
                  </Row>
                </View>
              );
            }) : (
              <View style={{ paddingVertical: 10 }}>
                <Empty
                  title="Biblioteca vazia"
                  body="Os treinos criados para seus alunos aparecerão aqui."
                  action={<Btn label="Criar treino" icon="add" size="sm" variant="orange" onPress={() => nav.navigate('Builder', {})} />}
                />
              </View>
            )}
          </View>
        )}
      </View>
    </Screen>
  );
}

function MetricCard({ icon, value, label, color }: {
  icon: keyof typeof Ionicons.glyphMap;
  value: string | number;
  label: string;
  color: string;
}) {
  return (
    <View style={{
      flex: 1, minWidth: 65, alignItems: 'center', paddingVertical: 11, paddingHorizontal: 3,
      borderRadius: R.lg, borderWidth: 1, borderColor: C.line2, backgroundColor: C.s1,
    }}>
      <Ionicons name={icon} size={19} color={color} />
      <Text style={{ color: C.tx, fontFamily: F.dispX, fontSize: 18, marginTop: 3 }}>{value}</Text>
      <Text numberOfLines={1} style={{ color: C.mut, fontFamily: F.bodyM, fontSize: 9.5, marginTop: 1 }}>{label}</Text>
    </View>
  );
}

function StudentWorkoutCard({ student, workout, onDetails, onEditWorkout }: {
  student: Student;
  workout?: Workout;
  onDetails: () => void;
  onEditWorkout: (workout: Workout) => void;
}) {
  const statusColor = student.status === 'ativo' ? C.green : C.dim;
  const adherence = Math.max(0, Math.min(100, student.adherence ?? 0));
  const updateLabel = workout ? formatUpdate(workout.updatedAt) : 'Sem treino atribuído';
  const ringColor = student.status !== 'ativo' ? C.dim : adherence >= 80 ? C.green : adherence > 0 ? C.amber : C.dim;

  return (
    <Card style={{ padding: 11, overflow: 'hidden', backgroundColor: C.s1 }}>
      <Row gap={9}>
        <Pressable
          onPress={onDetails}
          accessibilityLabel={`Ver aluno ${student.name}`}
          style={{
            width: 58, height: 58, borderRadius: 29, overflow: 'hidden',
            borderWidth: 1, borderColor: alpha(C.orange, 0.34), alignItems: 'center', justifyContent: 'center',
          }}
        >
          <Avatar name={student.name} id={student.id} size={54} />
        </Pressable>

        <View style={{ flex: 1, minWidth: 0, justifyContent: 'center' }}>
          <Row gap={6} style={{ minWidth: 0 }}>
            <Text numberOfLines={1} style={[T.h3, { flexShrink: 1, fontSize: 13.5 }]}>{student.name}</Text>
            <View style={{
              paddingVertical: 2, paddingHorizontal: 7, borderRadius: R.pill,
              backgroundColor: alpha(statusColor, 0.13), borderWidth: 1, borderColor: alpha(statusColor, 0.34),
            }}>
              <Text style={{ color: statusColor, fontFamily: F.bodyS, fontSize: 9 }}>
                {student.status === 'ativo' ? 'Ativo' : student.status === 'pendente' ? 'Pendente' : 'Inativo'}
              </Text>
            </View>
          </Row>

          <Pressable
            onPress={() => workout ? onEditWorkout(workout) : onDetails()}
            accessibilityLabel={workout ? `Editar ${workout.title}` : 'Ver detalhes do aluno'}
            style={{ marginTop: 6 }}
          >
            <Row gap={6}>
              <Ionicons name="barbell" size={13} color={C.orange} />
              <Text numberOfLines={1} style={{ flex: 1, color: C.mut, fontFamily: F.body, fontSize: 10.5 }}>
                {workout?.title ?? 'Nenhum treino atribuído'}
              </Text>
            </Row>
          </Pressable>

          <Row gap={6} style={{ marginTop: 4 }}>
            <Ionicons name="calendar-outline" size={12} color={C.dim} />
            <Text numberOfLines={1} style={{ color: C.dim, fontFamily: F.body, fontSize: 9.5 }}>
              {workout ? `Atualizado: ${updateLabel}` : 'Toque para ver os detalhes'}
            </Text>
          </Row>
        </View>

        <Pressable
          onPress={onDetails}
          accessibilityLabel={`Progresso de ${student.name}: ${adherence}%`}
          style={{ width: 54, height: 54, alignItems: 'center', justifyContent: 'center' }}
        >
          <Svg width={54} height={54} viewBox="0 0 64 64">
            <Circle cx={32} cy={32} r={27} fill="none" stroke={C.s3} strokeWidth={5} />
            <Circle
              cx={32} cy={32} r={27} fill="none" stroke={ringColor} strokeWidth={5}
              strokeLinecap="round" strokeDasharray={`${2 * Math.PI * 27} ${2 * Math.PI * 27}`}
              strokeDashoffset={2 * Math.PI * 27 * (1 - adherence / 100)}
              rotation={-90} origin="32, 32"
            />
          </Svg>
          <Text style={{
            position: 'absolute', color: C.tx, fontFamily: F.bodyS, fontSize: 10.5,
          }}>
            {student.adherence == null ? '—' : `${adherence}%`}
          </Text>
        </Pressable>
        <Pressable onPress={onDetails} accessibilityLabel={`Abrir detalhes de ${student.name}`} hitSlop={5}>
          <Ionicons name="chevron-forward" size={19} color={C.mut} />
        </Pressable>
      </Row>
    </Card>
  );
}

function formatUpdate(timestamp: number) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return 'Data indisponível';
  const prefix = date.toDateString() === new Date().toDateString()
    ? 'Hoje'
    : date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `${prefix} · ${time}`;
}

function getWeeklyCompletion(workouts: Workout[], students: Student[], sessions: ReturnType<typeof useApp.getState>['sessions']): number | null {
  const activeStudentIds = new Set(students.filter((student) => student.status === 'ativo').map((student) => student.id));
  const scheduled = new Set<string>();
  const today = new Date();

  for (let offset = 0; offset < 7; offset++) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    const day = WORKOUT_DAYS[(date.getDay() + 6) % 7]?.value;
    if (!day) continue;
    const dateKey = localDateKey(date);
    workouts.forEach((workout) => {
      if (workout.studentId && activeStudentIds.has(workout.studentId) && workout.dayOfWeek === day) {
        scheduled.add(`${workout.studentId}:${workout.id}:${dateKey}`);
      }
    });
  }

  if (!scheduled.size) return null;
  const completed = new Set(sessions.filter((session) => !session.partial && session.workoutId)
    .map((session) => `${session.studentId}:${session.workoutId}:${localDateKey(new Date(session.ts))}`));
  const completedCount = [...scheduled].filter((key) => completed.has(key)).length;
  return Math.round((completedCount / scheduled.size) * 100);
}

function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
