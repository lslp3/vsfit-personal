import React from 'react';
import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { C, S, T, alpha } from '../../theme';
import { useApp, workoutForToday, streakOf } from '../../state/appStore';
import { useExec } from '../../state/execStore';
import { daysAgo, estMinutes, fmtDate, fmtVol, greet, mmss, todayKey, weekday } from '../../domain/library';
import { Avatar, Btn, Card, Chip, Empty, Kicker, Row, Screen, SectionHead, TechBadge } from '../../components/ui';
import { LinearGradient } from '../../components/LinearGradient';
import { openModal } from '../../state/uiStore';
import { WORKOUT_DAYS } from '../../domain/types';

export default function StudentHome() {
  const nav = useNavigation<any>();
  const { students, workouts, sessions, coach, activeStudentId } = useApp();
  const start = useExec((s) => s.start);
  const st = students.find((s) => s.id === activeStudentId) ?? students[0];

  if (!st) return <Screen><Card><Empty icon="person-outline" title="Nenhum aluno nesta conta" body="Peça ao seu personal um convite para começar." /></Card></Screen>;

  const firstName = st.name.trim().split('@')[0].split(/\s+/)[0] || 'Aluno';
  const mine = sessions.filter((s) => s.studentId === st.id);
  const w = workoutForToday(st.id, workouts);
  const workoutDay = w ? WORKOUT_DAYS.find((day) => day.value === w.dayOfWeek) : null;
  const doneToday = mine.some((s) => s.date === todayKey());
  const streak = streakOf(st.id, sessions);
  const techs = w ? [...new Set(w.items.map((i) => i.tech))] : [];
  const doneSet = new Set(mine.map((s) => s.date));

  return (
    <Screen>
      <Kicker>{fmtDate(Date.now())}</Kicker>
      <Row style={{ justifyContent: 'space-between', marginTop: 6, flexWrap: 'wrap', gap: 8 }}>
        <Text style={T.hero}>{greet()}, {firstName} 🔥</Text>
        <Row gap={6}>
          <Ionicons name="flame" size={18} color={C.hot} />
          <Text style={{ fontFamily: 'Sora_700Bold', fontSize: 14, color: C.hot }}>{streak} dia{streak === 1 ? '' : 's'}</Text>
        </Row>
      </Row>

      <Row gap={7} style={{ marginTop: S.lg }}>
        {Array.from({ length: 7 }).map((_, i) => {
          const off = 6 - i;
          const key = daysAgo(off);
          const d = new Date(Date.now() - off * 864e5);
          const done = doneSet.has(key);
          const today = off === 0;
          return (
            <View key={key} style={{
              flex: 1, maxWidth: 62, alignItems: 'center', paddingVertical: 10, borderRadius: 12,
              borderWidth: 1, borderColor: today ? alpha(C.orange, 0.5) : C.line, backgroundColor: C.s1,
            }}>
              <Text style={[T.label, { color: today ? C.orange : C.dim, fontSize: 9.5 }]}>{weekday(d)}</Text>
              <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 8, backgroundColor: done ? C.green : C.s3 }} />
            </View>
          );
        })}
      </Row>

      {w ? (
        <Card accent={C.orange} style={{ marginTop: S.lg, overflow: 'hidden' }}>
          <LinearGradient colors={[alpha(C.orange, 0.12), 'transparent']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 160 }} />
          <Kicker>{doneToday ? 'treino de hoje concluído ✓' : 'seu treino de hoje'}</Kicker>
          <Text style={[T.hero, { fontSize: 24, marginTop: 8 }]}>{w.title}</Text>
          <Row gap={14} style={{ marginTop: 10, flexWrap: 'wrap' }}>
            {workoutDay && <Row gap={6}><Ionicons name="calendar-outline" size={15} color={C.orange} /><Text style={T.small}>{workoutDay.label}</Text></Row>}
            <Row gap={6}><Ionicons name="barbell-outline" size={15} color={C.mut} /><Text style={T.small}>{w.items.length} exercícios</Text></Row>
            <Row gap={6}><Ionicons name="time-outline" size={15} color={C.mut} /><Text style={T.small}>~{estMinutes(w.items)} min</Text></Row>
            <Row gap={6}><Ionicons name="videocam-outline" size={15} color={C.mut} /><Text style={T.small}>vídeo em cada um</Text></Row>
          </Row>
          <Row gap={6} style={{ marginTop: 14, flexWrap: 'wrap' }}>{techs.map((t) => <TechBadge key={t} tech={t} small />)}</Row>
          {!!w.desc && <Text style={[T.small, { marginTop: 14, fontStyle: 'italic' }]}>“{w.desc}” — Coach {coach.name.split(' ')[0]}</Text>}
          <Row gap={10} style={{ marginTop: 18, flexWrap: 'wrap' }}>
            <Btn label={doneToday ? 'Treinar novamente' : 'Iniciar treino guiado'} icon="play" variant="orange" size="lg" onPress={() => start(w, false)} />
            <Btn label="Como funciona" icon="layers-outline" onPress={() => openModal({ type: 'guide' })} />
          </Row>
          {doneToday && <Text style={[T.tiny, { marginTop: 12, color: C.green }]}>✓ Sessão registrada hoje. Descanso também é treino.</Text>}
        </Card>
      ) : (
        <Card style={{ marginTop: S.lg }}>
          <Empty
            icon="sunny-outline"
            title={workouts.some((workout) => workout.studentId === st.id) ? 'Dia de recuperação' : 'Seu personal está montando seu treino'}
            body={workouts.some((workout) => workout.studentId === st.id)
              ? 'Hoje não há treino programado. Aproveite para descansar e volte no seu próximo dia de treino.'
              : 'Assim que ele publicar, aparece aqui com execução guiada e vídeo.'}
          />
        </Card>
      )}

      <SectionHead title="Últimas sessões" right={<Btn label="Ver todas" icon="chevron-forward" size="sm" variant="quiet" onPress={() => nav.navigate('History')} />} />
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {mine.length ? mine.slice(0, 3).map((s) => (
          <Row key={s.id} gap={12} style={{ padding: 13, borderBottomWidth: 1, borderBottomColor: C.line }}>
            <Text style={[T.mono, { color: C.dim, width: 52 }]}>{fmtDate(s.ts).split(', ')[1]}</Text>
            <View style={{ flex: 1 }}>
              <Text style={[T.h3, { fontSize: 13.5 }]} numberOfLines={1}>{s.title}</Text>
              <Text style={[T.tiny, { marginTop: 1 }]}>{mmss(s.duration)} · {fmtVol(s.volume)} kg de volume</Text>
            </View>
            <Chip label={s.partial ? 'Parcial' : 'Completo'} color={s.partial ? C.amber : C.green} filled />
          </Row>
        )) : <Empty icon="time-outline" title="Sua primeira sessão aparece aqui" />}
      </Card>

      <SectionHead title="Meu personal" />
      <Card>
        <Row gap={12}>
          <Avatar name={coach.name} id="coach" size={46} />
          <View style={{ flex: 1 }}>
            <Text style={T.h3}>{coach.name}</Text>
            <Text style={[T.tiny, { marginTop: 2 }]}>{coach.cref} · responde em ~2h</Text>
          </View>
        </Row>
        <Text style={[T.small, { marginTop: 14 }]}>Dúvida sobre uma técnica ou carga? Manda direto — ele acompanha cada série sua.</Text>
        <Btn label="Enviar mensagem" icon="chatbubble-outline" full style={{ marginTop: 14 }} onPress={() => nav.navigate('Messages')} />
      </Card>
    </Screen>
  );
}