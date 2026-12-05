import React from 'react';
import { View, Text, StyleSheet, Linking, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { C, F, T } from './src/theme';
import { useApp } from './src/state/appStore';
import { initAudio } from './src/engine/audio';
import { initNotifications, initPushNotifications } from './src/services/native';
import Navigation from './src/navigation';
import ModalHost from './src/modals/ModalHost';
import Toasts from './src/components/Toasts';
import Auth from './src/screens/Auth';
import { onAuthChange, getCurrentUser, signOut, restorePasswordRecovery, getSubscriptionProfile, isRecoveryUrl, INVALID_RECOVERY_LINK_MESSAGE, getAuthErrorMessage } from './src/data/auth';
import { hasSupabase, supabase } from './src/data/client';
import { primeExerciseCatalog } from './src/data/exerciseCatalog';
import { Btn } from './src/components/ui';
import PasswordRecovery from './src/screens/PasswordRecovery';
import Subscription from './src/screens/auth/Subscription';
import SplashScreen from './src/screens/SplashScreen';

// Cópia local das mesmas fontes dos pacotes @expo-google-fonts. Assim o Metro
// publica os arquivos em assets/ (fora de assets/node_modules), que é ignorado
// no upload estático da Vercel. Nomes/pesos/famílias permanecem idênticos.
const FONTS = {
  Inter_400Regular: require('./assets/fonts/Inter_400Regular.ttf'),
  Inter_500Medium: require('./assets/fonts/Inter_500Medium.ttf'),
  Inter_600SemiBold: require('./assets/fonts/Inter_600SemiBold.ttf'),
  Inter_700Bold: require('./assets/fonts/Inter_700Bold.ttf'),
  JetBrainsMono_500Medium: require('./assets/fonts/JetBrainsMono_500Medium.ttf'),
  JetBrainsMono_700Bold: require('./assets/fonts/JetBrainsMono_700Bold.ttf'),
  Sora_600SemiBold: require('./assets/fonts/Sora_600SemiBold.ttf'),
  Sora_700Bold: require('./assets/fonts/Sora_700Bold.ttf'),
  Sora_800ExtraBold: require('./assets/fonts/Sora_800ExtraBold.ttf'),
  // Mesma chave usada internamente pelo @expo/vector-icons. Ao registrar a
  // família antes de qualquer <Ionicons> montar, o createIconSet não carrega
  // o TTF original de assets/node_modules (descartado no upload da Vercel).
  ionicons: require('./assets/fonts/Ionicons.ttf'),
};

export default function App() {
  const [fontsLoaded, fontError] = useFonts(FONTS);
  
  const [user, setUser] = React.useState<any>(null);
  const [loading, setLoading] = React.useState(true);
  const [minSplashElapsed, setMinSplashElapsed] = React.useState(false);
  const [passwordRecovery, setPasswordRecovery] = React.useState(false);
  const [recoveryReady, setRecoveryReady] = React.useState(false);
  const [recoveryError, setRecoveryError] = React.useState<string | null>(null);
  const [authMode, setAuthMode] = React.useState<'login' | 'reset'>('login');
  const [navigationKey, setNavigationKey] = React.useState(0);
  const bootstrap = useApp((s) => s.bootstrap);
  const appError = useApp((s) => s.error);
  const role = useApp((s) => s.role);
  const subscriptionTier = useApp((s) => s.coach.subscriptionTier ?? null);

  const applySubscriptionProfile = async (userId: string) => {
    try {
      const profile = await getSubscriptionProfile(userId);
      const state = useApp.getState();
      useApp.setState({
        coach: {
          ...state.coach,
          subscriptionTier: profile.tier,
          subscriptionExpiresAt: profile.expiresAt,
        },
      });
    } catch {}
  };

  React.useEffect(() => {
    const timer = setTimeout(() => setMinSplashElapsed(true), 1600);
    return () => clearTimeout(timer);
  }, []);

  React.useEffect(() => {
    if (fontError) {
      console.warn('⚠️ Falha ao carregar fontes; seguindo com fonte do sistema:', fontError);
    }
  }, [fontError]);

  // Erro de fonte não deve manter a aplicação presa na splash para sempre.
  const fontsReady = fontsLoaded || !!fontError;

  React.useEffect(() => {
    let isMounted = true;
    let unsubscribe: (() => void) | undefined;
    let linkingSubscription: { remove: () => void } | undefined;
    let profileChannel: { unsubscribe: () => unknown } | undefined;
    let activeUserId: string | null = null;

    // Webhook/SQL alterando profiles reflete no store sem reiniciar o app.
    const watchProfile = (userId: string) => {
      if (!supabase) return;
      try {
        profileChannel?.unsubscribe();
        profileChannel = supabase
          .channel(`profile:${userId}`)
          .on(
            'postgres_changes',
            { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${userId}` },
            (payload: any) => {
              const row = payload?.new;
              if (!row) return;
              const state = useApp.getState();
              useApp.setState({
                coach: {
                  ...state.coach,
                  subscriptionTier: row.subscription_tier ?? null,
                  subscriptionExpiresAt: row.subscription_expires_at ?? null,
                },
              });
            },
          )
          .subscribe();
      } catch (error) {
        console.warn('⚠️ Não foi possível observar alterações do perfil:', error);
      }
    };

    const init = async () => {
      try {
        await Promise.allSettled([initAudio(), initNotifications(), initPushNotifications()]);

        if (hasSupabase) {
          // Já inicia o catálogo em paralelo: ele não depende de sessão e deixa
          // os nomes dos exercícios prontos antes da navegação montar.
          void primeExerciseCatalog();
          const handleRecoveryUrl = async (url: string | null) => {
            if (!url || !isRecoveryUrl(url)) return;
            if (isMounted) {
              setPasswordRecovery(true);
              setRecoveryReady(false);
              setRecoveryError(null);
            }
            const result = await restorePasswordRecovery(url);
            if (!isMounted) return;
            if (result.ok) {
              setRecoveryReady(true);
              setRecoveryError(null);
              return;
            }
            setRecoveryReady(false);
            setRecoveryError(result.message);
          };

          linkingSubscription = Linking.addEventListener('url', ({ url }) => {
            void handleRecoveryUrl(url);
          });
          void Linking.getInitialURL().then(handleRecoveryUrl).catch((error) => {
            if (!isMounted) return;
            setPasswordRecovery(true);
            setRecoveryReady(false);
            setRecoveryError(getAuthErrorMessage(error, 'Não foi possível abrir o link de recuperação. Solicite um novo link.'));
          });

          console.log('🔑 Supabase configurado. Verificando sessão...');
          try {
            const u = await getCurrentUser();
            if (u) {
              activeUserId = u.id;
              await Promise.all([bootstrap(), primeExerciseCatalog()]);
              await applySubscriptionProfile(u.id);
              watchProfile(u.id);
              if (isMounted) setUser(u);
              void initPushNotifications(u.id);
            }
          } catch (authError) {
            console.warn('⚠️ Erro ao buscar sessão (normal se não estiver logado):', authError);
          }
          
          unsubscribe = onAuthChange((u, event) => {
            if (!isMounted) return;
            if (event === 'PASSWORD_RECOVERY') {
              setPasswordRecovery(true);
              setRecoveryReady(!!u);
              setRecoveryError(u ? null : INVALID_RECOVERY_LINK_MESSAGE);
            }
            if (!u) {
              activeUserId = null;
              profileChannel?.unsubscribe();
              profileChannel = undefined;
              setUser(null);
              setAuthMode('login');
              return;
            }
            if (activeUserId === u.id) return;
            activeUserId = u.id;
            void applySubscriptionProfile(u.id);
            watchProfile(u.id);
            void initPushNotifications(u.id);
          });
        } else if (__DEV__) {
          console.log('⚠️ Modo DEMO: Supabase não configurado no .env');
          await Promise.all([bootstrap(), primeExerciseCatalog()]);
        } else {
          console.error('❌ Supabase não configurado para o build de produção.');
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
      profileChannel?.unsubscribe();
      linkingSubscription?.remove();
    };
  }, []);

  if (!fontsReady || loading || !minSplashElapsed) {
    return <SplashScreen />;
  }

  if (!hasSupabase) {
    return (
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <StatusBar style="light" />
          {__DEV__ ? (
            <View style={{ flex: 1 }}>
              <Navigation />
              <ModalHost />
              <Toasts />
            </View>
          ) : (
            <View style={styles.errorScreen}>
              <Text style={[T.hero, { textAlign: 'center' }]}>Configuração incompleta</Text>
              <Text style={[T.body, { textAlign: 'center', marginTop: 12 }]}>
                Este app não está conectado ao serviço de autenticação. Gere novamente o build de produção com a configuração Supabase.
              </Text>
            </View>
          )}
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
            sessionValid={recoveryReady}
            onRequestNewLink={() => {
              void signOut().catch(() => {});
              setPasswordRecovery(false);
              setRecoveryReady(false);
              setRecoveryError(null);
              setUser(null);
              setAuthMode('reset');
            }}
            onComplete={() => {
              setPasswordRecovery(false);
              setRecoveryReady(false);
              setRecoveryError(null);
              setUser(null);
              setAuthMode('login');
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
          ) : hasSupabase && role === 'coach' && !subscriptionTier ? (
            <Subscription onDone={() => { void bootstrap(); }} />
          ) : (
            <>
              <Navigation key={navigationKey} />
              <ModalHost />
              <Toasts />
            </>
          )
        ) : (
          <Auth
            key={authMode}
            initialMode={authMode}
            onAuthed={async (authenticatedUser) => {
              setAuthMode('login');
              // No PWA, a URL da sessão anterior (ex.: /Profile após sair) é
              // restaurada pelo linking. Ao entrar, volta para a raiz para abrir
              // sempre a primeira aba do papel (Início/Dashboard).
              if (Platform.OS === 'web' && typeof window !== 'undefined') {
                window.history.replaceState(null, '', '/');
              }
              // Garante o catálogo de exercícios carregado antes de montar a
              // navegação, para o aluno ver os nomes (e não os ids "0001"...).
              await primeExerciseCatalog();
              setNavigationKey((key) => key + 1);
              setUser(authenticatedUser);
            }}
          />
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
