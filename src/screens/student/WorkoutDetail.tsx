import React from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useRoute } from '@react-navigation/native';
import { C, F, S, T } from '../../theme';
import { useApp } from '../../state/appStore';
import { useExec } from '../../state/execStore';
import { estMinutes, exById } from '../../domain/library';
import { getVideoUrl } from '../../data/videoMap';
import { Btn, Card, Empty, IconBtn, Row, Screen } from '../../components/ui';
import { openModal } from '../../state/uiStore';

/** Figma p25 · Detalhe do treino do Aluno. O titulo "Seu treino" vem da AppBar. */
export default function WorkoutDetail() {
  const route = useRoute<any>();
  const { workouts } = useApp();
  const start = useExec((s) => s.start);
  const { width } = useWindowDimensions();
  const w = workouts.find((item) => item.id === route.params?.workoutId);

  if (!w) {
    return (
      <Screen>
        <Card>
          <Empty icon="barbell-outline" title="Treino não encontrado" body="Volte para Meus treinos e selecione um treino disponível." />
        </Card>
      </Screen>
    );
  }

  const withVideo = w.items.filter((it) => !!getVideoUrl(it.exId, it.video)).length;
  const allVideo = w.items.length > 0 && withVideo === w.items.length;

  return (
    <Screen padTop={S.md}>
      <Card style={{ padding: 16 }}>
        <Text style={[T.h2, { fontSize: 22 }]} numberOfLines={2}>{w.title}</Text>
        <Text style={[T.small, { marginTop: 6, color: C.mut }]}>{w.focus || 'Treino'}</Text>
        <Row gap={6} style={{ marginTop: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <Text style={[T.tiny, { color: C.mut }]}>{w.items.length} exercícios</Text>
          <Text style={[T.tiny, { color: C.dim }]}>·</Text>
          <Text style={[T.tiny, { color: C.mut }]}>~{estMinutes(w.items)} min</Text>
          <Text style={[T.tiny, { color: C.dim }]}>·</Text>
          <Text style={[T.tiny, { color: allVideo ? C.green : C.mut }]}>
            {allVideo ? 'Todos com vídeo' : `${withVideo}/${w.items.length} com vídeo`}
          </Text>
        </Row>
        <Text style={[T.small, { marginTop: 14, color: C.mut }]}>Controle o movimento. Sinta cada fase.</Text>
      </Card>

      <View style={{ marginTop: S.lg, gap: 0 }}>
        {w.items.length ? w.items.map((it, ix) => {
          const ex = exById(it.exId);
          return (
            <Row key={it.eid} gap={10} style={[ss.item, { flexWrap: width < 380 ? 'wrap' : 'nowrap' }]}>
              <Text style={ss.index}>{String(ix + 1).padStart(2, '0')}</Text>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[T.h3, { fontSize: 14 }]} numberOfLines={2}>
                  {ex.name}
                  {it.tech === 'bi' ? <Text style={{ color: C.magenta }}> + {exById(it.partnerId).name}</Text> : null}
                </Text>
                <Text style={[T.tiny, { marginTop: 4, color: C.mut }]} numberOfLines={2}>{it.tech === 'normal' ? 'Normal' : it.tech}</Text>
                <Text style={[T.tiny, { marginTop: 2, color: C.mut }]} numberOfLines={2}>
                  {it.sets} x {it.repsMin === it.repsMax ? it.repsMin : `${it.repsMin}-${it.repsMax}`}
                  {it.load > 0 ? ` · ${it.load} kg` : ''}
                  {it.rest > 0 ? ` · ${it.rest}s` : ''}
                </Text>
              </View>
              <IconBtn
                name="videocam-outline"
                size={30}
                color={C.brand}
                onPress={() => openModal({ type: 'demo', exId: it.exId, workoutId: w.id, itemIndex: ix })}
              />
            </Row>
          );
        }) : (
          <Card>
            <Empty icon="barbell-outline" title="Treino sem exercícios" body="Este treino ainda não possui exercícios publicados." />
          </Card>
        )}
      </View>

      <View style={{ marginTop: S.xl, paddingBottom: S.xl }}>
        <Btn label="Começar treino" icon="play" full variant="orange" onPress={() => start(w, false)} />
      </View>
    </Screen>
  );
}

const ss = StyleSheet.create({
  item: {
    alignItems: 'flex-start',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: C.line,
  },
  index: {
    fontFamily: F.disp,
    fontSize: 26,
    color: C.brand,
    minWidth: 38,
  },
});
