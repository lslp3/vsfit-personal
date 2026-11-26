import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { C, S, T, alpha } from '../../theme';
import { useApp, last7, workoutsOf, sessionsOf } from '../../state/appStore';
import { fmtDate, fmtVol, greet, mmss, timeAgo, todayKey } from '../../domain/library';
import { WORKOUT_DAYS } from '../../domain/types';
import { Avatar, Btn, Card, Chip, Kicker, Row, Screen, SectionHead, Stat, Empty } from '../../components/ui';
import { WeekBars, TechDonut } from '../../components/charts';
import { openModal } from '../../state/uiStore';

export default function Dashboard() {
  const nav = useNavigation<any>();
  const { coach, students, workouts, sessions, messages } = useApp();
  const active = students.filter((s) => s.status === 'ativo').length;
  const week = last7(sessions);
  const wk = week.reduce((a, x) => a + x.n, 0);
  const withAdh = students.filter((s) => s.adherence != null);
  const adh = withAdh.length ? Math.round(withAdh.reduce((a, s) => a + (s.adherence ?? 0), 0) / withAdh.length) : 0;

  const todayDay = WORKOUT_DAYS[(new Date().getDay() + 6) % 7];
  const agenda = students.filter((s) => s.status === 'ativo').flatMap((s) => {
    const w = workoutsOf(s.id).find((workout) => workout.dayOfWeek === todayDay.value);
    return w ? [{ s, w, done: sessions.some((x) => x.studentId === s.id && x.workoutId === w.id && x.date === todayKey()) }] : [];
  });

  const feed = [
    ...sessions.slice(0, 5).map((s) => ({
      ts: s.ts, icon: 'checkmark-circle' as const, color: C.green,
      text: `${students.find((x) => x.id === s.studentId)?.name ?? 'Aluno'} concluiu ${s.title}`,
    })),
    ...messages.map((m) => ({ ts: m.ts, icon: 'chatbubble-ellipses' as const, color: C.blue, text: `${m.from}: “${m.text.slice(0, 62)}${m.text.length > 62 ? '…' : ''}”` })),
  ].sort((a, b) => b.ts - a.ts).slice(0, 5);

  return (
    <Screen>
      <Kicker>{fmtDate(Date.now())} · painel do personal</Kicker>
      <Text style={[T.hero, { marginTop: 6 }]}>{greet()}, {coach.name.split(' ')[0]} 👊</Text>
      <Text style={[T.small, { marginTop: 4 }]}>
        Cada exercício tem vídeo de execução na tela do aluno — com tempo, fase e técnica sincronizados.
      </Text>

      <Row gap={10} style={{ marginTop: S.lg, flexWrap: 'wrap' }}>
        <Btn label="Novo treino" icon="add" variant="orange" onPress={() => nav.navigate('Builder', {})} />
        <Btn label="Convidar aluno" icon="person-add-outline" onPress={() => openModal({ type: 'studentForm' })} />
        <Btn label="Guia de técnicas" icon="layers-outline" variant="quiet" onPress={() => openModal({ type: 'guide' })} />
      </Row>

      <Row gap={12} style={{ marginTop: S.xl, flexWrap: 'wrap' }}>
        <Stat label="Alunos ativos" value={active} icon="people-outline" color={C.volt} hint={`${students.filter((s) => s.status === 'pendente').length} convite(s) pendente(s)`} />
        <Stat label="Treinos montados" value={workouts.length} icon="barbell-outline" color={C.orange} hint="com vídeo por exercício" />
        <Stat label="Sessões · 7 dias" value={wk} icon="calendar-outline" color={C.blue} hint="todos os alunos" />
        <Stat label="Adesão média" value={`${adh}%`} icon="locate-outline" color={C.magenta} hint="últimos 30 dias" />
      </Row>

      <SectionHead title="Frequência da semana" right={<Chip label={`${wk} sessões`} color={C.green} filled />} />
      <Card><WeekBars data={week} /></Card>

      <SectionHead title="Técnicas nos treinos" />
      <Card><TechDonut workouts={workouts} /></Card>

      <SectionHead title={`Treinos de hoje · ${todayDay.label}`} right={<Btn label="Ver alunos" icon="chevron-forward" size="sm" variant="quiet" onPress={() => nav.navigate('Students')} />} />
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {agenda.length ? agenda.map(({ s, w, done }) => (
          <Pressable key={s.id} onPress={() => openModal({ type: 'studentDetail', id: s.id })}>
            <Row gap={12} style={{ padding: 13, borderBottomWidth: 1, borderBottomColor: C.line }}>
              <Text style={[T.mono, { color: C.dim, width: 44 }]}>Hoje</Text>
              <Avatar name={s.name} id={s.id} size={34} />
              <View style={{ flex: 1 }}>
                <Text style={[T.h3, { fontSize: 13.5 }]}>{s.name}</Text>
                <Text style={[T.tiny, { marginTop: 1 }]} numberOfLines={1}>{w?.title ?? 'Sem treino ainda'}</Text>
              </View>
              <Chip label={done ? 'Concluído ✓' : 'Pendente'} color={done ? C.green : C.amber} filled />
            </Row>
          </Pressable>
        )) : <Empty icon="calendar-outline" title="Nenhum treino programado para hoje" body="Atribua um dia da semana aos treinos para montar a agenda." action={<Btn label="Ver treinos" icon="barbell-outline" variant="orange" style={{ alignSelf: 'center' }} onPress={() => nav.navigate('Workouts')} />} />}
      </Card>

      <SectionHead title="Atividade recente" />
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {feed.length ? feed.map((f, i) => (
          <Row key={i} gap={11} style={{ padding: 12, borderBottomWidth: i === feed.length - 1 ? 0 : 1, borderBottomColor: C.line, alignItems: 'flex-start' }}>
            <View style={{ width: 28, height: 28, borderRadius: 9, backgroundColor: alpha(f.color, 0.14), alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={f.icon} size={14} color={f.color} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[T.body, { fontSize: 13 }]}>{f.text}</Text>
              <Text style={[T.label, { marginTop: 3, fontSize: 9.5 }]}>{timeAgo(f.ts)}</Text>
            </View>
          </Row>
        )) : <Empty icon="pulse-outline" title="Sem atividade ainda" />}
      </Card>
    </Screen>
  );
}