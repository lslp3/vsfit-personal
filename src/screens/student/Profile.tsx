import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Avatar, Btn, Card, Chip, Kicker, Row, Screen, SectionHead } from '../../components/ui';
import { LinearGradient } from '../../components/LinearGradient';
import { signOut } from '../../data/auth';
import { Student } from '../../domain/types';
import { C, F, R, S, T, alpha } from '../../theme';
import { useApp } from '../../state/appStore';
import { toast } from '../../state/uiStore';

function InfoRow({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }) {
  return (
    <Row gap={12} style={{ paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: C.line }}>
      <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(C.orange, 0.1) }}>
        <Ionicons name={icon} size={17} color={C.orange} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={T.tiny}>{label}</Text>
        <Text style={[T.body, { fontFamily: F.bodyS, marginTop: 2 }]} numberOfLines={2}>{value}</Text>
      </View>
    </Row>
  );
}

function Stat({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }) {
  return (
    <View style={{ flex: 1, minWidth: 90, borderRadius: R.md, padding: 14, backgroundColor: C.s2, borderWidth: 1, borderColor: C.line }}>
      <Ionicons name={icon} size={17} color={C.orange} />
      <Text style={[T.h1, { fontSize: 22, marginTop: 10 }]}>{value}</Text>
      <Text style={[T.tiny, { marginTop: 3 }]}>{label}</Text>
    </View>
  );
}

export default function StudentProfile() {
  const { students, sessions, workouts, activeStudentId } = useApp();
  const [loggingOut, setLoggingOut] = React.useState(false);
  const student = students.find((s) => s.id === activeStudentId) ?? students[0];
  const mySessions = student ? sessions.filter((session) => session.studentId === student.id) : [];
  const myWorkouts = student ? workouts.filter((workout) => workout.studentId === student.id) : [];

  const logout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await signOut();
      toast('Você saiu da sua conta.', 'ok');
    } catch (error: any) {
      toast(error.message || 'Não foi possível sair da conta.', 'err');
    } finally {
      setLoggingOut(false);
    }
  };

  if (!student) {
    return (
      <Screen>
        <Kicker>minha conta</Kicker>
        <Text style={[T.hero, { marginTop: 6 }]}>Perfil</Text>
        <Card style={{ marginTop: S.lg }}>
          <Text style={T.body}>Não encontramos os dados do seu perfil. Saia e entre novamente ou peça ajuda ao seu personal.</Text>
          <Btn label={loggingOut ? 'Saindo...' : 'Sair da conta'} icon="log-out-outline" variant="danger" style={{ marginTop: 16 }} onPress={() => void logout()} disabled={loggingOut} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <Kicker>seu espaço</Kicker>
      <Text style={[T.hero, { marginTop: 6 }]}>Meu perfil</Text>
      <Text style={[T.small, { marginTop: 4 }]}>Acompanhe seus dados e sua evolução.</Text>

      <Card accent={C.orange} style={{ marginTop: S.lg, padding: 0, overflow: 'hidden' }}>
        <LinearGradient
          colors={[alpha(C.orange, 0.22), alpha(C.s1, 0.2), 'transparent']}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 180 }}
        />
        <View style={{ padding: 20 }}>
          <Row gap={15} style={{ alignItems: 'center' }}>
            <Avatar name={student.name} id={student.id} size={68} />
            <View style={{ flex: 1 }}>
              <Text style={[T.h1, { fontSize: 21 }]} numberOfLines={2}>{student.name}</Text>
              <Text style={[T.small, { marginTop: 4 }]} numberOfLines={1}>{student.email || 'E-mail não informado'}</Text>
              <View style={{ alignSelf: 'flex-start', marginTop: 10 }}>
                <Chip label={student.status === 'ativo' ? 'Aluno ativo' : student.status} color={student.status === 'ativo' ? C.green : C.amber} filled />
              </View>
            </View>
          </Row>
          <Row gap={10} style={{ marginTop: 20, flexWrap: 'wrap' }}>
            <Stat icon="barbell-outline" label="Treinos" value={String(myWorkouts.length)} />
            <Stat icon="checkmark-done-outline" label="Sessões feitas" value={String(mySessions.length)} />
          </Row>
        </View>
      </Card>

      <SectionHead title="Dados pessoais" />
      <Card style={{ paddingTop: 2, paddingBottom: 2 }}>
        <InfoRow icon="fitness-outline" label="Objetivo" value={student.goal || 'Não informado'} />
        <InfoRow icon="calendar-outline" label="Aluno desde" value={formatSince(student)} />
        <InfoRow icon="person-outline" label="Personal" value="Seu personal" />
      </Card>

      <Card style={{ marginTop: S.lg, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(C.orange, 0.1) }}>
          <Ionicons name="shield-checkmark-outline" size={20} color={C.orange} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={T.h3}>Sua jornada, no seu ritmo</Text>
          <Text style={[T.tiny, { marginTop: 3 }]}>Seus treinos e histórico ficam disponíveis nesta conta.</Text>
        </View>
      </Card>

      <SectionHead title="Sessão" />
      <Card style={{ borderColor: alpha(C.red, 0.25) }}>
        <Text style={T.body}>Pronto por hoje? Você pode sair da sua conta com segurança.</Text>
        <Btn label={loggingOut ? 'Saindo...' : 'Sair da conta'} icon="log-out-outline" variant="danger" full style={{ marginTop: 14 }} onPress={() => void logout()} disabled={loggingOut} />
      </Card>
    </Screen>
  );
}

function formatSince(student: Student) {
  if (!student.since) return 'Não informado';
  const date = new Date(`${student.since}T00:00:00`);
  if (Number.isNaN(date.getTime())) return 'Não informado';
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
}
