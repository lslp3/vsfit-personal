import React from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F, R, S, T, alpha } from '../../theme';
import { generateUUID, useApp } from '../../state/appStore';
import { useExec } from '../../state/execStore';
import { openModal, toast } from '../../state/uiStore';
import { TECHS, TECH_KEYS, estMinutes, exById, flowText } from '../../domain/library';
import { Technique, Workout, WorkoutItem, WORKOUT_DAYS } from '../../domain/types';
import { Btn, Card, Chip, Field, IconBtn, Input, Kicker, Row, Select, TechBadge, TechSig } from '../../components/ui';
import { VIDEO_MAP, getImageUrl } from '../../data/videoMap';
import { useBuilder } from '../../state/builderStore';

const RANGE: Record<string, [number, number, number]> = {
  sets: [1, 8, 1], repsMin: [1, 50, 1], repsMax: [1, 50, 1], load: [0, 600, 2.5], rest: [15, 300, 5],
  drops: [2, 5, 1], dropPct: [5, 40, 5], swap: [4, 30, 1], pauses: [1, 5, 1], pauseSec: [5, 40, 5],
  miniMin: [1, 20, 1], miniMax: [1, 20, 1], repsB: [1, 50, 1], loadB: [0, 600, 2.5], hold: [10, 120, 5], dur: [20, 180, 5],
};

export function makeDraft(id?: string, studentId?: string): Workout {
  const existing = id ? useApp.getState().workouts.find((w) => w.id === id) : null;
  if (existing) return JSON.parse(JSON.stringify(existing));
  return { id: generateUUID(), title: '', focus: 'Hipertrofia', studentId: studentId ?? null, dayOfWeek: null, desc: '', updatedAt: Date.now(), items: [] };
}

