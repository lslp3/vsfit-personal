import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { C, F, S, T } from '../theme';
import { Btn, Card, Field, Input, Kicker } from '../components/ui';
import { signOut, updatePassword } from '../data/auth';

export default function PasswordRecovery({
  onComplete,
  initialError,
}: {
  onComplete: () => void;
  initialError?: string | null;
}) {
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [updated, setUpdated] = React.useState(false);
  const [notice, setNotice] = React.useState(initialError ?? '');

  const finish = async () => {
    setLoading(true);
    try {
      await signOut();
      onComplete();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Não foi possível encerrar a sessão. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  const submit = async () => {
    if (password.length < 8) {
      setNotice('A nova senha precisa ter pelo menos 8 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setNotice('As senhas não coincidem.');
      return;
    }
    setLoading(true);
    setNotice('');
    try {
      await updatePassword(password);
      setUpdated(true);
      setNotice('Senha atualizada. Entre novamente com a nova senha.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Não foi possível atualizar a senha.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Card style={styles.card}>
        <Kicker>recuperar acesso</Kicker>
        <Text style={[T.hero, { marginTop: 7, fontSize: 23 }]}>
          {updated ? 'Tudo certo!' : 'Criar nova senha'}
        </Text>
        {!updated && (
          <Text style={[T.small, { marginTop: 8 }]}>
            Escolha uma senha com pelo menos 8 caracteres para proteger sua conta.
          </Text>
        )}
        {!updated && (
          <View style={{ gap: 12, marginTop: 20 }}>
            <Field label="Nova senha">
              <Input value={password} onChangeText={setPassword} secureTextEntry placeholder="Mínimo de 8 caracteres" />
            </Field>
            <Field label="Confirme a nova senha">
              <Input value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry placeholder="Digite novamente" />
            </Field>
          </View>
        )}
        {!!notice && (
          <Text style={[T.small, { color: updated ? C.green : C.red, marginTop: 14 }]}>
            {notice}
          </Text>
        )}
        <Btn
          label={loading ? 'Aguarde...' : updated ? 'Voltar ao login' : 'Atualizar senha'}
          icon={updated ? 'log-in' : 'lock-closed'}
          disabled={loading}
          variant="orange"
          style={{ marginTop: 20, alignSelf: 'stretch' }}
          onPress={updated ? finish : submit}
        />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: C.bg, padding: S.lg, alignItems: 'center', justifyContent: 'center' },
  card: { width: '100%', maxWidth: 440 },
});
