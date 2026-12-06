import React from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { F, alpha } from '../../theme';
import { generateUUID, useApp } from '../../state/appStore';
import { useExec } from '../../state/execStore';
import { openModal, toast } from '../../state/uiStore';
import { DEFAULT_TEMPO, GOALS, TECHS, TECH_KEYS, estMinutes, exById, flowText, setExerciseCatalog } from '../../domain/library';
import { loadExerciseCatalog, loadExerciseIds } from '../../data/exerciseCatalog';
import { Technique, Workout, WorkoutItem, WORKOUT_DAYS } from '../../domain/types';
import { VIDEO_MAP, getImageUrl } from '../../data/videoMap';
import { useBuilder } from '../../state/builderStore';

const RANGE: Record<string, [number, number, number]> = {
  sets: [1, 8, 1], repsMin: [1, 50, 1], repsMax: [1, 50, 1], load: [0, 600, 2.5], rest: [15, 300, 5],
  drops: [2, 5, 1], dropPct: [5, 40, 5], swap: [4, 30, 1], pauses: [1, 5, 1], pauseSec: [5, 40, 5],
  miniMin: [1, 20, 1], miniMax: [1, 20, 1], repsB: [1, 50, 1], loadB: [0, 600, 2.5], hold: [10, 120, 5], dur: [20, 180, 5],
};

const TEMPO_PHASES = [
  { short: 'EXC', label: 'Excêntrica', color: '#22C55E' },
  { short: 'PAUSA', label: 'Pausa', color: '#8E8E93' },
  { short: 'CON', label: 'Concêntrica', color: '#E8112D' },
  { short: 'DESC', label: 'Descanso', color: '#6B7280' },
] as const;

export function makeDraft(id?: string, studentId?: string, programId?: string | null): Workout {
  const existing = id ? useApp.getState().workouts.find((w) => w.id === id) : null;
  if (existing) {
    const copy = JSON.parse(JSON.stringify(existing)) as Workout;
    return {
      ...copy,
      items: copy.items.map((item) => {
        const technique = TECHS[item.tech] && (item.tech !== 'bi' || item.partnerId) ? item.tech : 'normal';
        return { ...item, tech: technique, tempo: item.tempo ?? DEFAULT_TEMPO };
      }),
    };
  }
  return {
    id: generateUUID(), title: '', focus: 'Hipertrofia', studentId: studentId ?? null,
    programId: programId ?? null, dayOfWeek: null, desc: '', updatedAt: Date.now(), items: [],
  };
}

