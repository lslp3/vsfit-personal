import React from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Sora_600SemiBold, Sora_700Bold, Sora_800ExtraBold } from '@expo-google-fonts/sora';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { JetBrainsMono_500Medium, JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono';
import { C, F, T, alpha } from './theme';
import { useApp } from './state/appStore';
import { initAudio } from './engine/audio';
import { initNotifications } from './services/native';
import Navigation from './navigation';
import ModalHost from './modals/ModalHost';
import Toasts from './components/Toasts';
import { LinearGradient } from './components/LinearGradient';
import { toast } from './state/uiStore';

export default function AppContent() {
  const [fontsLoaded] = useFonts({
    Sora_600SemiBold, Sora_700Bold, Sora_800ExtraBold,
    Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold,
    JetBrainsMono_500Medium, JetBrainsMono_700Bold,
  });
  const [timeout, setTimeout_] = React.useState(false);
  const ready = useApp((s) => s.ready);
  const error = useApp((s) => s.error);
  const bootstrap = useApp((s) => s.bootstrap);

  React.useEffect(() => {
    const t = setTimeout(() => setTimeout_(true), 4000);
    (async () => {
      await Promise.allSettled([initAudio(), initNotifications()]);
      await bootstrap();
    })();
    return () => clearTimeout(t);
  }, []);

  React.useEffect(() => {
    if (ready && !error) {
      const t = setTimeout(() => {
        toast('Cada exercício tem vídeo de execução com tempo 3-1-2-0 sincronizado. Alterne para Aluno e inicie um treino.', 'info');
      }, 1200);
      return () => clearTimeout(t);
    }
  }, [ready, error]);

  const show = (fontsLoaded || timeout) && ready;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <View style={styles.root}>
          <LinearGradient colors={[alpha(C.orange, 0.12), 'transparent']} style={styles.glowTop} />
          <LinearGradient colors={['transparent', alpha(C.green, 0.07)]} style={styles.glowBottom} />
          {show ? (
            <>
              <Navigation />
              <ModalHost />
              <Toasts />
            </>
          ) : (
            <View style={styles.splash}>
              <View style={styles.mark}><Text style={{ fontSize: 26 }}>⚡</Text></View>
              <Text style={styles.word}>
                <Text style={{ color: C.orange }}>VSFIT</Text>
                <Text style={{ color: C.tx }}> Personal</Text>
              </Text>
              <Text style={styles.tag}>TREINOS QUE GUIAM DE VERDADE</Text>
              <ActivityIndicator color={C.orange} style={{ marginTop: 24 }} />
            </View>
          )}
        </View>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  glowTop: { position: 'absolute', top: 0, left: 0, right: 0, height: 340 },
  glowBottom: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 300 },
  splash: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  mark: { width: 64, height: 64, borderRadius: 18, backgroundColor: C.orange, alignItems: 'center', justifyContent: 'center' },
  word: { fontFamily: F.dispX, fontSize: 32, color: C.tx, letterSpacing: 4, marginTop: 18 },
  tag: { fontFamily: F.monoB, fontSize: 9.5, color: C.orange, letterSpacing: 2.4, marginTop: 6 },
});
