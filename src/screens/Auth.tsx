import React from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Logo from '../components/Logo';
import { C, F, S, T } from '../theme';
import { Btn, Card, Field, Input, Kicker, Row } from '../components/ui';
import { signUp, signIn, acceptStudentInvite, requestPasswordReset, getAuthErrorMessage } from '../data/auth';
import { useApp } from '../state/appStore';
import Legal from './Legal';
import { LegalDocumentKey } from '../legal/documents';

export default function Auth({
  onAuthed,
  initialMode = 'login',
}: {
  onAuthed: (user: any) => void;
  initialMode?: 'login' | 'reset';
}) {
  const [mode, setMode] = React.useState<'login' | 'signup' | 'invite' | 'reset'>(initialMode);
  const [legalDoc, setLegalDoc] = React.useState<LegalDocumentKey | null>(null);
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [name, setName] = React.useState('');
  const [inviteCode, setInviteCode] = React.useState('');
  const [legalAccepted, setLegalAccepted] = React.useState(false);
  const [healthDataConsent, setHealthDataConsent] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [notice, setNotice] = React.useState<{ text: string; error?: boolean } | null>(null);

  const submit = async () => {
    if (!email.trim()) { setNotice({ text: 'Informe seu e-mail.', error: true }); return; }
    if (mode === 'reset') {
      setNotice(null);
      setLoading(true);
      try {
        await requestPasswordReset(email);
        setNotice({ text: 'Se houver uma conta com este e-mail, você receberá um link para redefinir a senha.' });
        return;
      } catch (e: unknown) {
        setNotice({
          text: getAuthErrorMessage(e, 'Não foi possível solicitar a redefinição. Verifique sua conexão e tente novamente.'),
          error: true,
        });
        return;
      } finally {
        setLoading(false);
      }
    }
    if (!password.trim()) { setNotice({ text: 'Preencha sua senha.', error: true }); return; }
    if ((mode === 'signup' || mode === 'invite') && !legalAccepted) {
      setNotice({ text: 'Leia e aceite os Termos de Uso e a Política de Privacidade para continuar.', error: true });
      return;
    }
    if (mode === 'invite' && !healthDataConsent) {
      setNotice({ text: 'É necessário autorizar o uso dos dados de treino e saúde para o acompanhamento.', error: true });
      return;
    }
    if (mode === 'invite' && !inviteCode.trim()) { setNotice({ text: 'Informe o código de convite.', error: true }); return; }
    if (mode === 'signup' && !name.trim()) { setNotice({ text: 'Informe o nome.', error: true }); return; }
    setNotice(null);
    setLoading(true);
    try {
      if (mode === 'signup') {
        await signUp(email, password, name, 'coach', new Date().toISOString());
        try {
          const user = await signIn(email, password);
          await useApp.getState().bootstrap();
          const appError = useApp.getState().error;
          if (appError) throw new Error(appError);
          onAuthed(user);
        } catch {
          setNotice({ text: 'Conta criada! Confirme seu e-mail e entre para escolher seu plano.' });
          setMode('login');
        }
      } else if (mode === 'invite') {
        const result = await acceptStudentInvite(email, password, name, inviteCode, new Date().toISOString());
        if (result.needsEmailConfirmation) {
          setNotice({ text: 'Conta criada e convite vinculado. Confirme o e-mail antes de entrar.' });
          setMode('login');
          return;
        }
        await useApp.getState().bootstrap();
        const appError = useApp.getState().error;
        if (appError) throw new Error(appError);
        onAuthed(result.user);
      } else {
        const user = await signIn(email, password);
        await useApp.getState().bootstrap();
        const appError = useApp.getState().error;
        if (appError) throw new Error(appError);
        onAuthed(user);
      }
    } catch (e: any) {
      setNotice({ text: e.message || 'Erro ao autenticar.', error: true });
    } finally {
      setLoading(false);
    }
  };

  if (legalDoc) {
    return <Legal documentKey={legalDoc} onBack={() => setLegalDoc(null)} />;
  }

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.logo}>
        <Logo size={200} />
        <Text style={styles.word}>
          <Text style={{ color: C.orange }}>VSFIT</Text>
          <Text style={{ color: C.tx }}> Personal</Text>
        </Text>
        <Text style={styles.tag}>TREINOS QUE GUIAM DE VERDADE</Text>
      </View>

      <Card style={styles.card}>
        <Kicker>{mode === 'login' ? 'entrar' : mode === 'signup' ? 'criar conta' : mode === 'reset' ? 'recuperar acesso' : 'aceitar convite'}</Kicker>
        <Text style={[T.hero, { marginTop: 6, fontSize: 22 }]}>
          {mode === 'login' ? 'Bem-vindo de volta' : mode === 'signup' ? 'Criar conta do personal' : mode === 'reset' ? 'Esqueceu a senha?' : 'Aceitar convite'}
        </Text>
        {mode === 'signup' && (
          <Text style={[T.small, { marginTop: 8 }]}>
            Alunos: aceitem o convite do personal uma vez. Depois, entrem com e-mail e senha nesta tela.
          </Text>
        )}
        {mode === 'invite' && (
          <Text style={[T.small, { marginTop: 8, color: C.orange }]}>
            Informe o código e suas credenciais. Para criar uma conta nova, preencha também seu nome; se já tem conta, deixe o nome vazio.
          </Text>
        )}

        <View style={{ gap: 12, marginTop: 20 }}>
          {mode === 'signup' || mode === 'invite' ? (
            <Field label={mode === 'invite' ? 'Nome (para criar uma conta nova)' : 'Nome completo'}>
              <Input value={name} onChangeText={setName} placeholder="Seu nome" />
            </Field>
          ) : null}
          {mode === 'invite' && (
            <Field label="Código de convite">
              <Input value={inviteCode} onChangeText={setInviteCode} placeholder="Ex.: MAR-8F3K" autoCapitalize="characters" />
            </Field>
          )}
          <Field label="E-mail"><Input value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="Exemplo@email.com" /></Field>
          {mode !== 'reset' && <Field label="Senha"><Input value={password} onChangeText={setPassword} secureTextEntry placeholder="••••••••" /></Field>}
        </View>

        {(mode === 'signup' || mode === 'invite') && (
          <View style={{ gap: 12, marginTop: 16 }}>
            <ConsentRow
              checked={legalAccepted}
              onPress={() => setLegalAccepted(!legalAccepted)}
              label="Li e aceito os documentos legais abaixo."
            />
            <Text style={[T.tiny, { marginLeft: 28, marginTop: -7 }]}>
              <Text onPress={() => setLegalDoc('terms')} style={{ color: C.orange, textDecorationLine: 'underline' }}>Termos de Uso</Text>
              <Text style={{ color: C.mut }}> · </Text>
              <Text onPress={() => setLegalDoc('privacy')} style={{ color: C.orange, textDecorationLine: 'underline' }}>Política de Privacidade</Text>
            </Text>
            {mode === 'invite' && (
              <ConsentRow
                checked={healthDataConsent}
                onPress={() => setHealthDataConsent(!healthDataConsent)}
                label="Autorizo o tratamento dos meus dados de treino e saúde necessários ao acompanhamento pelo personal."
              />
            )}
          </View>
        )}

        {notice && (
          <Text style={[T.small, { color: notice.error ? C.red : C.green, marginTop: 14 }]}>
            {notice.text}
          </Text>
        )}
        <Btn label={loading ? 'Aguarde...' : mode === 'login' ? 'Entrar' : mode === 'signup' ? 'Criar conta' : mode === 'reset' ? 'Enviar link de recuperação' : 'Aceitar convite e entrar'}
          icon={mode === 'login' ? 'log-in' : mode === 'signup' ? 'person-add' : mode === 'reset' ? 'mail-outline' : 'ticket'}
          disabled={loading} variant="orange" style={{ marginTop: 20, alignSelf: 'stretch' }} onPress={submit} />

        {mode === 'login' && (
          <Text onPress={() => { setNotice(null); setMode('reset'); }} style={{ color: C.orange, fontFamily: F.bodyS, fontSize: 12, textAlign: 'center', marginTop: 13, textDecorationLine: 'underline' }}>
            Esqueci minha senha
          </Text>
        )}
        <Row gap={10} style={{ marginTop: 16, justifyContent: 'center', flexWrap: 'wrap' }}>
        {mode === 'reset' ? (
          <Text onPress={() => { setNotice(null); setMode('login'); }} style={{ color: C.orange, fontFamily: F.bodyS, fontSize: 12, textDecorationLine: 'underline' }}>
            Voltar ao login
          </Text>
        ) : (
          <>
            <Text style={[T.small, { fontSize: 12 }]}>
              {mode === 'login' ? 'Sem conta?' : 'Já tem conta?'}
            </Text>
            <Text onPress={() => { setNotice(null); setMode(mode === 'login' ? 'signup' : 'login'); }} style={{ color: C.orange, fontFamily: F.bodyS, fontSize: 12, textDecorationLine: 'underline' }}>
              {mode === 'login' ? 'Criar conta do personal' : 'Fazer login'}
              </Text>
            </>
          )}
        {mode !== 'invite' && mode !== 'reset' && (
          <>
            <Text style={[T.small, { fontSize: 12 }]}>·</Text>
            <Text onPress={() => { setNotice(null); setMode('invite'); }} style={{ color: C.orange, fontFamily: F.bodyS, fontSize: 12, textDecorationLine: 'underline' }}>
              Tenho um convite
            </Text>
          </>
        )}
          {mode === 'invite' && (
            <>
              <Text style={[T.small, { fontSize: 12 }]}>·</Text>
              <Text onPress={() => { setNotice(null); setMode('login'); }} style={{ color: C.orange, fontFamily: F.bodyS, fontSize: 12, textDecorationLine: 'underline' }}>
                Voltar ao login
              </Text>
            </>
          )}
        </Row>
      </Card>

      <Text style={[T.tiny, { textAlign: 'center', marginTop: 20 }]}>
        Consulte os <Text onPress={() => setLegalDoc('terms')} style={{ color: C.orange, textDecorationLine: 'underline' }}>Termos de Uso</Text> e a <Text onPress={() => setLegalDoc('privacy')} style={{ color: C.orange, textDecorationLine: 'underline' }}>Política de Privacidade</Text>.
      </Text>
    </ScrollView>
  );
}

function ConsentRow({ checked, onPress, label }: { checked: boolean; onPress: () => void; label: React.ReactNode }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 9 }}
    >
      <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={19} color={checked ? C.orange : C.dim} />
      <Text style={[T.small, { flex: 1, fontSize: 11.5 }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: C.bg, padding: S.lg, paddingVertical: 24, alignItems: 'center', justifyContent: 'center' },
  logo: { alignItems: 'center', marginBottom: 24 },
  mark: { width: 56, height: 56, borderRadius: 16, backgroundColor: C.orange, alignItems: 'center', justifyContent: 'center' },
  word: { fontFamily: F.dispX, fontSize: 28, color: C.tx, letterSpacing: 3, marginTop: 6 },
  tag: { fontFamily: F.monoB, fontSize: 9.5, color: C.orange, letterSpacing: 2.4, marginTop: 6 },
  card: { width: '100%', maxWidth: 420 },
});