export default function Builder() {
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const insets = useSafeAreaInsets();
  const students = useApp((s) => s.students);
  const subscriptionTier = useApp((s) => s.coach.subscriptionTier);
  const canUseAdvanced = subscriptionTier === 'pro' || subscriptionTier === 'premium';
  const canUseNotes = canUseAdvanced;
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
    setDraft(makeDraft(route.params?.id, route.params?.studentId, route.params?.programId));
    setExpandedItemId(null);
    previousItemCount.current = 0;
    // Novo treino: atualiza a biblioteca antes de qualquer selecao, sem cache.
    if (!route.params?.id) {
      loadExerciseCatalog().then(setExerciseCatalog).catch(() => {});
    }
  }, [route.params?.id, route.params?.studentId, route.params?.programId]);

  React.useEffect(() => {
    if (d && d.items.length > previousItemCount.current) {
      setExpandedItemId(d.items[d.items.length - 1]?.eid ?? null);
    }
    previousItemCount.current = d?.items.length ?? 0;
  }, [d?.items]);

  if (!d) return null;

  const patchItem = (i: number, p: Partial<WorkoutItem>) => {
    if (!canUseAdvanced && p.tech && p.tech !== 'normal') {
      openModal({ type: 'techPaywall' });
      return;
    }
    updateDraft((draft) => ({ ...draft, items: draft.items.map((item, index) => index === i ? { ...item, ...p } : item) }));
  };

  const save = async () => {
    if (!d.title.trim()) { toast('Dê um nome ao treino antes de salvar.', 'err'); return; }
    if (!d.dayOfWeek) { toast('Selecione o dia da semana deste treino.', 'err'); return; }
    if (!d.items.length) { toast('Adicione pelo menos um exercício.', 'err'); return; }

    const malformed = d.items.some((item) => (
      typeof item.exId !== 'string' || !item.exId.trim()
    ));
    if (malformed) { toast('Exercício inválido detectado', 'err'); return; }

    try {
      // Consulta atual de `exercises` (sem cache): a FK de workout_items e aqui.
      const validIds = await loadExerciseIds();
      if (d.items.some((item) => !validIds.has(item.exId))) {
        toast('Exercício inválido detectado', 'err');
        return;
      }
      await upsert({
        ...d,
        programId: d.programId ?? route.params?.programId ?? null,
        updatedAt: Date.now(),
      });
      setDirty(false);
      toast('Treino salvo.', 'ok');
      nav.goBack();
    } catch (error: any) {
      if (error?.code === '23503') {
        toast('Erro ao salvar: Um dos exercícios selecionados não foi encontrado no banco. Tente recarregar a biblioteca.', 'err');
      } else {
        toast(error.message || 'Não foi possível salvar o treino.', 'err');
      }
    }
  };

  const back = () => { if (dirty) openModal({ type: 'unsaved' }); else nav.goBack(); };
  const withVideo = d.items.filter((i) => VIDEO_MAP[i.exId] || i.video).length;
  const focusOptions = [...new Set([...GOALS, d.focus].filter(Boolean))].map((value) => ({ value, label: value }));
  const headerTitle = d.title.trim() || (route.params?.id ? 'Editar treino' : 'Novo treino');

  const preview = () => {
    if (!d.items.length) { toast('Adicione exercícios para ver a prévia.', 'err'); return; }
    start({ ...d, title: d.title || 'Prévia do treino' }, true);
  };

  return (
    <View style={[bs.root, { paddingTop: insets.top + 8 }]}>
      <View style={bs.header}>
        <Pressable
          onPress={back}
          accessibilityRole="button"
          accessibilityLabel="Voltar"
          hitSlop={8}
          style={({ pressed }) => [bs.backButton, pressed && bs.pressed]}
        >
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </Pressable>
        <View style={bs.headerCopy}>
          <Text style={bs.headerTitle} numberOfLines={1}>{headerTitle}</Text>
          <View style={bs.statusRow}>
            {dirty ? (
              <View style={bs.statusDot} />
            ) : (
              <Ionicons name="checkmark-circle" size={13} color="#22C55E" />
            )}
            <Text style={dirty ? bs.statusPending : bs.statusSaved}>
              {dirty ? 'Alterações não salvas' : 'Salvo'}
            </Text>
          </View>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={bs.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={bs.configCard}>
          <View style={bs.fieldBlock}>
            <Text style={bs.fieldLabel}>Nome do treino</Text>
            <TextInput
              value={d.title}
              onChangeText={(v) => updateDraft((draft) => ({ ...draft, title: v }))}
              placeholder="Nome do treino"
              placeholderTextColor="#8E8E93"
              accessibilityLabel="Nome do treino"
              style={bs.nameInput}
            />
          </View>

          <View style={bs.configRow}>
            <View style={[bs.fieldBlock, bs.fieldStudent]}>
              <Text style={bs.fieldLabel}>Aluno</Text>
              <Dropdown<string>
                value={d.studentId ?? ''}
                onChange={(v) => updateDraft((draft) => ({ ...draft, studentId: v || null }))}
                options={[
                  { value: '', label: 'Modelo (sem aluno)' },
                  ...students.map((student) => ({ value: student.id, label: student.name })),
                ]}
                placeholder="Modelo (sem aluno)"
              />
            </View>
            <View style={[bs.fieldBlock, bs.fieldFocus]}>
              <Text style={bs.fieldLabel}>Foco</Text>
              <Dropdown<string>
                value={d.focus}
                onChange={(v) => updateDraft((draft) => ({ ...draft, focus: v }))}
                options={focusOptions}
                placeholder="Hipertrofia"
              />
            </View>
          </View>

          <View style={bs.configRow}>
            <View style={[bs.fieldBlock, bs.fieldDay]}>
              <Text style={bs.fieldLabel}>Dia</Text>
              <Dropdown<string>
                value={d.dayOfWeek ?? ''}
                onChange={(v) => updateDraft((draft) => ({ ...draft, dayOfWeek: v as Workout['dayOfWeek'] }))}
                options={WORKOUT_DAYS.map((day) => ({ value: day.value, label: day.label.replace('-feira', '') }))}
                maxHeight={320}
                placeholder="Dia da semana"
              />
            </View>
          </View>

          <View style={bs.fieldBlock}>
            <Text style={bs.fieldLabel}>Observações técnicas</Text>
            {canUseNotes ? (
              <TextInput
                value={d.desc}
                onChangeText={(v) => updateDraft((draft) => ({ ...draft, desc: v }))}
                placeholder="Controle o movimento. Sinta cada fase."
                placeholderTextColor="#8E8E93"
                multiline
                textAlignVertical="top"
                accessibilityLabel="Descrição do treino"
                style={bs.descriptionInput}
              />
            ) : (
              <Pressable
                onPress={() => openModal({ type: 'notesPaywall' })}
                accessibilityRole="button"
                accessibilityLabel="Notas técnicas exclusivas do Pro"
                style={({ pressed }) => [bs.notesLocked, pressed && bs.notesLockedPressed]}
              >
                <View style={bs.notesLockedContent} pointerEvents="none">
                  <TextInput
                    value={d.desc}
                    onChangeText={() => {}}
                    editable={false}
                    multiline
                    textAlignVertical="top"
                    style={bs.descriptionInput}
                  />
                </View>
                <View style={bs.notesLockedOverlay}>
                  <Ionicons name="lock-closed" size={16} color="#E8112D" />
                  <Text style={bs.notesLockedLabel}>Notas técnicas exclusivas do Pro</Text>
                </View>
              </Pressable>
            )}
          </View>

          <View style={bs.summaryRow}>
            <View style={bs.summaryBadge}><Text style={bs.summaryLabel}>{d.items.length} exercícios</Text></View>
            {d.items.length > 0 && (
              <View style={bs.summaryBadge}><Text style={bs.summaryLabel}>~{estMinutes(d.items)} min</Text></View>
            )}
            <View style={[bs.summaryBadge, withVideo > 0 ? bs.summaryVideoOk : bs.summaryVideoBad]}>
              <Text style={[bs.summaryLabel, withVideo > 0 ? bs.summaryVideoOkLabel : bs.summaryVideoBadLabel]}>
                {withVideo} com vídeo
              </Text>
            </View>
          </View>
        </View>

        <View style={bs.exercisesHeader}>
          <Text style={bs.exercisesTitle}>Exercícios</Text>
          <Pressable
            onPress={() => openModal({ type: 'picker' })}
            accessibilityRole="button"
            accessibilityLabel="Adicionar exercícios"
            hitSlop={8}
            style={({ pressed }) => [bs.addExerciseButton, pressed && bs.pressed]}
          >
            <Ionicons name="add" size={20} color="#FFFFFF" />
          </Pressable>
        </View>

        {d.items.length === 0 ? (
          <View style={bs.emptyCard}>
            <Ionicons name="barbell-outline" size={28} color="#8E8E93" />
            <Text style={bs.emptyTitle}>Treino vazio</Text>
            <Text style={bs.emptyBody}>
              Adicione exercícios — o vídeo toca automaticamente da biblioteca.
            </Text>
            <Pressable
              onPress={() => openModal({ type: 'picker' })}
              accessibilityRole="button"
              style={({ pressed }) => [bs.secondaryButton, pressed && bs.pressed]}
            >
              <Text style={bs.secondaryButtonLabel}>Adicionar exercício</Text>
            </Pressable>
          </View>
        ) : d.items.map((item, idx) => (
          <ExerciseItem
            key={item.eid}
            item={item}
            idx={idx}
            patch={patchItem}
            expanded={expandedItemId === item.eid}
            canUseAdvanced={canUseAdvanced}
            onUpgrade={() => openModal({ type: 'techPaywall' })}
            onToggle={() => setExpandedItemId((current) => current === item.eid ? null : item.eid)}
          />
        ))}
      </ScrollView>

      <View style={[bs.footer, { paddingBottom: Math.max(12, insets.bottom + 8) }]}>
        <Pressable
          onPress={save}
          accessibilityRole="button"
          style={({ pressed }) => [bs.primaryButton, pressed && bs.pressed]}
        >
          <Text style={bs.primaryButtonLabel}>Salvar treino</Text>
        </Pressable>
        <Pressable
          onPress={preview}
          accessibilityRole="button"
          style={({ pressed }) => [bs.secondaryButton, bs.footerSecondary, pressed && bs.pressed]}
        >
          <Text style={bs.secondaryButtonLabel}>Prévia como aluno</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Dropdown<T extends string>({ value, options, onChange, placeholder, lockedValues, onLocked, maxHeight }: {
  value: T | '';
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  placeholder?: string;
  lockedValues?: ReadonlySet<T>;
  onLocked?: (v: T) => void;
  maxHeight?: number;
}) {
  const [open, setOpen] = React.useState(false);
  const current = options.find((option) => option.value === value);

  return (
    <View style={[bs.dropdownWrap, open && bs.dropdownWrapOpen]}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [bs.fieldBox, pressed && bs.pressed]}
      >
        <Text style={[bs.fieldValue, !current && bs.fieldPlaceholder]} numberOfLines={1}>
          {current?.label ?? placeholder ?? 'Selecionar'}
        </Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color="#8E8E93" />
      </Pressable>
      {open && (
        <View style={bs.dropdownList}>
          <ScrollView
            style={[bs.dropdownScroll, maxHeight !== undefined && { maxHeight }]}
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}
          >
            {options.map((option) => {
              const locked = !!lockedValues?.has(option.value);
              return (
                <Pressable
                  key={option.value}
                  onPress={() => {
                    setOpen(false);
                    if (locked) { onLocked?.(option.value); return; }
                    onChange(option.value);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: locked }}
                  style={({ pressed }) => [
                    bs.dropdownOption,
                    locked && bs.dropdownOptionLocked,
                    !locked && pressed && bs.pressed,
                  ]}
                >
                  <Text
                    style={[
                      bs.dropdownOptionLabel,
                      option.value === value && bs.dropdownOptionLabelActive,
                      locked && bs.dropdownOptionLabelLocked,
                    ]}
                    numberOfLines={1}
                  >
                    {option.label}
                  </Text>
                  {locked && (
                    <Ionicons name="lock-closed" size={14} color="#E8112D" style={bs.dropdownLock} />
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const ADVANCED_TECHNIQUES: ReadonlySet<Technique> = new Set(
  TECH_KEYS.filter((tech) => tech !== 'normal'),
);

function ExerciseItem({ item, idx, patch, expanded, canUseAdvanced, onUpgrade, onToggle }: {
  item: WorkoutItem;
  idx: number;
  patch: (i: number, p: Partial<WorkoutItem>) => void;
  expanded: boolean;
  canUseAdvanced: boolean;
  onUpgrade: () => void;
  onToggle: () => void;
}) {
  const ex = exById(item.exId);
  const hasVideo = !!(VIDEO_MAP[item.exId] || item.video);
  const technique = TECHS[item.tech] && (item.tech !== 'bi' || item.partnerId) ? item.tech : 'normal';
  const tech = TECHS[technique];
  const safeItem: WorkoutItem = { ...item, tech: technique, tempo: item.tempo ?? DEFAULT_TEMPO };
  const techColor = tech.color;

  return (
    <View style={bs.itemCard}>
      <View style={bs.itemMain}>
        <ExerciseThumb exId={item.exId} />
        <View style={bs.itemInfo}>
          <Pressable onPress={onToggle} style={({ pressed }) => pressed && bs.pressed}>
            <Text style={bs.itemName} numberOfLines={1}>{ex.name}</Text>
            <View style={bs.metaLine}>
              <Text style={bs.itemMeta} numberOfLines={1}>
                {[ex.group, ex.equip].filter(Boolean).join(' • ')}
              </Text>
              <View style={[bs.videoBadge, hasVideo ? bs.videoBadgeOk : bs.videoBadgeNone]}>
                <Text style={[bs.videoBadgeLabel, hasVideo ? bs.videoBadgeOkLabel : bs.videoBadgeNoneLabel]}>
                  {hasVideo ? 'vídeo ✓' : 'sem vídeo'}
                </Text>
              </View>
            </View>
          </Pressable>

          <View style={bs.techniqueRow}>
            <Pressable onPress={onToggle} style={bs.techniqueLine}>
              <Text style={bs.techniqueLabel} numberOfLines={1}>Técnica: </Text>
              <View style={[bs.techniqueValuePill, { backgroundColor: alpha(techColor, 0.14) }]}>
                <Text style={[bs.techniqueValue, { color: techColor }]} numberOfLines={1}>
                  {tech.name}
                </Text>
              </View>
            </Pressable>

            <View style={bs.itemActions}>
              <Pressable
                onPress={() => openModal({ type: 'demo', exId: item.exId, itemIndex: idx })}
                accessibilityRole="button"
                accessibilityLabel="Ver vídeo do exercício"
                hitSlop={8}
                style={({ pressed }) => [bs.itemAction, pressed && bs.pressed]}
              >
                <Ionicons name="videocam-outline" size={20} color="#8E8E93" />
              </Pressable>
              <Pressable
                onPress={() => useBuilder.getState().updateDraft((draft) => ({
                  ...draft,
                  items: draft.items.filter((_, i) => i !== idx),
                }))}
                accessibilityRole="button"
                accessibilityLabel="Excluir exercício"
                hitSlop={8}
                style={({ pressed }) => [bs.itemAction, pressed && bs.pressed]}
              >
                <Ionicons name="trash-outline" size={20} color="#E8112D" />
              </Pressable>
              <Pressable
                onPress={onToggle}
                accessibilityRole="button"
                accessibilityLabel={expanded ? 'Recolher técnicas' : 'Editar técnicas'}
                hitSlop={8}
                style={({ pressed }) => [bs.itemAction, pressed && bs.pressed]}
              >
                <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color="#8E8E93" />
              </Pressable>
            </View>
          </View>
        </View>
      </View>

      {technique === 'bi' && (
        <View style={bs.nestedExercise}>
          <ExerciseThumb exId={item.partnerId} size={30} />
          <View style={bs.nestedCopy}>
            <Text style={bs.nestedLabel}>Combinado com · A2</Text>
            <Text style={bs.nestedName} numberOfLines={1}>
              {item.partnerId ? exById(item.partnerId).name : 'Selecionar exercício A2'}
            </Text>
          </View>
        </View>
      )}

      {expanded && (
        <View style={bs.techniquePanel}>
          <View style={bs.techniqueHeading}>
            <Text style={bs.fieldLabel}>Técnica</Text>
            {canUseAdvanced ? (
              <View style={bs.proHint}>
                <Ionicons name="checkmark-circle" size={11} color="#22C55E" />
                <Text style={bs.proHintLabelUnlocked}>Pro liberado</Text>
              </View>
            ) : (
              <View style={bs.proHint}>
                <Ionicons name="lock-closed" size={11} color="#E8112D" />
                <Text style={bs.proHintLabel}>Avançadas: Pro</Text>
              </View>
            )}
          </View>
          <Dropdown<Technique>
            value={technique}
            onChange={(v) => patch(idx, { tech: v })}
            options={TECH_KEYS.map((tech) => ({
              value: tech,
              label: TECHS[tech].name,
            }))}
            lockedValues={canUseAdvanced ? undefined : ADVANCED_TECHNIQUES}
            onLocked={onUpgrade}
          />
          <ParamGrid item={item} idx={idx} patch={patch} />
          <View style={bs.tempoSection}>
            <Text style={bs.tempoSectionTitle}>Cadência (segundos)</Text>
            <View style={bs.tempoRow}>
              {TEMPO_PHASES.map(({ short, label, color }, position) => (
                <TempoField
                  key={label}
                  label={short}
                  accessibilityLabel={label}
                  color={color}
                  value={safeItem.tempo[position]}
                  onChange={(value) => {
                    const tempo = [...safeItem.tempo] as WorkoutItem['tempo'];
                    tempo[position] = value;
                    patch(idx, { tempo });
                  }}
                />
              ))}
            </View>
          </View>
          <Text style={bs.flowText}>{flowText(safeItem)}</Text>
        </View>
      )}
    </View>
  );
}

function ExerciseThumb({ exId, size = 44 }: { exId: string; size?: number }) {
  const [failed, setFailed] = React.useState(false);
  const imageUrl = getImageUrl(exId);

  React.useEffect(() => setFailed(false), [exId]);

  if (!imageUrl || failed) {
    return (
      <View style={[bs.thumbFallback, { width: size, height: size }]}>
        <Ionicons name="barbell-outline" size={Math.round(size * 0.45)} color="#6B7280" />
      </View>
    );
  }

  return (
    <Image
      source={{ uri: imageUrl }}
      style={[bs.thumb, { width: size, height: size }]}
      resizeMode="cover"
      onError={() => setFailed(true)}
      accessibilityLabel={`Imagem de ${exById(exId).name}`}
    />
  );
}

function NumField({ label, value, onChange, k }: { label: string; value: number; onChange: (v: number) => void; k: string }) {
  const [min, max] = RANGE[k] ?? [0, 999, 1];
  const [txt, setTxt] = React.useState(String(value));
  React.useEffect(() => setTxt(String(value)), [value]);
  return (
    <View style={bs.paramBox}>
      <TextInput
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
        style={bs.paramInput}
      />
      <Text style={bs.paramLabel} numberOfLines={1}>{label}</Text>
    </View>
  );
}

function TempoField({ label, accessibilityLabel, color, value, onChange }: {
  label: string;
  accessibilityLabel: string;
  color: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const [text, setText] = React.useState(String(value));

  React.useEffect(() => setText(String(value)), [value]);

  return (
    <View style={bs.tempoBox}>
      <TextInput
        value={text}
        keyboardType="numeric"
        maxLength={2}
        onChangeText={setText}
        onEndEditing={() => {
          const parsed = Number.parseInt(text, 10);
          const next = Number.isNaN(parsed) ? value : Math.max(0, Math.min(60, parsed));
          setText(String(next));
          onChange(next);
        }}
        accessibilityLabel={accessibilityLabel}
        style={[bs.tempoInput, { color }]}
      />
      <Text style={bs.tempoLabel}>{label}</Text>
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
    <View style={bs.paramSection}>
      {item.tech === 'bi' && (
        <View style={bs.partnerBlock}>
          <Pressable
            onPress={() => openModal({ type: 'partnerPicker', itemIndex: idx })}
            accessibilityRole="button"
            style={({ pressed }) => [bs.partnerButton, pressed && bs.pressed]}
          >
            <Text style={bs.partnerButtonLabel}>Selecionar A2</Text>
          </Pressable>
          <View style={bs.partnerSelected}>
            <Text style={bs.partnerLabel}>EXERCÍCIO A2 SELECIONADO</Text>
            <Text style={bs.partnerName}>{exById(item.partnerId).name}</Text>
          </View>
        </View>
      )}
      <View style={bs.paramGrid}>{fields}</View>
    </View>
  );
}

const bs = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0A0B0E' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  backButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerCopy: { flex: 1, minWidth: 0 },
  headerTitle: {
    color: '#FFFFFF',
    fontFamily: F.disp,
    fontSize: 24,
    fontWeight: '700',
  },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  statusDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#8E8E93' },
  statusPending: { color: '#8E8E93', fontFamily: F.body, fontSize: 12 },
  statusSaved: { color: '#22C55E', fontFamily: F.body, fontSize: 12 },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 24, gap: 16 },
  configCard: {
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 16,
    padding: 16,
    gap: 14,
  },
  fieldBlock: { gap: 6, minWidth: 0 },
  fieldStudent: { flex: 1.5 },
  fieldFocus: { flex: 1 },
  fieldDay: { flex: 1 },
  configRow: { flexDirection: 'row', gap: 10 },
  fieldLabel: { color: '#8E8E93', fontFamily: F.body, fontSize: 12 },
  nameInput: {
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 12,
    padding: 16,
    color: '#FFFFFF',
    fontFamily: F.body,
    fontSize: 16,
  },
  fieldBox: {
    minHeight: 48,
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  fieldValue: { color: '#FFFFFF', fontFamily: F.body, fontSize: 14, flex: 1 },
  fieldPlaceholder: { color: '#8E8E93' },
  descriptionInput: {
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 12,
    padding: 16,
    minHeight: 80,
    color: '#FFFFFF',
    fontFamily: F.body,
    fontSize: 14,
  },
  notesLocked: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#2A2B30',
    backgroundColor: '#141519',
    overflow: 'hidden',
  },
  notesLockedPressed: { opacity: 0.85 },
  notesLockedContent: { opacity: 0.3 },
  notesLockedOverlay: {
    position: 'absolute', left: 0, right: 0, top: 0, bottom: 0,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
    backgroundColor: 'rgba(10, 11, 14, 0.55)',
  },
  notesLockedLabel: { color: '#E8112D', fontFamily: F.bodyB, fontSize: 12 },
  dropdownWrap: { position: 'relative', zIndex: 1 },
  dropdownWrapOpen: { zIndex: 20 },
  dropdownList: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    zIndex: 20,
    backgroundColor: '#1C1D22',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 12,
    marginTop: 4,
    overflow: 'hidden',
  },
  dropdownScroll: { maxHeight: 220 },
  dropdownOption: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 14, paddingVertical: 12,
  },
  dropdownOptionLabel: { flex: 1, color: '#D1D5DB', fontFamily: F.body, fontSize: 14 },
  dropdownOptionLabelActive: { color: '#E8112D', fontFamily: F.bodyB },
  dropdownOptionLocked: { opacity: 0.5 },
  dropdownOptionLabelLocked: { color: '#8E8E93' },
  dropdownLock: { marginLeft: 8 },
  summaryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  summaryBadge: {
    backgroundColor: '#2A2B30',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  summaryLabel: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 12 },
  summaryVideoOk: { backgroundColor: 'rgba(34, 197, 94, 0.15)' },
  summaryVideoOkLabel: { color: '#22C55E', fontFamily: F.bodyS, fontSize: 12 },
  summaryVideoBad: { backgroundColor: 'rgba(232, 17, 45, 0.15)' },
  summaryVideoBadLabel: { color: '#E8112D', fontFamily: F.bodyS, fontSize: 12 },
  exercisesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  exercisesTitle: { color: '#FFFFFF', fontFamily: F.disp, fontSize: 18, fontWeight: '700' },
  addExerciseButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E8112D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemCard: {
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 12,
    padding: 12,
  },
  itemMain: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  thumb: {
    borderRadius: 8,
    backgroundColor: '#1C1D22',
    borderWidth: 1,
    borderColor: '#2A2B30',
  },
  thumbFallback: {
    borderRadius: 8,
    backgroundColor: '#1C1D22',
    borderWidth: 1,
    borderColor: '#2A2B30',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nestedExercise: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
    marginLeft: 4,
    paddingLeft: 8,
    paddingRight: 8,
    paddingVertical: 5,
    borderLeftWidth: 2,
    borderLeftColor: '#E8112D',
    backgroundColor: '#0A0B0E',
    borderRadius: 8,
  },
  nestedCopy: { flex: 1, minWidth: 0 },
  nestedLabel: {
    color: '#E8112D',
    fontFamily: F.bodyB,
    fontSize: 10,
    marginBottom: 2,
  },
  nestedName: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 13 },
  itemInfo: { flex: 1, minWidth: 0 },
  itemName: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 16, fontWeight: '700' },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  itemMeta: { color: '#8E8E93', fontFamily: F.body, fontSize: 12, flexShrink: 1, minWidth: 0 },
  videoBadge: { alignSelf: 'center', borderRadius: 20, paddingHorizontal: 8, paddingVertical: 3 },
  videoBadgeLabel: { fontFamily: F.bodyS, fontSize: 11 },
  videoBadgeOk: { backgroundColor: 'rgba(34, 197, 94, 0.15)' },
  videoBadgeOkLabel: { color: '#22C55E', fontFamily: F.bodyS, fontSize: 11 },
  videoBadgeNone: { backgroundColor: 'rgba(142, 142, 147, 0.15)' },
  videoBadgeNoneLabel: { color: '#8E8E93', fontFamily: F.body, fontSize: 11 },
  techniqueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 5,
  },
  techniqueLine: {
    flexDirection: 'row',
    flexShrink: 1,
    alignItems: 'center',
    minWidth: 0,
  },
  techniqueLabel: { color: '#8E8E93', fontFamily: F.body, fontSize: 12 },
  techniqueValuePill: {
    flexShrink: 1,
    minWidth: 0,
    borderRadius: 20,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  techniqueValue: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 12, fontWeight: '600' },
  itemActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    flexShrink: 0,
    gap: 10,
  },
  itemAction: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  techniquePanel: { width: '100%', gap: 8, marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#2A2B30' },
  techniqueHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  proHint: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  proHintLabel: { color: '#E8112D', fontFamily: F.bodyB, fontSize: 10 },
  proHintLabelUnlocked: { color: '#22C55E', fontFamily: F.bodyB, fontSize: 10 },
  partnerBlock: { gap: 8 },
  partnerButton: {
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#2A2B30',
    alignItems: 'center',
    justifyContent: 'center',
  },
  partnerButtonLabel: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 13 },
  partnerSelected: { backgroundColor: '#0A0B0E', borderWidth: 1, borderColor: '#2A2B30', borderRadius: 8, padding: 12 },
  partnerLabel: { color: '#E8112D', fontFamily: F.bodyB, fontSize: 10 },
  partnerName: { color: '#FFFFFF', fontFamily: F.body, fontSize: 14, marginTop: 4 },
  paramSection: { gap: 8 },
  paramGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  paramBox: {
    width: '30%',
    minWidth: 92,
    flexGrow: 1,
    backgroundColor: '#0A0B0E',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  paramInput: {
    color: '#FFFFFF',
    fontFamily: F.bodyB,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    padding: 0,
    minWidth: 44,
  },
  paramLabel: { color: '#6B7280', fontFamily: F.body, fontSize: 10, marginTop: 4 },
  tempoSection: { gap: 6 },
  tempoSectionTitle: { color: '#8E8E93', fontFamily: F.bodyB, fontSize: 11 },
  tempoRow: { flexDirection: 'row', gap: 6 },
  tempoBox: {
    flex: 1,
    backgroundColor: '#0A0B0E',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 4,
    alignItems: 'center',
  },
  tempoInput: { fontFamily: F.bodyB, fontSize: 15, fontWeight: '700', textAlign: 'center', padding: 0, minWidth: 28 },
  tempoLabel: { color: '#6B7280', fontFamily: F.body, fontSize: 10, marginTop: 3 },
  flowText: { color: '#D1D5DB', fontFamily: F.body, fontSize: 12 },
  emptyCard: {
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 16, fontWeight: '700' },
  emptyBody: { color: '#8E8E93', fontFamily: F.body, fontSize: 14, textAlign: 'center' },
  footer: {
    backgroundColor: '#0A0B0E',
    borderTopWidth: 1,
    borderTopColor: '#2A2B30',
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 12,
  },
  primaryButton: {
    height: 50,
    borderRadius: 12,
    backgroundColor: '#E8112D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonLabel: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 16, fontWeight: '700' },
  secondaryButton: {
    height: 50,
    borderRadius: 12,
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  footerSecondary: { marginTop: 0 },
  secondaryButtonLabel: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 14 },
  pressed: { opacity: 0.82 },
});
