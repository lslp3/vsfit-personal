const fs = require('fs');
const content =  + "" + import React from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F, R, S, T, alpha } from '../../theme';
import { useApp } from '../../state/appStore';
import { useExec } from '../../state/execStore';
import { openModal, toast } from '../../state/uiStore';
import { LIB, TECHS, TECH_KEYS, estMinutes, exById, flowText, newItem, uid } from '../../domain/library';
import { Technique, Workout, WorkoutItem } from '../../domain/types';
import { Btn, Card, Chip, Field, IconBtn, Input, Kicker, Row, Select, TechBadge, TechSig } from '../../components/ui';
import { haptic } from '../../services/native';

const RANGE = {
  sets: [1, 8, 1], repsMin: [1, 50, 1], repsMax: [1, 50, 1], load: [0, 600, 2.5], rest: [15, 300, 5],
  drops: [2, 5, 1], dropPct: [5, 40, 5], swap: [4, 30, 1], pauses: [1, 5, 1], pauseSec: [5, 40, 5],
  miniMin: [1, 20, 1], miniMax: [1, 20, 1], repsB: [1, 50, 1], loadB: [0, 600, 2.5], hold: [10, 120, 5], dur: [20, 180, 5],
};

export const draftRef = { current: null, dirty: false };

export function makeDraft(id, studentId) {
  const existing = id ? useApp.getState().workouts.find((w) => w.id === id) : null;
  if (existing) return JSON.parse(JSON.stringify(existing));
  return { id: uid(), title: '', focus: 'Hipertrofia', studentId: studentId || null, desc: '', updatedAt: Date.now(), items: [] };
}

