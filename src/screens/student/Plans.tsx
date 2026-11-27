import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { ImageSourcePropType } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { F, S } from '../../theme';
import { useApp } from '../../state/appStore';
import { estMinutes } from '../../domain/library';
import { WORKOUT_DAYS } from '../../domain/types';
import { getVideoUrl } from '../../data/videoMap';
import { Btn, Card, Empty, Screen } from '../../components/ui';
import { openModal } from '../../state/uiStore';

/** Mesmo mapeamento da Home: foco/titulo do treino -> imagem local do grupo muscular. */
function getMuscleImage(...values: Array<string | null | undefined>): ImageSourcePropType {
  const text = values.filter(Boolean).join(' ').toLocaleLowerCase('pt-BR');

  if (/(peito|tr[íi]ceps|supino)/.test(text)) return require('../../../assets/peito.jpg');
  if (/(pernas|inferiores|quadr[íi]ceps|posterior|gl[úu]teo|agachamento)/.test(text)) return require('../../../assets/pernas.jpg');
  if (/(costas|dorsal|b[íi]ceps|remada|puxada)/.test(text)) return require('../../../assets/costas.jpg');
  if (/(ombros|deltoide|eleva[çc][ãa]o)/.test(text)) return require('../../../assets/ombros.jpg');
  if (/(abd[ôo]men|core|abdominal)/.test(text)) return require('../../../assets/abdomen.jpg');

  return require('../../../assets/peito.jpg');
}

function Thumb({ focus, title }: { focus?: string | null; title?: string | null }) {
  const [failed, setFailed] = React.useState(false);
  const source = getMuscleImage(focus, title);

  React.useEffect(() => setFailed(false), [source]);

  if (failed) {
    return (
      <View style={[ps.thumb, ps.thumbFallback]}>
        <Ionicons name="barbell-outline" size={22} color="#6B7280" />
      </View>
    );
  }

  return (
    <Image
      source={source}
      style={ps.thumb}
      resizeMode="cover"
      onError={() => setFailed(true)}
    />
  );
}

/** Figma p24 · Meus treinos do Aluno: cards horizontais comthumbnail e acao no card inteiro. */
export default function Plans() {
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { students, workouts, activeStudentId, coach } = useApp();
  const st = students.find((item) => item.id === activeStudentId) ?? students[0];
  const coachName = coach?.name || 'seu personal';
  const dayOrder = (day: string | null) => {
    const index = WORKOUT_DAYS.findIndex((item) => item.value === day);
    return index === -1 ? WORKOUT_DAYS.length : index;
  };
  const mine = workouts
    .filter((w) => w.studentId === st?.id)
    .sort((a, b) => dayOrder(a.dayOfWeek) - dayOrder(b.dayOfWeek)
      || a.title.localeCompare(b.title, 'pt-BR'));

  return (
    <Screen pad={false} padTop={0}>
      <View style={[ps.root, { paddingTop: insets.top + S.sm }]}>
        <Text style={ps.title}>Meus treinos</Text>
        <Text style={ps.subtitle}>Criados para você por {coachName}.</Text>

        <View style={ps.countPill}>
          <Text style={ps.countLabel}>
            {mine.length} {mine.length === 1 ? 'treino atribuído' : 'treinos atribuídos'}
          </Text>
        </View>

        {mine.length ? (
          <View style={ps.list}>
            {mine.map((w) => {
              const withVideo = w.items.filter((item) => !!getVideoUrl(item.exId, item.video)).length;
              const allVideo = w.items.length > 0 && withVideo === w.items.length;
              return (
                <Pressable
                  key={w.id}
                  onPress={() => nav.navigate('WorkoutDetail', { workoutId: w.id })}
                  accessibilityRole="button"
                  accessibilityLabel={`Abrir ${w.title}`}
                  style={({ pressed }) => [ps.card, pressed && ps.pressed]}
                >
                  <Thumb focus={w.focus} title={w.title} />
                  <View style={ps.info}>
                    <Text style={ps.name} numberOfLines={1}>{w.title}</Text>
                    <Text style={ps.meta} numberOfLines={1}>
                      {w.items.length} exercícios • ~{estMinutes(w.items)} min
                    </Text>
                    <View style={ps.badges}>
                      {!!w.focus && (
                        <View style={ps.focusPill}>
                          <Text style={ps.focusLabel} numberOfLines={1}>{w.focus}</Text>
                        </View>
                      )}
                      <Text style={[ps.videoLabel, !allVideo && ps.videoPartial]} numberOfLines={1}>
                        {allVideo ? 'Vídeos ok' : `${withVideo}/${w.items.length} vídeos`}
                      </Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#6B7280" />
                </Pressable>
              );
            })}
          </View>
        ) : (
          <Card>
            <Empty
              icon="barbell-outline"
              title="Nenhum treino atribuído ainda"
              body="Seu personal está preparando seu programa."
              action={<Btn label="Entender as técnicas" size="sm" variant="quiet" onPress={() => openModal({ type: 'guide' })} />}
            />
          </Card>
        )}

        {mine.length > 0 && (
          <View style={ps.note}>
            <Text style={ps.noteTitle}>Seu treino tem intenção.</Text>
            <Text style={ps.noteBody}>
              Acompanhe os vídeos e respeite a cadência indicada pelo seu personal.
            </Text>
          </View>
        )}
      </View>
    </Screen>
  );
}

const ps = StyleSheet.create({
  root: { paddingHorizontal: 20, paddingBottom: S.xl },
  title: { color: '#FFFFFF', fontFamily: F.dispX, fontSize: 24, lineHeight: 30, fontWeight: '700' },
  subtitle: { color: '#8E8E93', fontFamily: F.body, fontSize: 14, marginTop: 4 },
  countPill: {
    alignSelf: 'flex-start', marginVertical: 16, paddingVertical: 7, paddingHorizontal: 12,
    borderRadius: 999, backgroundColor: '#2A2B30',
  },
  countLabel: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 12 },
  list: { gap: 0 },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 16, padding: 12, marginBottom: 12,
  },
  thumb: { width: 64, height: 64, borderRadius: 12, overflow: 'hidden' },
  thumbFallback: { backgroundColor: '#1C1D22', alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1, minWidth: 0 },
  name: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 16 },
  meta: { color: '#8E8E93', fontFamily: F.body, fontSize: 12, marginTop: 3 },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 7 },
  focusPill: {
    borderRadius: 999, backgroundColor: 'rgba(232,17,45,0.12)',
    borderWidth: 1, borderColor: 'rgba(232,17,45,0.24)',
    paddingHorizontal: 8, paddingVertical: 3, maxWidth: 150,
  },
  focusLabel: { color: '#E8112D', fontFamily: F.bodyS, fontSize: 11 },
  videoLabel: { color: '#22C55E', fontFamily: F.bodyS, fontSize: 11 },
  videoPartial: { color: '#8E8E93' },
  note: {
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 16, padding: 24, marginTop: 24, marginBottom: 24,
  },
  noteTitle: { color: '#FFFFFF', fontFamily: F.disp, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  noteBody: { color: '#8E8E93', fontFamily: F.body, fontSize: 14, textAlign: 'center', marginTop: 8 },
  pressed: { opacity: 0.82 },
});
