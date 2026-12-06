import React from 'react';
import { View, Text, Pressable, StyleSheet, Platform, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Video, ResizeMode } from 'expo-av';
import { C, F, R, T, alpha } from '../theme';
import { exById, DEFAULT_TEMPO } from '../domain/library';
import { getRig, poseAt, PhaseKey } from '../domain/rigs';
import { WorkoutItem } from '../domain/types';
import { haptic } from '../services/native';
import { Row } from './ui';
import { getVideoUrl } from '../data/videoMap';
import { DESKTOP_BREAKPOINT } from '../hooks/useIsDesktop';

interface Props {
  exId: string; item?: WorkoutItem | null; compact?: boolean; activeBadge?: boolean;
  playing?: boolean; onPlayingChange?: (v: boolean) => void; hideControls?: boolean; hideBadge?: boolean;
  onPhase?: (phase: PhaseKey | null) => void;
}

export function DemoPlayer({ exId, item, compact, playing = true, onPlayingChange, hideControls, hideBadge, onPhase }: Props) {
  const ex = exById(exId);
  const url = getVideoUrl(exId, item?.video);
  const { width } = useWindowDimensions();
  const isPwaMobile = Platform.OS === 'web' && width <= DESKTOP_BREAKPOINT;
  const defaultVideoAspectRatio = Platform.OS === 'android' || isPwaMobile ? 16 / 9 : 4 / 3;
  const [localPlay, setLocalPlay] = React.useState(playing);
  const [failed, setFailed] = React.useState(false);
  const [videoAspectRatio, setVideoAspectRatio] = React.useState(defaultVideoAspectRatio);
  const videoRef = React.useRef<Video>(null);
  const lastPhase = React.useRef<PhaseKey | null>(null);
  const onPhaseRef = React.useRef(onPhase);

  React.useEffect(() => { setLocalPlay(playing); }, [playing]);
  React.useEffect(() => { onPhaseRef.current = onPhase; }, [onPhase]);
  React.useEffect(() => {
    setFailed(false);
    lastPhase.current = null;
    onPhaseRef.current?.(null);
  }, [url]);
  React.useEffect(() => {
    setVideoAspectRatio(defaultVideoAspectRatio);
  }, [url, defaultVideoAspectRatio]);

  React.useEffect(() => {
    if (url && localPlay) videoRef.current?.playAsync().catch(() => {});
    if (url && !localPlay) videoRef.current?.pauseAsync().catch(() => {});
  }, [url, localPlay]);

  if (!url || failed) {
    return (
      <View style={dp.wrap}>
        <View style={dp.fallback}>
          <Ionicons name="barbell-outline" size={44} color={C.dim} />
          <Text style={[T.h3, { color: C.mut, marginTop: 10, textAlign: 'center' }]}>{ex.name}</Text>
          <Text style={[T.tiny, { textAlign: 'center', marginTop: 6, paddingHorizontal: 18 }]}>
            {failed ? 'Falha ao carregar o video.' : 'Sem video na biblioteca.'}
          </Text>
        </View>
      </View>
    );
  }

  const toggle = () => { const n = !localPlay; setLocalPlay(n); onPlayingChange?.(n); haptic.tap(); };

  return (
    <View style={[dp.wrap, Platform.OS === 'android' && dp.androidWrap]}>
      <View style={[dp.videoFrame, { aspectRatio: videoAspectRatio }]}>
        <Video
          ref={videoRef}
          source={{ uri: url }}
          style={dp.video}
          videoStyle={dp.video}
          resizeMode={ResizeMode.CONTAIN}
          isLooping
          isMuted
          shouldPlay={localPlay}
          useNativeControls={false}
          onReadyForDisplay={(e) => {
            const webEvent = e as typeof e & {
              nativeEvent?: { naturalSize?: { width?: number; height?: number } };
              currentTarget?: { videoWidth?: number; videoHeight?: number };
              target?: { videoWidth?: number; videoHeight?: number };
            };
            const webVideo = webEvent.currentTarget ?? webEvent.target;
            const naturalSize = webEvent.nativeEvent?.naturalSize ?? webEvent.naturalSize;
            const naturalWidth = webVideo?.videoWidth ?? naturalSize?.width;
            const naturalHeight = webVideo?.videoHeight ?? naturalSize?.height;
            if ((Platform.OS === 'android' || isPwaMobile) && naturalWidth && naturalHeight) {
              setVideoAspectRatio(naturalWidth / naturalHeight);
            }
          }}
          onError={() => {
            setFailed(true);
            lastPhase.current = null;
            onPhase?.(null);
          }}
          onPlaybackStatusUpdate={(status) => {
            if (!status.isLoaded) return;

            if (!status.isPlaying) {
              if (lastPhase.current !== null) {
                lastPhase.current = null;
                onPhase?.(null);
              }
              return;
            }

            const nextPhase = poseAt(
              status.positionMillis / 1000,
              item?.tempo ?? DEFAULT_TEMPO,
              getRig(ex.rig),
              item?.repsMax ?? 10
            ).phase;

            if (lastPhase.current !== nextPhase) {
              lastPhase.current = nextPhase;
              onPhase?.(nextPhase);
            }
          }}
        />
      </View>
      {!localPlay && !hideControls && (
        <Pressable onPress={toggle} style={dp.playBtn}>
          <Ionicons name="play" size={26} color="#fff" />
        </Pressable>
      )}
      {localPlay && !hideControls && (
        <Pressable onPress={toggle} style={dp.overlay} />
      )}
      {!hideBadge && (
        <View style={dp.chip}>
          <Text style={dp.chipText}>VÍDEO DA BIBLIOTECA</Text>
        </View>
      )}
      {!hideControls && (
        <View style={dp.bar}>
          <Text style={[T.mono, { fontSize: 11, color: C.mut }]}>Execucao guiada em video</Text>
          <Pressable onPress={toggle} style={dp.speed}>
            <Ionicons name={localPlay ? 'pause' : 'play'} size={15} color={C.orange} />
          </Pressable>
        </View>
      )}
    </View>
  );
}

const dp = StyleSheet.create({
  wrap: {
    width: '100%',
    borderRadius: R.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: C.line2,
    backgroundColor: '#000',
  },
  androidWrap: {
    borderWidth: 0,
  },
  video: {
    width: '100%',
    height: '100%',
    backgroundColor: '#000',
  },
  videoFrame: { width: '100%', backgroundColor: '#000' },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 40,
  },
  chip: {
    position: 'absolute',
    top: 10,
    left: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.7)',
  },
  chipText: {
    color: '#FFFFFF',
    fontFamily: F.bodyB,
    fontSize: 10,
  },
  playBtn: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginTop: -32,
    marginLeft: -32,
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(15,16,36,0.6)',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(15,16,36,0.94)',
    borderTopWidth: 1,
    borderTopColor: C.line,
  },
  speed: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: alpha(C.orange, 0.4),
    minWidth: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallback: {
    width: '100%',
    height: 240,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: C.s1,
  },
});


