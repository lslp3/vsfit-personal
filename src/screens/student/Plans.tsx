import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C, S, T } from '../../theme';
import { useApp } from '../../state/appStore';
import { useExec } from '../../state/execStore';
import { estMinutes, exById, flowText } from '../../domain/library';
import { Btn, Card, Chip, Empty, IconBtn, Kicker, Row, Screen, TechBadge } from '../../components/ui';
import { openModal } from '../../state/uiStore';
import { WORKOUT_DAYS } from '../../domain/types';

export default function Plans() {
  const { students, workouts, activeStudentId } = useApp();
  const start = useExec((s) => s.start);
  const st = students.find((s) => s.id === activeStudentId) ?? students[0];
  const mine = workouts.filter((w) => w.studentId === st?.id);
  const [open, setOpen] = React.useState<Set<string>>(new Set());

  const toggle = (id: string) => {
    const n = new Set(open);
    n.has(id) ? n.delete(id) : n.add(id);
    setOpen(n);
  };

  return (
    <Screen>
      <Kicker>programa de {st?.name.split(' ')[0] ?? 'aluno'}</Kicker>
      <Row style={{ justifyContent: 'space-between', marginTop: 6, flexWrap: 'wrap', gap: 8 }}>
        <Text style={T.hero}>Meus treinos</Text>
        <Btn label="Técnicas" icon="layers-outline" size="sm" variant="quiet" onPress={() => openModal({ type: 'guide' })} />
      </Row>
      <Text style={[T.small, { marginTop: 4 }]}>Toque no ícone de vídeo para ver a execução de cada exercício antes de começar.</Text>

      <View style={{ marginTop: S.lg, gap: 12 }}>
        {mine.length ? mine.map((w) => {
          const isOpen = open.has(w.id);
          const techs = [...new Set(w.items.map((i) => i.tech))];
          const day = WORKOUT_DAYS.find((item) => item.value === w.dayOfWeek);
          return (
            <Card key={w.id}>
              <Row gap={10} style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <View style={{ flex: 1, minWidth: 190 }}>
                  <Kicker>{w.focus}</Kicker>
                  <Text style={[T.h2, { marginTop: 3 }]}>{w.title}</Text>
                  <Row gap={12} style={{ marginTop: 8 }}>
                    <Row gap={5}><Ionicons name="calendar-outline" size={14} color={C.orange} /><Text style={T.small}>{day?.label ?? 'Dia não definido'}</Text></Row>
                    <Row gap={5}><Ionicons name="barbell-outline" size={14} color={C.mut} /><Text style={T.small}>{w.items.length}</Text></Row>
                    <Row gap={5}><Ionicons name="time-outline" size={14} color={C.mut} /><Text style={T.small}>~{estMinutes(w.items)} min</Text></Row>
                  </Row>
                  <Row gap={6} style={{ marginTop: 10, flexWrap: 'wrap' }}>{techs.map((t) => <TechBadge key={t} tech={t} small />)}</Row>
                </View>
                <Btn label="Iniciar" icon="play" variant="orange" onPress={() => start(w, false)} />
              </Row>

              <Pressable onPress={() => toggle(w.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 10 }}>
                <Text style={{ fontFamily: 'Inter_600SemiBold', fontSize: 12.5, color: C.mut }}>
                  {isOpen ? 'Ocultar exercícios' : 'Ver exercícios'}
                </Text>
                <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={15} color={C.mut} />
              </Pressable>

              {isOpen && w.items.map((it, ix) => {
                const ex = exById(it.exId);
                return (
                  <Row key={it.eid} gap={10} style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.line }}>
                    <Text style={[T.label, { width: 20, fontSize: 9.5 }]}>{String(ix + 1).padStart(2, '0')}</Text>
                    <View style={{ flex: 1, minWidth: 100 }}>
                      <Text style={[T.h3, { fontSize: 13 }]} numberOfLines={2}>
                        {ex.name}
                        {it.tech === 'bi' && <Text style={{ color: C.magenta }}> + {exById(it.partnerId).name}</Text>}
                      </Text>
                      <Text style={[T.tiny, { marginTop: 2 }]}>{flowText(it)}</Text>
                    </View>
                    <IconBtn name="videocam-outline" size={30} onPress={() => openModal({ type: 'demo', exId: it.exId, workoutId: w.id, itemIndex: ix })} />
                    <TechBadge tech={it.tech} small />
                  </Row>
                );
              })}
            </Card>
          );
        }) : <Card><Empty title="Nenhum treino atribuído ainda" body="Seu personal está preparando seu programa." /></Card>}
      </View>
    </Screen>
  );
}