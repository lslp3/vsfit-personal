import React from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Avatar, Btn, Card, Empty, IconBtn, Input, Kicker, Meter, Row, Screen, Select, Spacer } from '../../components/ui';
import { useApp } from '../../state/appStore';
import { Student } from '../../domain/types';
import { fmtDate } from '../../domain/library';
import { C, F, R, S, T, alpha } from '../../theme';
import { openModal, toast } from '../../state/uiStore';
import { haptic } from '../../services/native';

type Filter = 'todos' | 'ativo' | 'inativo';
type Sort = 'nome' | 'adesao' | 'recente';

const ACTIVE = C.green;

export default function Students() {
  const nav = useNavigation<any>();
  const students = useApp((s) => s.students);
  const workouts = useApp((s) => s.workouts);
  const deleteStudents = useApp((s) => s.deleteStudents);
  const [q, setQ] = React.useState('');
  const [filter, setFilter] = React.useState<Filter>('todos');
  const [sort, setSort] = React.useState<Sort>('nome');
  const [sel, setSel] = React.useState<Set<string>>(new Set());
  const { width } = useWindowDimensions();

  const list = React.useMemo(() => {
    let arr = [...students];
    const term = q.trim().toLowerCase();
    if (term) {
      arr = arr.filter((s) =>
        s.name.toLowerCase().includes(term)
        || s.goal.toLowerCase().includes(term)
        || s.email.toLowerCase().includes(term),
      );
    }
    if (filter === 'ativo') arr = arr.filter((s) => s.status === 'ativo');
    if (filter === 'inativo') arr = arr.filter((s) => s.status !== 'ativo');
    arr.sort((a, b) =>
      sort === 'adesao' ? (b.adherence ?? -1) - (a.adherence ?? -1)
        : sort === 'recente' ? b.since.localeCompare(a.since)
          : a.name.localeCompare(b.name, 'pt-BR'));
    return arr;
  }, [students, q, filter, sort]);

  const count = (f: Filter) => students.filter((s) =>
    f === 'todos' ? true : f === 'ativo' ? s.status === 'ativo' : s.status !== 'ativo',
  ).length;
  const toggle = (id: string) => {
    const next = new Set(sel);
    next.has(id) ? next.delete(id) : next.add(id);
    setSel(next);
    haptic.tap();
  };
  const allSelected = list.length > 0 && list.every((s) => sel.has(s.id));

  return (
    <Screen>
      <Row gap={13} style={{ marginTop: 2, alignItems: 'flex-start' }}>
        <View style={{ width: 5, height: 48, borderRadius: R.pill, backgroundColor: C.orange, marginTop: 3 }} />
        <Ionicons name="people" size={27} color={C.tx} style={{ marginTop: 8 }} />
        <View style={{ flex: 1 }}>
          <Text style={T.hero}>Meus Alunos</Text>
          <Text style={[T.small, { marginTop: 2 }]}>Acompanhe seus alunos e gerencie seus treinos.</Text>
        </View>
        <Btn label={width > 460 ? 'Convidar aluno' : 'Convidar'} icon="person-add" size="sm" variant="orange" onPress={() => openModal({ type: 'studentForm' })} />
      </Row>

      <Row gap={9} style={{ marginTop: S.lg, alignItems: 'center' }}>
        <View style={{ flex: 1, minWidth: 140 }}>
          <Ionicons name="search" size={17} color={C.dim} style={{ position: 'absolute', left: 13, top: 13, zIndex: 1 }} />
          <Input value={q} onChangeText={setQ} placeholder="Buscar aluno..." style={{ paddingLeft: 39, borderRadius: R.pill }} />
        </View>
        <View style={{ width: width < 380 ? 110 : 142 }}>
          <Select<Sort>
            value={sort}
            onChange={setSort}
            options={[{ value: 'nome', label: 'Nome A–Z' }, { value: 'adesao', label: 'Maior adesão' }, { value: 'recente', label: 'Mais recentes' }]}
            placeholder="Ordenar"
          />
        </View>
      </Row>

      <Row gap={8} style={{ marginTop: 12 }}>
        {([
          ['todos', 'Todos', count('todos')],
          ['ativo', 'Ativos', count('ativo')],
          ['inativo', 'Inativos', count('inativo')],
        ] as const).map(([key, label, total]) => {
          const active = filter === key;
          return (
            <Pressable
              key={key}
              onPress={() => { setFilter(key); haptic.phase(); }}
              style={{
                flex: 1, minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
                paddingHorizontal: 8, borderRadius: R.pill, borderWidth: 1,
                borderColor: active ? C.orange : C.line2,
                backgroundColor: active ? C.orange : C.s1,
              }}
            >
              {key !== 'todos' && <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: key === 'ativo' ? ACTIVE : C.dim }} />}
              <Text style={{ fontFamily: F.bodyS, fontSize: width < 380 ? 11 : 12.5, color: active ? '#fff' : C.mut }} numberOfLines={1}>
                {label} ({total})
              </Text>
            </Pressable>
          );
        })}
      </Row>

      <Row style={{ justifyContent: 'space-between', marginTop: 14, marginBottom: 8 }}>
        <Text style={[T.label, { color: C.dim }]}>{list.length} aluno(s)</Text>
        {!!list.length && (
          <Pressable onPress={() => setSel(allSelected ? new Set() : new Set(list.map((s) => s.id)))} hitSlop={8}>
            <Text style={{ fontFamily: F.bodyS, color: C.orange, fontSize: 11.5 }}>{allSelected ? 'Desmarcar todos' : 'Selecionar todos'}</Text>
          </Pressable>
        )}
      </Row>

      <View style={{ gap: 10 }}>
        {list.length ? list.map((student) => (
          <StudentCard
            key={student.id}
            student={student}
            workout={workouts.filter((w) => w.studentId === student.id).sort((a, b) => b.updatedAt - a.updatedAt)[0]}
            selected={sel.has(student.id)}
            onToggle={() => toggle(student.id)}
            onDetails={() => openModal({ type: 'studentDetail', id: student.id })}
          />
        )) : (
          <Card>
            <Empty
              icon="search-outline"
              title="Nenhum aluno encontrado"
              body="Ajuste a busca ou os filtros para ver seus alunos."
              action={<Btn label="Limpar filtros" size="sm" onPress={() => { setQ(''); setFilter('todos'); }} />}
            />
          </Card>
        )}
      </View>

      {sel.size > 0 && (
        <Row gap={10} style={{ marginTop: 12, backgroundColor: C.s3, borderWidth: 1, borderColor: alpha(C.orange, 0.35), borderRadius: R.md, padding: 12, flexWrap: 'wrap' }}>
          <Text style={[T.monoB, { color: C.orange }]}>{sel.size} selecionado(s)</Text>
          <Spacer />
          <Btn label="Lembrar" icon="notifications-outline" size="sm" onPress={() => { toast(`Lembrete enviado para ${sel.size} aluno(s) 🔔`); setSel(new Set()); }} />
          <Btn label="Excluir" icon="trash-outline" size="sm" variant="danger" onPress={() => { deleteStudents([...sel]); setSel(new Set()); }} />
          <Btn label="Limpar" size="sm" variant="quiet" onPress={() => setSel(new Set())} />
        </Row>
      )}
    </Screen>
  );
}

