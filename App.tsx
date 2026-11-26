import React from 'react';
import { View, Text, ActivityIndicator, StyleSheet, Linking } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Sora_600SemiBold, Sora_700Bold, Sora_800ExtraBold } from '@expo-google-fonts/sora';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { JetBrainsMono_500Medium, JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono';
import { C, F, T } from './src/theme';
import { useApp } from './src/state/appStore';
import { initAudio } from './src/engine/audio';
import { initNotifications } from './src/services/native';
import Navigation from './src/navigation';
import ModalHost from './src/modals/ModalHost';
import Toasts from './src/components/Toasts';
import Auth from './src/screens/Auth';
import { onAuthChange, getCurrentUser, signOut, restorePasswordRecovery } from './src/data/auth';
import { hasSupabase } from './src/data/client';
import { Btn } from './src/components/ui';
import PasswordRecovery from './src/screens/PasswordRecovery';

export default function App() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold,
    JetBrainsMono_500Medium, JetBrainsMono_700Bold,
    Sora_600SemiBold, Sora_700Bold, Sora_800ExtraBold,
  });
  
  const [user, setUser] = React.useState<any>(null);
  const [loading, setLoading] = React.useState(true);
  const [passwordRecovery, setPasswordRecovery] = React.useState(false);
  const [recoveryError, setRecoveryError] = React.useState<string | null>(null);
  const bootstrap = useApp((s) => s.bootstrap);
  const appError = useApp((s) => s.error);

  React.useEffect(() => {
    let isMounted = true;
    let unsubscribe: (() => void) | undefined;
    let linkingSubscription: { remove: () => void } | undefined;
    let activeUserId: string | null = null;

    const init = async () => {
      try {
        await Promise.allSettled([initAudio(), initNotifications()]);

        if (hasSupabase) {
          const handleRecoveryUrl = async (url: string | null) => {
            if (!url?.includes('reset-password')) return;
            if (isMounted) {
              setPasswordRecovery(true);
              setRecoveryError(null);
            }
            try {
              const restored = await restorePasswordRecovery(url);
              if (!restored) throw new Error('O link de recuperação é inválido ou expirou. Solicite um novo link.');
            } catch (error) {
              if (isMounted) setRecoveryError(error instanceof Error ? error.message : 'Não foi possível validar o link de recuperação.');
            }
          };

          linkingSubscription = Linking.addEventListener('url', ({ url }) => {
            void handleRecoveryUrl(url);
          });
          void Linking.getInitialURL().then(handleRecoveryUrl).catch((error) => {
            if (isMounted) setRecoveryError(error instanceof Error ? error.message : 'Não foi possível abrir o link de recuperação.');
          });

          console.log('🔑 Supabase configurado. Verificando sessão...');
          try {
            const u = await getCurrentUser();
            if (u) {
              activeUserId = u.id;
              await bootstrap();
              if (isMounted) setUser(u);
            }
          } catch (authError) {
            console.warn('⚠️ Erro ao buscar sessão (normal se não estiver logado):', authError);
          }
          
          unsubscribe = onAuthChange((u, event) => {
            if (!isMounted) return;
            if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true);
            if (!u) {
              activeUserId = null;
              setUser(null);
              return;
            }
            if (activeUserId === u.id) return;
          });
        } else {
          console.log('⚠️ Modo DEMO: Supabase não configurado no .env');
          await bootstrap();
        }
      } catch (error) {
        console.error('❌ Erro na inicialização do App:', error);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    init();

    return () => {
      isMounted = false;
      if (unsubscribe) unsubscribe();
      linkingSubscription?.remove();
    };
  }, []);

  if (!fontsLoaded || loading) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator color={C.orange} size="large" />
        <Text style={[T.small, { marginTop: 16 }]}>
          <Text style={{ color: C.orange }}>Carregando VSFIT</Text>
          <Text style={{ color: C.tx }}> Personal...</Text>
        </Text>
      </View>
    );
  }

  if (!hasSupabase) {
    return (
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <StatusBar style="light" />
          <View style={{ flex: 1 }}>
            <Navigation />
            <ModalHost />
            <Toasts />
            <View style={styles.demoBanner}>
              <Text style={styles.demoText}>MODO DEMO (Configure o .env para Auth real)</Text>
              <Btn label="Testar Tela de Login" size="sm" variant="danger" onPress={async () => {
                await signOut();
                setUser(null);
              }} />
            </View>
          </View>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        {passwordRecovery ? (
          <PasswordRecovery
            initialError={recoveryError}
            onComplete={() => {
              setPasswordRecovery(false);
              setRecoveryError(null);
              setUser(null);
            }}
          />
        ) : user ? (
          appError ? (
            <View style={styles.errorScreen}>
              <Text style={[T.hero, { textAlign: 'center' }]}>Não foi possível carregar sua conta</Text>
              <Text style={[T.body, { textAlign: 'center', marginTop: 12 }]}>{appError}</Text>
              <Btn label="Tentar novamente" icon="refresh" variant="orange" style={{ marginTop: 24 }} onPress={() => {
                setLoading(true);
                void bootstrap().finally(() => setLoading(false));
              }} />
              <Btn label="Sair e entrar com outra conta" icon="log-out" variant="quiet" style={{ marginTop: 10 }} onPress={() => {
                void signOut();
              }} />
            </View>
          ) : (
            <>
              <Navigation />
              <ModalHost />
              <Toasts />
            </>
          )
        ) : (
          <Auth onAuthed={(authenticatedUser) => setUser(authenticatedUser)} />
        )}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  splash: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  errorScreen: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', padding: 24 },
  demoBanner: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: 'rgba(229, 9, 20, 0.9)', padding: 12, alignItems: 'center', gap: 8, zIndex: 1000,
  },
  demoText: { color: '#fff', fontFamily: F.monoB, fontSize: 11, letterSpacing: 1 },
});
