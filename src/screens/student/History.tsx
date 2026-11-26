import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C, S, T } from '../../theme';
import { useApp } from '../../state/appStore';
import { fmtVol, mmss, monthShort } from '../../domain/library';
import { Card, Chip, Empty, Kicker, Row, Screen, Stat } from '../../components/ui';
import { openModal } from '../../state/uiStore';

export default function History() {
  const { students, sessions, activeStudentId } = useApp();
  const st = students.find((s) => s.id === activeStudentId) ?? students[0];
  const mine = sessions.filter((s) => s.studentId === st?.id);
  const totV = mine.reduce((a, s) => a + s.volume, 0);
  const totT = mine.reduce((a, s) => a + s.duration, 0);

  return (
    <Screen>
      <Kicker>linha do tempo</Kicker>
      <Text style={[T.hero, { marginTop: 6 }]}>Histórico</Text>
      <Text style={[T.small, { marginTop: 4 }]}>Cada sessão registrada com séries, cargas e técnicas executadas.</Text>

      <Row gap={12} style={{ marginTop: S.lg, flexWrap: 'wrap' }}>
        <Stat label="Sessões" value={mine.length} icon="barbell-outline" color={C.orange} />
        <Stat label="Volume total" value={`${fmtVol(totV)} kg`} icon="trending-up-outline" color={C.green} />
        <Stat label="Tempo treinando" value={`${Math.round(totT / 60)} min`} icon="time-outline" color={C.blue} />
      </Row>

      <Card style={{ padding: 0, overflow: 'hidden', marginTop: S.lg }}>
        {mine.length ? mine.map((s) => {
          const d = new Date(s.ts);
          return (
            <Pressable key={s.id} onPress={() => openModal({ type: 'session', id: s.id })} style={({ pressed }) => [{ backgroundColor: pressed ? C.s2 : 'transparent' }]}>
              <Row gap={14} style={{ padding: 14, borderBottomWidth: 1, borderBottomColor: C.line }}>
                <View style={{ width: 46, alignItems: 'center' }}>
                  <Text style={{ fontFamily: 'Sora_800ExtraBold', fontSize: 19, color: C.tx }}>{d.getDate()}</Text>
                  <Text style={[T.label, { fontSize: 9 }]}>{monthShort(d)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[T.h3, { fontSize: 14 }]} numberOfLines={1}>{s.title}</Text>
                  <Text style={[T.tiny, { marginTop: 2 }]}>{mmss(s.duration)} · {s.sets} séries · {fmtVol(s.volume)} kg · RPE {s.rpeAvg ?? '—'}</Text>
                </View>
                <Chip label={s.partial ? 'Parcial' : 'Completo'} color={s.partial ? C.amber : C.green} filled />
                <Ionicons name="chevron-forward" size={16} color={C.dim} />
              </Row>
            </Pressable>
          );
        }) : <Empty icon="time-outline" title="Nada por aqui ainda" body="Complete seu primeiro treino guiado." />}
      </Card>
    </Screen>
  );
}