export default function Builder() {
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const insets = useSafeAreaInsets();
  const students = useApp((s) => s.students);
  const upsert = useApp((s) => s.upsertWorkout);
  const start = useExec((s) => s.start);
  const d = useBuilder((s) => s.draft);
  const dirty = useBuilder((s) => s.dirty);
  const setDraft = useBuilder((s) => s.setDraft);
  const updateDraft = useBuilder((s) => s.updateDraft);
  const setDirty = useBuilder((s) => s.setDirty);
  const [expandedItemId, setExpandedItemId] = React.useState<string | null>(null);
  const previousItemCount = React.useRef(d?.items.length ?? 0);

  React.useLayoutEffect(() => {
    setDraft(makeDraft(route.params?.id, route.params?.studentId));
    setExpandedItemId(null);
    previousItemCount.current = 0;
  }, [route.params?.id, route.params?.studentId]);

  React.useEffect(() => {
    if (d && d.items.length > previousItemCount.current) {
      setExpandedItemId(d.items[d.items.length - 1]?.eid ?? null);
    }
    previousItemCount.current = d?.items.length ?? 0;
  }, [d?.items]);

  if (!d) return null;

  const patchItem = (i: number, p: Partial<WorkoutItem>) =>
    updateDraft((draft) => ({ ...draft, items: draft.items.map((item, index) => index === i ? { ...item, ...p } : item) }));

  const save = async () => {
    if (!d.title.trim()) { toast('Dê um nome ao treino antes de salvar.', 'err'); return; }
    if (!d.dayOfWeek) { toast('Selecione o dia da semana deste treino.', 'err'); return; }
    if (!d.items.length) { toast('Adicione pelo menos um exercício.', 'err'); return; }
    try {
      await upsert({ ...d, updatedAt: Date.now() });
      setDirty(false);
      toast('Treino salvo.', 'ok');
      nav.goBack();
    } catch (error: any) {
      toast(error.message || 'Não foi possível salvar o treino.', 'err');
    }
  };

  const back = () => { if (dirty) openModal({ type: 'unsaved' }); else nav.goBack(); };
  const techs = [...new Set(d.items.map((i) => i.tech))];
  const withVideo = d.items.filter((i) => VIDEO_MAP[i.exId] || i.video).length;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView
        contentContainerStyle={{ padding: S.lg, paddingBottom: insets.bottom + 40, gap: 12, maxWidth: 1100, width: '100%', alignSelf: 'center' }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Row gap={12}>
          <IconBtn name="arrow-back" onPress={back} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Row gap={7}>
              <Kicker>{route.params?.id ? 'editando treino' : 'novo treino'}</Kicker>
              {dirty && <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: C.orange }} />}
            </Row>
            <Input
              value={d.title}
              onChangeText={(v) => updateDraft((draft) => ({ ...draft, title: v }))}
              placeholder="Nome do treino"
              numberOfLines={1}
              style={{ fontFamily: F.disp, fontSize: 18, backgroundColor: 'transparent', borderColor: 'transparent', paddingHorizontal: 0, marginTop: 2 }}
            />
          </View>
        </Row>

        <Card>
          <Kicker>configuração</Kicker>
          <View style={{ gap: 12, marginTop: 12 }}>
            <Field label="Aluno">
              <Select
                value={d.studentId ?? ''}
                onChange={(v) => updateDraft((draft) => ({ ...draft, studentId: v || null }))}
                options={[{ value: '', label: 'Modelo (sem aluno)' } as any, ...students.map((s) => ({ value: s.id, label: s.name }))]}
                placeholder="Modelo (sem aluno)"
              />
            </Field>
            <Field label="Dia do treino">
              <Select
                value={d.dayOfWeek ?? ''}
                onChange={(v) => updateDraft((draft) => ({ ...draft, dayOfWeek: v }))}
                options={WORKOUT_DAYS.map((day) => ({ value: day.value, label: day.label }))}
                placeholder="Selecione o dia da semana"
              />
            </Field>
            <Field label="Foco">
              <Input value={d.focus} onChangeText={(v) => updateDraft((draft) => ({ ...draft, focus: v }))} placeholder="Hipertrofia, Força…" />
            </Field>
            <Field label="Descrição">
              <Input value={d.desc} onChangeText={(v) => updateDraft((draft) => ({ ...draft, desc: v }))} placeholder="Orientações gerais do treino…" multiline style={{ minHeight: 64, textAlignVertical: 'top' }} />
            </Field>
          </View>
          <Row gap={7} style={{ marginTop: 14, flexWrap: 'wrap' }}>
            <Chip label={d.items.length + ' exercícios'} />
            {d.items.length > 0 && <Chip label={'~' + estMinutes(d.items) + ' min'} icon="time-outline" />}
            {d.items.length > 0 && <Chip label={withVideo + ' com vídeo'} icon="videocam-outline" color={withVideo > 0 ? C.green : C.amber} filled />}
          </Row>
          <Row gap={6} style={{ marginTop: 10, flexWrap: 'wrap' }}>{techs.map((t) => <TechBadge key={t} tech={t} small />)}</Row>
          <Row gap={9} style={{ marginTop: 16, flexWrap: 'wrap' }}>
            <Btn label="Salvar treino" icon="checkmark" variant="orange" style={{ flex: 1, minWidth: 150 }} onPress={save} />
            <Btn label="Prévia como aluno" icon="eye-outline" style={{ flex: 1, minWidth: 150 }} onPress={() => {
              if (!d.items.length) { toast('Adicione exercícios para ver a prévia.', 'err'); return; }
              start({ ...d, title: d.title || 'Prévia do treino' }, true);
            }} />
          </Row>
        </Card>

        <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <Text style={T.h2}>Exercícios</Text>
          <Btn label="Adicionar" icon="add" size="sm" onPress={() => openModal({ type: 'picker' })} />
        </Row>

        {d.items.length === 0 ? (
          <Card>
            <View style={{ alignItems: 'center', paddingVertical: 30, gap: 10 }}>
              <Ionicons name="barbell-outline" size={28} color={C.dim} />
              <Text style={T.h3}>Treino vazio</Text>
              <Text style={[T.small, { textAlign: 'center' }]}>Adicione exercícios — o vídeo toca automaticamente da biblioteca.</Text>
              <Btn label="Adicionar exercício" icon="add" variant="orange" style={{ alignSelf: 'center' }} onPress={() => openModal({ type: 'picker' })} />
            </View>
          </Card>
        ) : d.items.map((item, idx) => (
          <ExerciseItem
            key={item.eid}
            item={item}
            idx={idx}
            patch={patchItem}
            expanded={expandedItemId === item.eid}
            onToggle={() => setExpandedItemId((current) => current === item.eid ? null : item.eid)}
          />
        ))}

        {d.items.length > 0 && (
          <View style={{ marginTop: 12 }}>
            <Btn label="+ Adicionar exercício" icon="add" variant="orange" style={{ alignSelf: 'stretch' }} onPress={() => openModal({ type: 'picker' })} />
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function ExerciseItem({ item, idx, patch, expanded, onToggle }: {
  item: WorkoutItem;
  idx: number;
  patch: (i: number, p: Partial<WorkoutItem>) => void;
  expanded: boolean;
  onToggle: () => void;
}) {
  const ex = exById(item.exId);
  return (
    <View style={bs.item}>
      <Row gap={9} style={{ alignItems: 'center' }}>
        <ExerciseThumb exId={item.exId} />
        <Pressable onPress={onToggle} style={{ flex: 1, minWidth: 0, paddingVertical: 3 }}>
          <Text style={[T.h3, { fontSize: 14 }]} numberOfLines={1}>{ex.name}</Text>
          <Text style={[T.small, { marginTop: 2, fontSize: 11 }]} numberOfLines={1}>
            {TECHS[item.tech].short} · {exerciseSummary(item)}
          </Text>
        </Pressable>
        <IconBtn name="videocam-outline" size={32} onPress={() => openModal({ type: 'demo', exId: item.exId, itemIndex: idx })} />
        <IconBtn name="trash-outline" size={32} color={C.red} onPress={() => {
          useBuilder.getState().updateDraft((draft) => ({ ...draft, items: draft.items.filter((_, i) => i !== idx) }));
        }} />
        <Pressable onPress={onToggle} accessibilityLabel={expanded ? 'Recolher exercício' : 'Editar exercício'}>
          <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={19} color={C.mut} />
        </Pressable>
      </Row>

      {expanded && (
        <>
          <View style={{ marginTop: 12 }}>
            <Select<Technique> value={item.tech} onChange={(v) => patch(idx, { tech: v })} options={TECH_KEYS.map((t) => ({ value: t, label: TECHS[t].name }))} />
          </View>
          <ParamGrid item={item} idx={idx} patch={patch} />
          <Row gap={9} style={{ marginTop: 13, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.line, borderStyle: 'dashed', flexWrap: 'wrap' }}>
            <TechSig tech={item.tech} w={34} />
            <Text style={[T.small, { flex: 1, fontSize: 12 }]}>{flowText(item)}</Text>
          </Row>
        </>
      )}
    </View>
  );
}

function ExerciseThumb({ exId }: { exId: string }) {
  const [failed, setFailed] = React.useState(false);
  const imageUrl = getImageUrl(exId);

  if (!imageUrl || failed) {
    return (
      <View style={bs.thumbFallback}>
        <Ionicons name="barbell-outline" size={22} color={C.dim} />
      </View>
    );
  }

  return (
    <Image
      source={{ uri: imageUrl }}
      style={bs.thumb}
      resizeMode="cover"
      onError={() => setFailed(true)}
      accessibilityLabel={`Imagem de ${exById(exId).name}`}
    />
  );
}

function exerciseSummary(item: WorkoutItem) {
  if (item.tech === 'bi') return `${item.sets} rounds · A1 ${item.repsMin} reps · A2 ${item.repsB} reps`;
  if (item.tech === 'iso') return `${item.sets} séries · ${item.hold}s isometria`;
  if (item.tech === 'amrap') return `${item.sets} séries · ${item.dur}s`;
  const reps = item.repsMin === item.repsMax ? `${item.repsMin}` : `${item.repsMin}–${item.repsMax}`;
  return `${item.sets} séries · ${reps} reps · ${item.load} kg`;
}

function NumField({ label, value, onChange, k }: { label: string; value: number; onChange: (v: number) => void; k: string }) {
  const [min, max] = RANGE[k] ?? [0, 999, 1];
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

function ParamGrid({ item, idx, patch }: { item: WorkoutItem; idx: number; patch: (i: number, p: Partial<WorkoutItem>) => void }) {
  const N = (k: keyof WorkoutItem, label: string) => (
    <NumField key={k as string} k={k as string} label={label} value={item[k] as number} onChange={(v) => {
      const p: any = { [k]: v };
      if (k === 'repsMin' && v > item.repsMax) p.repsMax = v;
      if (k === 'repsMax' && v < item.repsMin) p.repsMin = v;
      if (k === 'miniMin' && v > item.miniMax) p.miniMax = v;
      if (k === 'miniMax' && v < item.miniMin) p.miniMin = v;
      patch(idx, p);
    }} />
  );
  const fields: React.ReactNode[] = [];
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
          <Btn
            label="Selecionar A2"
            icon="barbell-outline"
            variant="ghost"
            full
            onPress={() => openModal({ type: 'partnerPicker', itemIndex: idx })}
          />
          <View style={{ marginTop: 8, padding: 12, borderRadius: R.sm, backgroundColor: C.s2, borderWidth: 1, borderColor: C.line }}>
            <Text style={[T.label, { color: C.orange, fontSize: 10 }]}>EXERCÍCIO A2 SELECIONADO</Text>
            <Text style={[T.h3, { marginTop: 4, fontSize: 16 }]}>{exById(item.partnerId).name}</Text>
          </View>
        </Field>
      )}
      <Row gap={8} style={{ flexWrap: 'wrap' }}>{fields}</Row>
    </View>
  );
}

const bs = StyleSheet.create({
  item: { backgroundColor: C.s1, borderWidth: 1, borderColor: C.line, borderRadius: R.lg, padding: 15 },
  thumb: { width: 54, height: 54, borderRadius: R.sm, backgroundColor: C.s2, borderWidth: 1, borderColor: C.line2 },
  thumbFallback: { width: 54, height: 54, borderRadius: R.sm, backgroundColor: C.s2, borderWidth: 1, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
});