export default function Builder() {
  const nav = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const students = useApp((s) => s.students);
  const upsert = useApp((s) => s.upsertWorkout);
  const start = useExec((s) => s.start);
  const [, force] = React.useReducer((x) => x + 1, 0);
  const [dirty, setDirty] = React.useState(false);

  React.useLayoutEffect(() => {
    draftRef.current = makeDraft(route.params?.id, route.params?.studentId);
    draftRef.dirty = false;
    setDirty(false);
    force();
  }, [route.params?.id, route.params?.studentId]);

  const d = draftRef.current;
  if (!d) return null;

  const touch = () => { draftRef.dirty = true; setDirty(true); force(); };
  const patchItem = (i, p) => { d.items[i] = { ...d.items[i], ...p }; touch(); };

  const save = () => {
    if (!d.title.trim()) { toast('Dê um nome ao treino antes de salvar.', 'err'); return; }
    if (!d.items.length) { toast('Adicione pelo menos um exercício.', 'err'); return; }
    d.updatedAt = Date.now();
    upsert({ ...d });
    draftRef.dirty = false;
    toast('Treino salvo.', 'ok');
    nav.goBack();
  };

  const back = () => {
    if (draftRef.dirty) openModal({ type: 'unsaved' });
    else nav.goBack();
  };

  const techs = [...new Set(d.items.map((i) => i.tech))];

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView
        contentContainerStyle={{ padding: S.lg, paddingBottom: insets.bottom + 40, gap: 12, maxWidth: 1100, width: '100%', alignSelf: 'center' }}
        showsVerticalScrollIndicator={false}
      >
        <Row gap={12}>
          <IconBtn name="arrow-back" onPress={back} />
          <View style={{ flex: 1 }}>
            <Row gap={7}>
              <Kicker>{route.params?.id ? 'editando treino' : 'novo treino'}</Kicker>
              {dirty && <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: C.orange }} />}
            </Row>
            <Input
              value={d.title}
              onChangeText={(v) => { d.title = v; touch(); }}
              placeholder="Nome do treino — ex.: Treino A — Peito"
              style={{ fontFamily: F.disp, fontSize: 18, backgroundColor: 'transparent', borderColor: 'transparent', paddingHorizontal: 0, marginTop: 2 }}
            />
          </View>
        </Row>

        <Card>
          <Kicker>configuração</Kicker>
          <View style={{ gap: 12, marginTop: 12 }}>
            <Field label="Aluno">
              <Select
                value={d.studentId || ''}
                onChange={(v) => { d.studentId = v || null; touch(); }}
                options={[{ value: '', label: 'Modelo (sem aluno)' }, ...students.map((s) => ({ value: s.id, label: s.name }))]}
                placeholder="Modelo (sem aluno)"
              />
            </Field>
            <Field label="Foco">
              <Input value={d.focus} onChangeText={(v) => { d.focus = v; touch(); }} placeholder="Hipertrofia, Força…" />
            </Field>
            <Field label="Descrição">
              <Input value={d.desc} onChangeText={(v) => { d.desc = v; touch(); }} placeholder="Orientações gerais do treino…" multiline style={{ minHeight: 64, textAlignVertical: 'top' }} />
            </Field>
          </View>
          <Row gap={7} style={{ marginTop: 14, flexWrap: 'wrap' }}>
            <Chip label={d.items.length + ' exercícios'} />
            <Chip label={'~' + estMinutes(d.items) + ' min'} icon="time-outline" />
            <Chip label="vídeo em todos" icon="videocam-outline" color={C.green} filled />
          </Row>
          <Row gap={6} style={{ marginTop: 10, flexWrap: 'wrap' }}>{techs.map((t) => <TechBadge key={t} tech={t} small />)}</Row>
          <View style={{ gap: 9, marginTop: 16 }}>
            <Btn label="Salvar treino" icon="checkmark" variant="orange" onPress={save} />
            <Btn label="Prévia como aluno" icon="eye-outline" onPress={() => {
              if (!d.items.length) { toast('Adicione exercícios para ver a prévia.', 'err'); return; }
              start({ ...d, title: d.title || 'Prévia do treino' }, true);
            }} />
          </View>
        </Card>

        <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <Text style={T.h2}>Exercícios</Text>
          <Btn label="Adicionar" icon="add" size="sm" onPress={() => openModal({ type: 'picker' })} />
        </Row>
        {d.items.length > 0 && <Text style={[T.tiny, { marginTop: -6 }]}>Segure e arraste pela alça para reordenar.</Text>}

        {d.items.length === 0 ? (
          <Card>
            <View style={{ alignItems: 'center', paddingVertical: 30, gap: 10 }}>
              <Ionicons name="barbell-outline" size={28} color={C.dim} />
              <Text style={T.h3}>Treino vazio</Text>
              <Text style={[T.small, { textAlign: 'center' }]}>Adicione exercícios — cada um já vem com demo em vídeo animada.</Text>
              <Btn label="Adicionar exercício" icon="add" variant="orange" onPress={() => openModal({ type: 'picker' })} />
            </View>
          </Card>
        ) : d.items.map((item, idx) => (
          <ExerciseItem key={item.eid} item={item} idx={idx} patch={patchItem} />
        ))}

        {d.items.length > 0 && (
          <View style={{ marginTop: 12 }}>
            <Btn label="+ Adicionar exercício" icon="add" variant="orange" onPress={() => openModal({ type: 'picker' })} />
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function ExerciseItem({ item, idx, patch }) {
  const ex = exById(item.exId);
  return (
    <View style={bs.item}>
      <Row gap={9} style={{ flexWrap: 'wrap', alignItems: 'center' }}>
        <View style={bs.num}><Text style={[T.monoB, { color: C.orange, fontSize: 11 }]}>{idx + 1}</Text></View>
        <View style={{ flex: 1, minWidth: 120 }}>
          <Text style={[T.h3, { fontSize: 14 }]} numberOfLines={2}>{ex.name}</Text>
          <Text style={[T.label, { marginTop: 2, fontSize: 9 }]}>{ex.group} · {ex.equip}{item.params?.video ? ' · vídeo' : ''}</Text>
        </View>
        <IconBtn name="videocam-outline" size={32} onPress={() => openModal({ type: 'demo', exId: item.exId, itemIndex: idx })} />
        <IconBtn name="trash-outline" size={32} color={C.red} onPress={() => { draftRef.current.items.splice(idx, 1); draftRef.dirty = true; }} />
      </Row>

      <View style={{ marginTop: 12 }}>
        <Select
          value={item.tech}
          onChange={(v) => patch(idx, { tech: v })}
          options={TECH_KEYS.map((t) => ({ value: t, label: TECHS[t].name }))}
        />
      </View>

      <ParamGrid item={item} idx={idx} patch={patch} />

      <Row gap={9} style={{ marginTop: 13, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.line, borderStyle: 'dashed', flexWrap: 'wrap' }}>
        <TechSig tech={item.tech} w={34} />
        <Text style={[T.small, { flex: 1, fontSize: 12 }]}>{flowText(item)}</Text>
      </Row>
    </View>
  );
}

function NumField({ label, value, onChange, k }) {
  const [min, max, step] = RANGE[k] || [0, 999, 1];
  const [txt, setTxt] = React.useState(String(value));
  React.useEffect(() => setTxt(String(value)), [value]);
  return (
    <View style={{ width: '31%', minWidth: 96, flexGrow: 1, gap: 5 }}>
      <Text style={[T.label, { fontSize: 9 }]}>{label}</Text>
      <Input
        value={txt}
        keyboardType="numeric"
        onChangeText={setTxt}
        onEndEditing={() => {
          let v = parseFloat(txt.replace(',', '.'));
          if (isNaN(v)) v = min;
          v = Math.min(max, Math.max(min, v));
          setTxt(String(v));
          onChange(v);
        }}
        style={{ paddingVertical: 8, paddingHorizontal: 10, fontSize: 13.5 }}
      />
    </View>
  );
}

function ParamGrid({ item, idx, patch }) {
  const N = (k, label) => (
    <NumField key={k} k={k} label={label} value={item[k]} onChange={(v) => {
      const p = { [k]: v };
      if (k === 'repsMin' && v > item.repsMax) p.repsMax = v;
      if (k === 'repsMax' && v < item.repsMin) p.repsMin = v;
      if (k === 'miniMin' && v > item.miniMax) p.miniMax = v;
      if (k === 'miniMax' && v < item.miniMin) p.miniMin = v;
      patch(idx, p);
    }} />
  );

  const fields = [];
  switch (item.tech) {
    case 'normal': fields.push(N('sets', 'Séries'), N('repsMin', 'Reps mín'), N('repsMax', 'Reps máx'), N('load', 'Carga kg'), N('rest', 'Descanso s')); break;
    case 'drop': fields.push(N('sets', 'Séries'), N('repsMin', 'Reps mín'), N('repsMax', 'Reps máx'), N('load', 'Carga inicial'), N('drops', 'Quedas'), N('dropPct', 'Redução %'), N('swap', 'Troca s'), N('rest', 'Descanso s')); break;
    case 'rp': fields.push(N('sets', 'Séries'), N('repsMin', 'Reps mín'), N('repsMax', 'Reps máx'), N('load', 'Carga kg'), N('pauses', 'Pausas'), N('pauseSec', 'Pausa s'), N('miniMin', 'Mini mín'), N('miniMax', 'Mini máx'), N('rest', 'Descanso s')); break;
    case 'bi': fields.push(N('sets', 'Rounds'), N('repsMin', 'Reps A1'), N('load', 'Carga A1'), N('repsB', 'Reps A2'), N('loadB', 'Carga A2'), N('swap', 'Troca s'), N('rest', 'Descanso s')); break;
    case 'iso': fields.push(N('sets', 'Séries'), N('hold', 'Segurar s'), N('rest', 'Descanso s')); break;
    case 'amrap': fields.push(N('sets', 'Séries'), N('dur', 'Tempo s'), N('load', 'Carga kg'), N('rest', 'Descanso s')); break;
  }

  return (
    <View style={{ marginTop: 12, gap: 10 }}>
      {item.tech === 'bi' && (
        <Field label="Exercício A2 (sem descanso)">
          <Select value={item.partnerId} onChange={(v) => patch(idx, { partnerId: v })} options={LIB.map((e) => ({ value: e.id, label: e.name }))} />
        </Field>
      )}
      <Row gap={8} style={{ flexWrap: 'wrap' }}>{fields}</Row>

      <Field label="Vídeo do exercício (URL .mp4 — vazio = demo animada)">
        <Input
          value={item.params?.video || ''}
          onChangeText={(v) => patch(idx, { params: { ...item.params, video: v } })}
          placeholder="https://seu-projeto.supabase.co/storage/v1/object/public/exercise-videos/…mp4"
          autoCapitalize="none"
          keyboardType="url"
          style={{ fontSize: 12.5 }}
        />
      </Field>

      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {['Excêntrica s', 'Pausa s', 'Concêntrica s', 'Descanso s'].map((l, i) => (
          <View key={l} style={{ width: '22%', minWidth: 74, flexGrow: 1, gap: 5 }}>
            <Text style={[T.label, { fontSize: 9 }]}>{l}</Text>
            <Input
              value={String(item.tempo[i])}
              keyboardType="numeric"
              onChangeText={(v) => {
                const n = Math.min(6, Math.max(0, parseInt(v || '0', 10) || 0));
                const t = [...item.tempo]; t[i] = n;
                patch(idx, { tempo: t });
              }}
              style={{ paddingVertical: 8, paddingHorizontal: 10, fontSize: 13.5 }}
            />
          </View>
        ))}
      </Row>
    </View>
  );
}

const bs = StyleSheet.create({
  item: { backgroundColor: C.s1, borderWidth: 1, borderColor: C.line, borderRadius: R.lg, padding: 15 },
  num: { width: 26, height: 26, borderRadius: 8, backgroundColor: alpha(C.orange, 0.1), borderWidth: 1, borderColor: alpha(C.orange, 0.3), alignItems: 'center', justifyContent: 'center' },
});
 + "" + ;
fs.writeFileSync('src/screens/coach/Builder.tsx', content, 'utf8');
console.log('✅ Builder.tsx escrito com sucesso');
