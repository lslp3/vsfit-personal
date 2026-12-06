import React from 'react';
import { Image, Pressable, ScrollView, StatusBar, StyleSheet, Text, View, useWindowDimensions, Platform } from 'react-native';
import type { ImageSourcePropType } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { F, alpha } from '../../theme';
import { useBrandTheme } from '../../hooks/useBrandTheme';
import { useApp } from '../../state/appStore';
import { useExec } from '../../state/execStore';
import { TECHS, estMinutes, exById, flowText } from '../../domain/library';
import { sortWorkoutsByDay } from '../../domain/programs';
import { getWorkoutBackgroundImage } from '../../domain/workoutImages';
import { getImageUrl, getVideoUrl } from '../../data/videoMap';
import { Empty, Screen } from '../../components/ui';
import { LinearGradient } from '../../components/LinearGradient';
import { openModal } from '../../state/uiStore';
import { DESKTOP_BREAKPOINT } from '../../hooks/useIsDesktop';

/** Fundo de tela cheia com a imagem escurecida por um degradê. */
function HeroBackdrop({ imageSource, imageHeight, backdropHeight, headerHeight, primary, secondary, fullScreenBackground }: {
  imageSource: ImageSourcePropType; imageHeight: number; backdropHeight: number; headerHeight: number;
  fullScreenBackground: boolean;
  primary: string; secondary: string;
}) {
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => setFailed(false), [imageSource]);

  return (
    <View
      style={fullScreenBackground
        ? [wd.backdrop, StyleSheet.absoluteFill, { top: headerHeight }]
        : [wd.backdrop, { height: backdropHeight }]}
      pointerEvents="none"
    >
      {failed ? (
        <LinearGradient colors={[primary, secondary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      ) : (
        fullScreenBackground ? (
          <>
            <Image
              source={imageSource}
              style={[StyleSheet.absoluteFill, wd.fullScreenImage, wd.backdropFill]}
              resizeMode="cover"
              blurRadius={18}
              onError={() => setFailed(true)}
            />
            <Image
              source={imageSource}
              style={[StyleSheet.absoluteFill, wd.fullScreenImage]}
              resizeMode="contain"
              onError={() => setFailed(true)}
            />
          </>
        ) : (
          <Image
            source={imageSource}
            style={[wd.backdropImage, { height: imageHeight }]}
            resizeMode="cover"
            onError={() => setFailed(true)}
          />
        )
      )}
      <LinearGradient
        colors={fullScreenBackground
          ? ['rgba(10,11,14,0.78)', 'rgba(10,11,14,0.78)', 'rgba(10,11,14,0.78)', 'rgba(10,11,14,0.78)']
          : ['rgba(10,11,14,0.20)', 'rgba(10,11,14,0.78)', 'rgba(10,11,14,0.98)', '#0A0B0E']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

function ExerciseThumbnail({ exId, primary }: { exId: string; primary: string }) {
  const [failed, setFailed] = React.useState(false);
  const uri = getImageUrl(exId);

  React.useEffect(() => setFailed(false), [uri]);

  return (
    <View style={[wd.exerciseThumbnail, { borderColor: alpha(primary, 0.3) }]}>
      <Ionicons name="barbell-outline" size={19} color={primary} />
      {!!uri && !failed && (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          onError={() => setFailed(true)}
        />
      )}
    </View>
  );
}

/** Figma p25 · Detalhe do treino do Aluno: fundo imersivo, informacoes sobrepostas e cards numerados. */
export default function WorkoutDetail() {
  const route = useRoute<any>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { primary, secondary } = useBrandTheme();
  const { workouts, role } = useApp();
  const isPwaMobile = Platform.OS === 'web' && width <= DESKTOP_BREAKPOINT;
  const fullScreenBackground = Platform.OS === 'android' || isPwaMobile;
  const syncStudentUpdates = useApp((state) => state.syncStudentUpdates);
  const start = useExec((s) => s.start);
  const w = workouts.find((item) => item.id === route.params?.workoutId);
  const imageWorkouts = role === 'student'
    ? sortWorkoutsByDay(workouts)
    : w ? [w] : [];
  const [updatesLoaded, setUpdatesLoaded] = React.useState(role !== 'student');

  useFocusEffect(React.useCallback(() => {
    if (role !== 'student') return undefined;
    let active = true;
    void syncStudentUpdates().finally(() => {
      if (active) setUpdatesLoaded(true);
    });
    return () => { active = false; };
  }, [role, syncStudentUpdates]));

  if (!w) {
    return (
      <Screen>
        <Empty
          icon="barbell-outline"
          title={role === 'student' && !updatesLoaded ? 'Carregando treino' : 'Treino não encontrado'}
          body={role === 'student' && !updatesLoaded
            ? 'Buscando as atualizações do seu personal.'
            : 'Volte para Meus treinos e selecione um treino disponível.'}
        />
      </Screen>
    );
  }

  const imageSource = getWorkoutBackgroundImage(w, imageWorkouts);
  const imageHeight = Math.max(220, width);
  const backdropHeight = imageHeight + 108;
  const headerHeight = insets.top + 62;
  const withVideo = w.items.filter((item) => (
    !!getVideoUrl(item.exId, item.video) && (item.tech !== 'bi' || !!getVideoUrl(item.partnerId))
  )).length;
  const allVideo = w.items.length > 0 && withVideo === w.items.length;

  return (
    <View style={[wd.root, { backgroundColor: secondary }]}>
      <StatusBar barStyle="light-content" backgroundColor={secondary} translucent={false} />

      <HeroBackdrop
        imageSource={imageSource}
        imageHeight={imageHeight}
        backdropHeight={backdropHeight}
        headerHeight={headerHeight}
        primary={primary}
        secondary={secondary}
        fullScreenBackground={fullScreenBackground}
      />

      <ScrollView
        style={wd.scroll}
        contentContainerStyle={[wd.scrollContent, { paddingBottom: insets.bottom + 110 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={wd.heroInfo}>
          <Text style={wd.title} numberOfLines={2}>{w.title}</Text>

          {!!w.focus && (
            <View style={[wd.focusPill, { backgroundColor: alpha(primary, 0.15) }]}>
              <Text style={[wd.focusLabel, { color: primary }]}>{w.focus}</Text>
            </View>
          )}

          <Text style={wd.meta}>
            {w.items.length} exercícios • ~{estMinutes(w.items)} min • {allVideo ? 'Todos com vídeo' : `${withVideo}/${w.items.length} com vídeo`}
          </Text>

          <Text style={wd.desc}>{w.desc || 'Controle o movimento. Sinta cada fase.'}</Text>
        </View>

        <View style={wd.list}>
          {w.items.length ? w.items.map((item, index) => {
            const ex = exById(item.exId);
            const techColor = TECHS[item.tech].color;
            const combined = item.tech === 'bi';
            const hasVideo = !!getVideoUrl(item.exId, item.video) && (!combined || !!getVideoUrl(item.partnerId));
            return (
              <View key={item.eid} style={wd.card}>
                <ExerciseThumbnail exId={item.exId} primary={primary} />
                <View style={wd.cardBody}>
                  <Text style={wd.exName} numberOfLines={2}>
                    {ex.name}
                    {combined ? ` + ${exById(item.partnerId).name}` : ''}
                  </Text>
                  <View style={[wd.techPill, { backgroundColor: alpha(techColor, 0.14) }]}>
                    <Text style={[wd.tech, { color: techColor }]}>{TECHS[item.tech].short}</Text>
                  </View>
                  <Text style={wd.prescription} numberOfLines={2}>{flowText(item)}</Text>
                </View>
                <View style={wd.videoSlot}>
                  <Pressable
                    onPress={() => openModal({ type: 'demo', exId: item.exId, workoutId: w.id, itemIndex: index })}
                    accessibilityRole="button"
                    accessibilityLabel={combined ? 'Ver os dois vídeos do exercício combinado' : 'Ver vídeo do exercício'}
                    hitSlop={8}
                    style={({ pressed }) => [wd.videoButton, pressed && wd.pressed]}
                  >
                    <Ionicons name="videocam-outline" size={20} color={hasVideo ? '#22C55E' : '#6B7280'} />
                  </Pressable>
                  {combined && <Text style={wd.videoCount}>2 vídeos</Text>}
                </View>
              </View>
            );
          }) : (
            <View style={wd.emptyCard}>
              <Text style={wd.emptyText}>Este treino ainda não possui exercícios publicados.</Text>
            </View>
          )}
        </View>
      </ScrollView>

      <View style={[wd.footer, fullScreenBackground && wd.footerTransparent, { paddingBottom: insets.bottom + 12 }]}>
        <Pressable
          onPress={() => start(w, false)}
          accessibilityRole="button"
          accessibilityLabel="Começar treino"
          style={({ pressed }) => [wd.startButton, { backgroundColor: primary }, pressed && wd.pressed]}
        >
          <Ionicons name="play" size={18} color="#FFFFFF" />
          <Text style={wd.startLabel}>Começar treino</Text>
        </Pressable>
      </View>
    </View>
  );
}

const wd = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0A0B0E' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  fullScreenImage: { width: '100%', height: '100%' },
  backdropFill: { opacity: 0.45 },
  backdropImage: { position: 'absolute', top: -21, left: 0, width: '100%' },
  scroll: { flex: 1, backgroundColor: 'transparent' },
  scrollContent: { width: '100%', maxWidth: 1100, alignSelf: 'center' },
  heroInfo: { paddingTop: 76, paddingHorizontal: 20 },
  title: {
    color: '#FFFFFF', fontFamily: F.dispX, fontSize: 28, lineHeight: 34,
    fontWeight: '700', textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4,
  },
  focusPill: {
    alignSelf: 'flex-start', marginTop: 8,
    borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5,
    backgroundColor: 'rgba(232,17,45,0.15)',
  },
  focusLabel: { color: '#E8112D', fontFamily: F.bodyS, fontSize: 12 },
  meta: {
    color: '#8E8E93', fontFamily: F.body, fontSize: 14, marginTop: 8,
    textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3,
  },
  desc: {
    color: '#D1D5DB', fontFamily: F.body, fontSize: 14,
    fontStyle: 'italic', marginTop: 8,
    textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3,
  },
  list: { paddingHorizontal: 20, marginTop: 30 },
  card: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6, marginBottom: 10,
  },
  exerciseThumbnail: {
    width: 48, height: 48, borderRadius: 12, overflow: 'hidden',
    borderWidth: 1, backgroundColor: '#1D2028',
    alignSelf: 'center', alignItems: 'center', justifyContent: 'center',
  },
  cardBody: { flex: 1, minWidth: 0 },
  exName: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 15 },
  techPill: { alignSelf: 'flex-start', borderRadius: 20, paddingHorizontal: 8, paddingVertical: 2, marginTop: 4 },
  tech: { fontFamily: F.bodyB, fontSize: 11 },
  prescription: { color: '#8E8E93', fontFamily: F.body, fontSize: 13, marginTop: 4 },
  videoSlot: { alignSelf: 'center', alignItems: 'center', gap: 2 },
  videoButton: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  videoCount: { color: '#6B7280', fontFamily: F.body, fontSize: 9 },
  emptyCard: {
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 16, padding: 16,
  },
  emptyText: { color: '#8E8E93', fontFamily: F.body, fontSize: 13 },
  footer: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    backgroundColor: '#0A0B0E', borderTopWidth: 1, borderTopColor: '#2A2B30',
    paddingHorizontal: 20, paddingTop: 12,
  },
  footerTransparent: { backgroundColor: 'transparent', borderTopColor: 'rgba(42,43,48,0.55)' },
  startButton: {
    height: 56, borderRadius: 16, backgroundColor: '#E8112D',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  startLabel: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 16 },
  pressed: { opacity: 0.82 },
});