function StudentCard({
  student, workout, selected, onToggle, onDetails,
}: {
  student: Student;
  workout?: { title: string; focus: string; updatedAt: number };
  selected: boolean;
  onToggle: () => void;
  onDetails: () => void;
}) {
  const sessions = useApp((state) => state.sessions);
  const { width: screenWidth } = useWindowDimensions();
  const nSessions = sessions.filter((session) => session.studentId === student.id && session.ts >= Date.now() - 30 * 864e5).length;
  const statusColor = student.status === 'ativo' ? ACTIVE : C.dim;
  const adherence = student.adherence ?? 0;

  return (
    <Card style={{ padding: 10, overflow: 'hidden', backgroundColor: C.s1 }}>
      <Row gap={8} style={{ alignItems: 'stretch' }}>
        <Pressable
          onPress={onDetails}
          style={{ width: 62, height: 72, borderRadius: R.md, borderWidth: 1, borderColor: C.line2, padding: 3, justifyContent: 'center', alignItems: 'center' }}
          accessibilityLabel={`Ver perfil de ${student.name}`}
        >
          <Avatar name={student.name} id={student.id} size={52} />
          <Pressable
            onPress={(event) => { event.stopPropagation(); onToggle(); }}
            hitSlop={8}
            style={{ position: 'absolute', top: -1, left: -1, backgroundColor: C.bg, borderRadius: R.pill }}
          >
            <Ionicons name={selected ? 'checkbox' : 'square-outline'} size={17} color={selected ? C.orange : C.dim} />
          </Pressable>
        </Pressable>

        <Pressable onPress={onDetails} style={{ flex: 1, minWidth: 58, justifyContent: 'center' }}>
          <Row gap={6} style={{ alignItems: 'center' }}>
            <Text style={[T.h3, { flexShrink: 1, fontSize: 14 }]} numberOfLines={1}>{student.name}</Text>
            <View style={{ width: 8, height: 8, borderRadius: 5, backgroundColor: statusColor }} />
          </Row>
          <Row gap={5} style={{ marginTop: 5 }}>
            <Ionicons name="calendar-outline" size={12} color={C.mut} />
            <Text style={[T.tiny, { color: C.mut, flex: 1 }]} numberOfLines={1}>Início: {fmtDate(new Date(`${student.since}T00:00:00`).getTime())}</Text>
          </Row>
          <Row gap={5} style={{ marginTop: 3 }}>
            <Ionicons name="barbell-outline" size={12} color={C.mut} />
            <Text style={[T.tiny, { color: C.mut, flex: 1 }]} numberOfLines={1}>Treino: {workout?.title ?? student.goal}</Text>
          </Row>
          <Row gap={7} style={{ marginTop: 6 }}>
            <Text style={[T.tiny, { fontSize: screenWidth < 390 ? 8 : 9, flex: 1 }]} numberOfLines={1}>Progresso do mês · {nSessions} sessões</Text>
            <Text style={{ fontFamily: F.bodyS, fontSize: 11, color: C.tx }}>{student.adherence != null ? `${student.adherence}%` : '—'}</Text>
          </Row>
          <Meter value={adherence} color={C.orange} height={5} />
        </Pressable>

      </Row>
    </Card>
  );
}
