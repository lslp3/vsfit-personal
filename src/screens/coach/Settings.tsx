import React from 'react';
import { View, Text } from 'react-native';
import { C, T } from '../../theme';
import { useApp } from '../../state/appStore';
import { DATA_MODE } from '../../data/client';
import { Btn, Card, Field, Input, Kicker, Row, Screen, SectionHead, Toggle } from '../../components/ui';
import { openModal, toast } from '../../state/uiStore';
import { Ionicons } from '@expo/vector-icons';
import { signOut } from '../../data/auth';

export default function Settings() {
  const { coach, students, settings, updateSettings, updateCoach } = useApp();
  const [name, setName] = React.useState(coach.name);
  const [email, setEmail] = React.useState(coach.email);
  const [cref, setCref] = React.useState(coach.cref);

  const doLogout = async () => {
    try { 
      await signOut(); 
      toast('Desconectado com sucesso.', 'ok');
    } catch (e: any) {
      toast(e.message || 'Erro ao sair.', 'err');
    }
  };

  return (
    <Screen>
      <Kicker>conta & preferências</Kicker>
      <Text style={[T.hero, { marginTop: 6 }]}>Ajustes</Text>
      <Text style={[T.small, { marginTop: 4 }]}>
        {DATA_MODE === 'supabase' ? 'Conectado ao seu Supabase.' : 'Modo demonstração — dados locais já populados. Configure o .env para usar Supabase.'}
      </Text>

      <SectionHead title="Perfil do personal" />
      <Card style={{ gap: 12 }}>
        <Field label="Nome"><Input value={name} onChangeText={setName} /></Field>
        <Field label="E-mail"><Input value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" /></Field>
        <Field label="CREF"><Input value={cref} onChangeText={setCref} /></Field>
        <Btn label="Salvar perfil" icon="checkmark" size="sm" onPress={() => { updateCoach({ name, email, cref }); toast('Perfil atualizado.', 'ok'); }} />
        {DATA_MODE === 'supabase' && (
          <Btn label="Sair da conta" icon="log-out-outline" variant="danger" style={{ marginTop: 4 }} onPress={doLogout} />
        )}
      </Card>

      <SectionHead title="Assinatura" />
      <Card accent={C.orange}>
        <Row gap={11}>
          <Ionicons name="ribbon" size={22} color={C.orange} />
          <View style={{ flex: 1 }}>
            <Text style={T.h2}>
              <Text style={{ color: C.orange }}>VSFIT</Text>
              <Text style={{ color: C.tx }}> Personal</Text>
            </Text>
            <Text style={[T.small, { fontSize: 12 }]}>Planos e cobrança ainda estão em configuração.</Text>
          </View>
          <Text style={[T.label, { color: C.amber }]}>PENDENTE</Text>
        </Row>
        <Text style={[T.small, { marginTop: 12 }]}>
          Nenhuma cobrança está ativa. Provedor, preços, planos e limites serão definidos antes de habilitar assinaturas.
        </Text>
        <Btn label="Ver status da configuração" icon="information-circle-outline" variant="quiet" style={{ marginTop: 8 }} onPress={() => openModal({ type: 'plans' })} />
      </Card>

      <SectionHead title="Execução" />
      <View style={{ gap: 9 }}>
        <Toggle label="Sons e bipes do timer" icon="volume-high-outline" value={settings.sound} onChange={(v) => updateSettings({ sound: v })} />
        <Toggle label="Vibração ao trocar de fase" icon="phone-portrait-outline" value={settings.haptics} onChange={(v) => updateSettings({ haptics: v })} />
        <Toggle label="Auto-avançar ao fim dos timers" icon="play-forward-outline" value={settings.autoflow} onChange={(v) => updateSettings({ autoflow: v })} />
        <Toggle label="Manter tela acesa durante o treino" icon="sunny-outline" value={settings.keepAwake} onChange={(v) => updateSettings({ keepAwake: v })} />
      </View>
      <Text style={[T.tiny, { marginTop: 10 }]}>Valem para a sua prévia e para a tela do aluno. O aluno também controla isso dentro do treino.</Text>
    </Screen>
  );
}
