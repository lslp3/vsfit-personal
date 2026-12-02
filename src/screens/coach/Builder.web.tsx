import React from 'react';
import {
  Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { F } from '../../theme';
import { generateUUID, useApp } from '../../state/appStore';
import { useExec } from '../../state/execStore';
import { useBuilder } from '../../state/builderStore';
import { openModal, toast } from '../../state/uiStore';
import {
  DEFAULT_TEMPO, GOALS, TECH_KEYS, allExercises, estMinutes, exById, fmtKg,
  newItem, setExerciseCatalog,
} from '../../domain/library';
import { loadExerciseCatalog, loadExerciseIds } from '../../data/exerciseCatalog';
import { getImageUrl, getVideoUrl } from '../../data/videoMap';
import { Exercise, Student, Technique, Workout, WorkoutItem, WORKOUT_DAYS } from '../../domain/types';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { Screen } from '../../components/ui';
import { Topbar } from '../../components/Topbar';
import { WEB } from '../../components/dashboard';
import ExerciseLibraryModal from '../../modals/ExerciseLibraryModal.web';

/* -------------------------------------------------------------------------- */
/* Constantes e helpers                                                        */
/* -------------------------------------------------------------------------- */

const RANGE: Record<string, [number, number, number]> = {
  sets: [1, 8, 1], repsMin: [1, 50, 1], repsMax: [1, 50, 1], load: [0, 600, 2.5], rest: [15, 300, 5],
  drops: [2, 5, 1], dropPct: [5, 40, 5], swap: [4, 30, 1], pauses: [1, 5, 1], pauseSec: [5, 40, 5],
  miniMin: [1, 20, 1], miniMax: [1, 20, 1], repsB: [1, 50, 1], loadB: [0, 600, 2.5], hold: [10, 120, 5], dur: [20, 180, 5],
};

const TECH_LABEL: Record<Technique, string> = {
  normal: 'Normal',
  drop: 'Drop-set',
  rp: 'Rest-pause',
  bi: 'Bi-set',
  iso: 'Isometria',
  amrap: 'AMRAP',
};

const ADVANCED_TECHNIQUES: ReadonlySet<Technique> = new Set(
  TECH_KEYS.filter((tech) => tech !== 'normal'),
);

function makeDraft(id?: string, studentId?: string, programId?: string | null): Workout {
  const existing = id ? useApp.getState().workouts.find((workout) => workout.id === id) : null;
  if (existing) return JSON.parse(JSON.stringify(existing));
  return {
    id: generateUUID(), title: '', focus: 'Hipertrofia', studentId: studentId ?? null,
    programId: programId ?? null, dayOfWeek: null, desc: '', updatedAt: Date.now(), items: [],
  };
}

function repsLabel(item: WorkoutItem) {
  return item.repsMin === item.repsMax ? `${item.repsMin}` : `${item.repsMin}–${item.repsMax}`;
}

function withVideo(item: WorkoutItem) {
  return !!getVideoUrl(item.exId, item.video);
}

/** Parâmetros visíveis mudam conforme a técnica escolhida. */
function itemParams(item: WorkoutItem) {
  switch (item.tech) {
    case 'normal':
      return [
        { label: 'Séries', value: `${item.sets}` },
        { label: 'Reps', value: repsLabel(item) },
        { label: 'Carga', value: `${fmtKg(item.load)} kg` },
        { label: 'Pausa', value: `${item.rest}s` },
      ];
    case 'drop':
      return [
        { label: 'Séries', value: `${item.sets}` },
        { label: 'Reps', value: repsLabel(item) },
        { label: 'Queda', value: `${item.dropPct}%` },
        { label: 'Drops', value: `${item.drops}` },
      ];
    case 'rp':
      return [
        { label: 'Séries', value: `${item.sets}` },
        { label: 'Reps', value: repsLabel(item) },
        { label: 'Blocos', value: `${item.pauses}` },
        { label: 'Pausa', value: `${item.pauseSec}s` },
      ];
    case 'bi':
      return [
        { label: 'Séries', value: `${item.sets}` },
        { label: 'Reps A1 + A2', value: `${repsLabel(item)} + ${item.repsB}` },
        { label: 'Carga A1 / A2', value: `${fmtKg(item.load)} / ${fmtKg(item.loadB)} kg` },
        { label: 'Pausa', value: `${item.rest}s` },
      ];
    case 'iso':
      return [
        { label: 'Séries', value: `${item.sets}` },
        { label: 'Tempo', value: `${item.hold}s` },
        { label: 'Carga', value: '—' },
        { label: 'Pausa', value: `${item.rest}s` },
      ];
    case 'amrap':
      return [
        { label: 'Séries', value: `${item.sets}` },
        { label: 'Tempo', value: `${item.dur}s` },
        { label: 'Carga', value: `${fmtKg(item.load)} kg` },
        { label: 'Pausa', value: `${item.rest}s` },
      ];
  }
}

/** Dica automática baseada na técnica e nos parâmetros atuais. */
function itemTip(item: WorkoutItem) {
  switch (item.tech) {
    case 'normal':
      return `Desça ${item.tempo[0]}s → segure ${item.tempo[1]}s → suba ${item.tempo[2]}s`;
    case 'drop':
      return `${repsLabel(item)} reps → reduza ${item.dropPct}% → repita ${item.drops}x`;
    case 'rp':
      return `${repsLabel(item)} reps → ${item.pauseSec}s → até ${item.pauses} blocos`;
    case 'bi':
      return `Exercício A + B sem pausa → ${item.rest}s`;
    case 'iso':
      return `Sustente ${item.hold}s com abdômen ativo`;
    case 'amrap':
      return `Máximo de reps com técnica por ${item.dur}s`;
  }
}

function focusLabel(focus: string) {
  return focus || 'Hipertrofia';
}

/* -------------------------------------------------------------------------- */
/* Dropdown local                                                              */
/* -------------------------------------------------------------------------- */

function Dropdown<T extends string>({
  value, options, onChange, placeholder, ariaLabel, variant = 'field', align = 'stretch',
  lockedValues, onLocked, onOpenChange, disabled,
}: {
  value: T | '';
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  placeholder?: string;
  ariaLabel: string;
  variant?: 'field' | 'technique';
  align?: 'stretch' | 'right';
  lockedValues?: ReadonlySet<T>;
  onLocked?: (value: T) => void;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const current = options.find((option) => option.value === value);
  const compact = variant === 'technique';

  const toggle = () => {
    if (disabled) return;
    const next = !open;
    setOpen(next);
    onOpenChange?.(next);
  };

  const close = () => {
    setOpen(false);
    onOpenChange?.(false);
  };

  return (
    <View style={[s.dropWrap, open && s.dropWrapOpen]}>
      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityLabel={ariaLabel}
        accessibilityState={{ expanded: open, disabled }}
        disabled={disabled}
        style={({ pressed, hovered }: any) => [
          compact ? s.techniqueTrigger : s.dropButton,
          !compact && (hovered || pressed) && s.dropHover,
          !compact && open && s.dropOpen,
          compact && (hovered || pressed) && s.techniqueTriggerHover,
          disabled && s.dropDisabled,
        ]}
      >
        <Text
          style={compact ? s.techniqueTriggerLabel : s.dropLabel}
          numberOfLines={1}
        >
          {current?.label ?? placeholder ?? 'Selecionar'}
        </Text>
        <Ionicons
          name={open ? 'chevron-up' : 'chevron-down'}
          size={compact ? 13 : 15}
          color={compact ? WEB.redSoft : WEB.muted}
        />
      </Pressable>

      {open && (
        <View style={[
          s.dropMenu,
          compact && s.dropMenuCompact,
          align === 'right' && s.dropMenuRight,
        ]}>
          <ScrollView style={s.dropScroll} nestedScrollEnabled showsVerticalScrollIndicator={false}>
            {options.map((option) => {
              const selected = option.value === value;
              const locked = !!lockedValues?.has(option.value);
              return (
                <Pressable
                  key={option.value}
                  onPress={() => {
                    close();
                    if (locked) { onLocked?.(option.value); return; }
                    onChange(option.value);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected, disabled: locked }}
                  style={({ pressed, hovered }: any) => [
                    s.dropOption,
                    (hovered || pressed) && s.dropOptionHover,
                    selected && s.dropOptionActive,
                    locked && s.dropOptionLocked,
                  ]}
                >
                  <Text style={[s.dropOptionLabel, selected && s.dropOptionLabelActive]} numberOfLines={1}>
                    {option.label}
                  </Text>
                  {locked ? (
                    <Ionicons name="lock-closed" size={13} color={WEB.redSoft} />
                  ) : selected ? (
                    <Ionicons name="checkmark" size={15} color={WEB.red} />
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}
    </View>
    <ExerciseLibraryModal
      visible={libraryOpen}
      onClose={() => setLibraryOpen(false)}
      catalog={catalog}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Campos numéricos do painel de edição                                        */
/* -------------------------------------------------------------------------- */

function NumField({ label, value, onChange, rangeKey }: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  rangeKey: string;
}) {
  const [min, max, step] = RANGE[rangeKey] ?? [0, 999, 1];
  const [text, setText] = React.useState(String(value));

  React.useEffect(() => { setText(String(value)); }, [value]);

  const commit = () => {
    let next = parseFloat(text.replace(',', '.'));
    if (Number.isNaN(next)) next = min;
    next = Math.min(max, Math.max(min, next));
    next = Math.round(next / step) * step;
    setText(String(next));
    onChange(next);
  };

  return (
    <View style={s.numField}>
      <TextInput
        value={text}
        keyboardType="numeric"
        onChangeText={setText}
        onBlur={commit}
        accessibilityLabel={label}
        style={s.numInput}
      />
      <Text style={s.numLabel} numberOfLines={1}>{label}</Text>
    </View>
    <ExerciseLibraryModal
      visible={libraryOpen}
      onClose={() => setLibraryOpen(false)}
      catalog={catalog}
    />
  );
}

function ParamGrid({ item, index, patch }: {
  item: WorkoutItem;
  index: number;
  patch: (index: number, patch: Partial<WorkoutItem>) => void;
}) {
  const field = (key: keyof WorkoutItem, label: string) => (
    <NumField
      key={String(key)}
      rangeKey={String(key)}
      label={label}
      value={item[key] as number}
      onChange={(value) => {
        const next: any = { [key]: value };
        if (key === 'repsMin' && value > item.repsMax) next.repsMax = value;
        if (key === 'repsMax' && value < item.repsMin) next.repsMin = value;
        if (key === 'miniMin' && value > item.miniMax) next.miniMax = value;
        if (key === 'miniMax' && value < item.miniMin) next.miniMin = value;
        patch(index, next);
      }}
    />
  );

  const fields: React.ReactNode[] = [];
  switch (item.tech) {
    case 'normal':
      fields.push(
        field('sets', 'Séries'), field('repsMin', 'Reps mín'), field('repsMax', 'Reps máx'),
        field('load', 'Carga kg'), field('rest', 'Descanso s'),
      );
      break;
    case 'drop':
      fields.push(
        field('sets', 'Séries'), field('repsMin', 'Reps mín'), field('repsMax', 'Reps máx'),
        field('load', 'Carga inicial'), field('drops', 'Quedas'), field('dropPct', 'Redução %'),
        field('swap', 'Troca s'), field('rest', 'Descanso s'),
      );
      break;
    case 'rp':
      fields.push(
        field('sets', 'Séries'), field('repsMin', 'Reps mín'), field('repsMax', 'Reps máx'),
        field('load', 'Carga kg'), field('pauses', 'Blocos'), field('pauseSec', 'Pausa s'),
        field('miniMin', 'Mini mín'), field('miniMax', 'Mini máx'), field('rest', 'Descanso s'),
      );
      break;
    case 'bi':
      fields.push(
        field('sets', 'Rounds'), field('repsMin', 'Reps A1'), field('load', 'Carga A1'),
        field('repsB', 'Reps A2'), field('loadB', 'Carga A2'), field('swap', 'Troca s'),
        field('rest', 'Descanso s'),
      );
      break;
    case 'iso':
      fields.push(field('sets', 'Séries'), field('hold', 'Segurar s'), field('rest', 'Descanso s'));
      break;
    case 'amrap':
      fields.push(
        field('sets', 'Blocos'), field('dur', 'Tempo s'), field('load', 'Carga kg'),
        field('rest', 'Descanso s'),
      );
      break;
  }

  return (
    <View style={s.paramSection}>
      {item.tech === 'bi' && (
        <View style={s.partnerBlock}>
          <Pressable
            onPress={() => openModal({ type: 'partnerPicker', itemIndex: index })}
            accessibilityRole="button"
            accessibilityLabel="Selecionar exercício A2"
            style={({ pressed, hovered }: any) => [s.partnerButton, (pressed || hovered) && s.partnerButtonHover]}
          >
            <Ionicons name="add-circle-outline" size={15} color={WEB.redSoft} />
            <Text style={s.partnerButtonLabel}>Selecionar exercício A2</Text>
          </Pressable>
          <View style={s.partnerSelected}>
            <Text style={s.partnerLabel}>EXERCÍCIO A2 SELECIONADO</Text>
            <Text style={s.partnerName} numberOfLines={1}>{exById(item.partnerId).name}</Text>
          </View>
        </View>
      )}
      <View style={s.paramGrid}>{fields}</View>
    </View>
    <ExerciseLibraryModal
      visible={libraryOpen}
      onClose={() => setLibraryOpen(false)}
      catalog={catalog}
    />
  );
}

function TempoField({ label, value, onChange }: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <View style={s.tempoEditField}>
      <TextInput
        value={String(value)}
        keyboardType="numeric"
        onChangeText={(text) => {
          const next = parseInt(text.replace(',', '.'), 10);
          if (!Number.isNaN(next)) onChange(Math.max(0, Math.min(60, next)));
        }}
        accessibilityLabel={label}
        style={s.tempoEditInput}
      />
      <Text style={s.tempoEditLabel}>{label}</Text>
    </View>
    <ExerciseLibraryModal
      visible={libraryOpen}
      onClose={() => setLibraryOpen(false)}
      catalog={catalog}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Card de exercício                                                           */
/* -------------------------------------------------------------------------- */

function ExerciseCard({ item, index, patch, readOnly, canUseAdvanced, onUpgrade, onRemove }: {
  item: WorkoutItem;
  index: number;
  patch: (index: number, patch: Partial<WorkoutItem>) => void;
  readOnly: boolean;
  canUseAdvanced: boolean;
  onUpgrade: () => void;
  onRemove: () => void;
}) {
  const [expanded, setExpanded] = React.useState(false);
  const [techOpen, setTechOpen] = React.useState(false);
  const [thumbErr, setThumbErr] = React.useState(false);
  const ex = exById(item.exId);
  const thumbSrc = getImageUrl(item.exId);
  const hasVideo = withVideo(item);
  const params = itemParams(item);

  return (
    <View style={[s.exerciseCard, techOpen && s.exerciseCardRaised]}>
      <View style={s.exerciseTop}>
        <View style={s.exerciseThumb}>
          {thumbSrc && !thumbErr ? (
            <Image
              source={{ uri: thumbSrc }}
              style={s.exerciseThumbImage}
              resizeMode="cover"
              accessibilityLabel={`Miniatura de ${ex.name}`}
              onError={() => setThumbErr(true)}
            />
          ) : (
            <Ionicons name="barbell-outline" size={20} color={WEB.dim} />
          )}
        </View>

        <View style={s.exerciseMain}>
          <Text style={s.exerciseName} numberOfLines={2}>{ex.name}</Text>
          <View style={s.exerciseMetaRow}>
            <Text style={s.exerciseMeta} numberOfLines={1}>
              {[ex.group, ex.equip].filter(Boolean).join(' · ')}
            </Text>
            {hasVideo && (
              <>
                <Text style={s.metaDot}>·</Text>
                <Pressable
                  onPress={() => openModal({ type: 'demo', exId: item.exId, itemIndex: index })}
                  accessibilityRole="button"
                  accessibilityLabel={`Ver vídeo de ${ex.name}`}
                  style={({ hovered }: any) => [s.videoMetaPress, hovered && s.videoMetaHover]}
                >
                  <Ionicons name="play-circle-outline" size={13} color={WEB.green} />
                  <Text style={s.videoMetaLabel}>Vídeo disponível</Text>
                </Pressable>
              </>
            )}
          </View>
        </View>

        <View style={s.exerciseActions}>
          {readOnly ? (
            <Text style={s.techniqueReadOnly}>{TECH_LABEL[item.tech]}</Text>
          ) : (
            <Dropdown<Technique>
              value={item.tech}
              options={TECH_KEYS.map((tech) => ({ value: tech, label: TECH_LABEL[tech] }))}
              onChange={(tech) => patch(index, { tech })}
              ariaLabel={`Técnica de ${ex.name}`}
              variant="technique"
              align="right"
              lockedValues={canUseAdvanced ? undefined : ADVANCED_TECHNIQUES}
              onLocked={onUpgrade}
              onOpenChange={setTechOpen}
            />
          )}

          {!readOnly && (
            <Pressable
              onPress={() => setExpanded((current) => !current)}
              accessibilityRole="button"
              accessibilityLabel={expanded ? `Recolher edição de ${ex.name}` : `Editar ${ex.name}`}
              style={({ pressed, hovered }: any) => [
                s.iconButton,
                (pressed || hovered) && s.iconButtonHover,
                expanded && s.iconButtonActive,
              ]}
            >
              <Ionicons name="pencil-outline" size={16} color={expanded ? WEB.redSoft : WEB.muted} />
            </Pressable>
          )}
        </View>
      </View>

      <View style={s.paramsRow}>
        {params.map((param) => (
          <View key={param.label} style={s.paramCell}>
            <Text style={s.paramCellLabel}>{param.label}</Text>
            <Text style={s.paramCellValue} numberOfLines={1}>{param.value}</Text>
          </View>
        ))}
      </View>

      <Text style={s.exerciseTip}>{itemTip(item)}</Text>

      {expanded && !readOnly && (
        <View style={s.editPanel}>
          <View style={s.editPanelHead}>
            <Text style={s.editPanelTitle}>Ajustes de prescrição</Text>
            <Text style={s.editPanelHint}>Os valores atualizam o resumo em tempo real.</Text>
          </View>

          <ParamGrid item={item} index={index} patch={patch} />

          <Text style={s.subLabel}>TEMPO · EXC · PAUSA · CONC · DESC</Text>
          <View style={s.tempoEditRow}>
            {(['Excêntrica', 'Pausa', 'Concêntrica', 'Descanso'] as const).map((label, position) => (
              <TempoField
                key={label}
                label={label}
                value={item.tempo[position]}
                onChange={(value) => {
                  const tempo = [...item.tempo] as WorkoutItem['tempo'];
                  tempo[position] = value;
                  patch(index, { tempo });
                }}
              />
            ))}
          </View>

          <View style={s.editActions}>
            <Pressable
              onPress={() => openModal({ type: 'demo', exId: item.exId, itemIndex: index })}
              accessibilityRole="button"
              accessibilityLabel={`Ver demonstração de ${ex.name}`}
              style={({ pressed, hovered }: any) => [s.softButton, (pressed || hovered) && s.softButtonHover]}
            >
              <Ionicons name="videocam-outline" size={15} color={WEB.muted} />
              <Text style={s.softButtonLabel}>Ver demonstração</Text>
            </Pressable>

            <Pressable
              onPress={onRemove}
              accessibilityRole="button"
              accessibilityLabel={`Remover ${ex.name}`}
              style={({ pressed, hovered }: any) => [s.softButton, s.removeButton, (pressed || hovered) && s.removeButtonHover]}
            >
              <Ionicons name="trash-outline" size={15} color={WEB.redSoft} />
              <Text style={[s.softButtonLabel, s.removeButtonLabel]}>Remover exercício</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
    <ExerciseLibraryModal
      visible={libraryOpen}
      onClose={() => setLibraryOpen(false)}
      catalog={catalog}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Tela                                                                        */
/* -------------------------------------------------------------------------- */

export default function BuilderWeb() {
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const { width } = useWindowDimensions();
  const isDesktop = useIsDesktop();
  const isTablet = width >= 768;

  const students = useApp((s) => s.students);
  const role = useApp((s) => s.role);
  const subscriptionTier = useApp((s) => s.coach.subscriptionTier);
  const upsertWorkout = useApp((s) => s.upsertWorkout);
  const start = useExec((s) => s.start);

  const draft = useBuilder((s) => s.draft);
  const dirty = useBuilder((s) => s.dirty);
  const setDraft = useBuilder((s) => s.setDraft);
  const updateDraft = useBuilder((s) => s.updateDraft);
  const setDirty = useBuilder((s) => s.setDirty);
  const addExercise = useBuilder((s) => s.addExercise);

  const [catalog, setCatalog] = React.useState<Exercise[]>(() => allExercises());
  const [libraryQuery, setLibraryQuery] = React.useState('');
  const [libraryOpen, setLibraryOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const readOnly = role === 'student';
  const canUseAdvanced = subscriptionTier === 'pro' || subscriptionTier === 'premium';
  const canUseNotes = canUseAdvanced;

  React.useLayoutEffect(() => {
    setDraft(makeDraft(route.params?.id, route.params?.studentId, route.params?.programId));
  }, [route.params?.id, route.params?.studentId, route.params?.programId, setDraft]);

  React.useEffect(() => {
    let alive = true;
    loadExerciseCatalog()
      .then((list) => {
        if (!alive) return;
        setExerciseCatalog(list);
        setCatalog(list);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  if (!draft) return null;

  const d = draft;

  const patchItem = (index: number, patch: Partial<WorkoutItem>) => {
    if (!canUseAdvanced && patch.tech && patch.tech !== 'normal') {
      openModal({ type: 'techPaywall' });
      return;
    }
    updateDraft((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    }));
  };

  /**
   * Volta para a tela anterior quando ela existe de verdade no stack.
   * Em acesso direto pela URL, o Builder pode ser a única rota; nesse caso
   * o destino correto é a lista de treinos.
   */
  const leaveBuilder = () => {
    const state = nav.getState?.();
    const index = typeof state?.index === 'number' ? state.index : 0;
    const previous = state?.routes?.[index - 1];
    if (nav.canGoBack?.() && previous?.name && previous.name !== 'Builder') {
      nav.goBack();
      return;
    }
    nav.navigate('Workouts');
  };

  const back = () => {
    if (dirty) { openModal({ type: 'unsaved' }); return; }
    leaveBuilder();
  };

  const save = async () => {
    if (readOnly || saving) return;
    if (!d.title.trim()) { toast('Dê um nome ao treino antes de salvar.', 'err'); return; }
    if (!d.dayOfWeek) { toast('Selecione o dia da semana deste treino.', 'err'); return; }
    if (!d.items.length) { toast('Adicione pelo menos um exercício.', 'err'); return; }

    const malformed = d.items.some((item) => typeof item.exId !== 'string' || !item.exId.trim());
    if (malformed) { toast('Exercício inválido detectado', 'err'); return; }

    setSaving(true);
    try {
      // Consulta atual de exercises (sem cache): a FK de workout_items está aqui.
      const validIds = await loadExerciseIds();
      if (d.items.some((item) => !validIds.has(item.exId))) {
        toast('Exercício inválido detectado', 'err');
        return;
      }

      await upsertWorkout({
        ...d,
        programId: d.programId ?? route.params?.programId ?? null,
        updatedAt: Date.now(),
      });
      setDirty(false);
      toast('Treino salvo.', 'ok');
      leaveBuilder();
    } catch (error: any) {
      if (error?.code === '23503') {
        toast('Erro ao salvar: Um dos exercícios selecionados não foi encontrado no banco. Tente recarregar a biblioteca.', 'err');
      } else {
        toast(error.message || 'Não foi possível salvar o treino.', 'err');
      }
    } finally {
      setSaving(false);
    }
  };

  const preview = () => {
    if (!d.items.length) { toast('Adicione exercícios para ver a prévia.', 'err'); return; }
    start({ ...d, title: d.title || 'Prévia do treino' }, true);
  };

  const removeItem = (index: number) => {
    updateDraft((current) => ({
      ...current,
      items: current.items.filter((_, itemIndex) => itemIndex !== index),
    }));
  };

  const addFromLibrary = (exId: string) => {
    if (readOnly) return;
    if (!addExercise(newItem(exId))) {
      toast('Este exercício já está no treino.', 'warn');
      return;
    }
    toast('Exercício adicionado.', 'ok');
  };

  const selectedStudent: Student | undefined = students.find((student) => student.id === d.studentId);
  const studentOptions = [
    { value: '', label: 'Modelo (sem aluno)' },
    ...students.map((student) => ({ value: student.id, label: student.name })),
  ];
  const focusOptions = [...new Set([...GOALS, d.focus].filter(Boolean))]
    .map((value) => ({ value, label: value }));
  const dayOptions = WORKOUT_DAYS.map((day) => ({
    value: day.value as string,
    label: day.label.replace('-feira', ''),
  }));

  const videos = d.items.filter(withVideo).length;
  const minutes = estMinutes(d.items);
  const paramsCount = d.items.length;
  const breadcrumbTitle = d.title.trim() || (route.params?.id ? 'Editar treino' : 'Novo treino');
  const ownerName = selectedStudent?.name ?? 'Modelo reutilizável';
  const tempo = d.items[0]?.tempo ?? DEFAULT_TEMPO;

  const addedIds = new Set(d.items.map((item) => item.exId));
  const normalizedQuery = libraryQuery.trim().toLocaleLowerCase('pt-BR');
  const suggestions = catalog
    .filter((exercise) => !addedIds.has(exercise.id))
    .filter((exercise) => !normalizedQuery
      || exercise.name.toLocaleLowerCase('pt-BR').includes(normalizedQuery)
      || exercise.group.toLocaleLowerCase('pt-BR').includes(normalizedQuery))
    .slice(0, 5);

  return (
    <View style={s.root}>
      <Screen pad={false}>
        <SafeAreaView style={s.safeArea} edges={['top']}>
          <View style={[s.content, isDesktop && s.contentDesktop]}>
            <Topbar current="Treinos" />

            {/* Cabeçalho ---------------------------------------------------- */}
            <View style={s.pageHead}>
              <View style={s.breadcrumbRow}>
                <Pressable
                  onPress={back}
                  accessibilityRole="button"
                  accessibilityLabel="Voltar"
                  hitSlop={8}
                  style={({ pressed, hovered }: any) => [s.backButton, (pressed || hovered) && s.iconButtonHover]}
                >
                  <Ionicons name="arrow-back" size={16} color={WEB.muted} />
                </Pressable>
                <Text style={s.crumbMuted}>TREINOS</Text>
                <Text style={s.crumbSeparator}>/</Text>
                <Text style={s.crumbActive} numberOfLines={1}>
                  {breadcrumbTitle.toLocaleUpperCase('pt-BR')}
                </Text>
              </View>

              <View style={[s.titleRow, !isTablet && s.titleRowStack]}>
                <View style={s.titleCopy}>
                  <Text style={[s.pageTitle, isDesktop && s.pageTitleDesktop]}>
                    Sua metodologia em movimento.
                  </Text>
                  {dirty && !readOnly && (
                    <View style={s.dirtyBadge}>
                      <View style={s.dirtyDot} />
                      <Text style={s.dirtyLabel}>Alterações não salvas</Text>
                    </View>
                  )}
                </View>

                {!readOnly && (
                  <View style={s.pageActions}>
                    <Pressable
                      onPress={preview}
                      accessibilityRole="button"
                      accessibilityLabel="Prévia como aluno"
                      style={({ pressed, hovered }: any) => [s.ghostButton, (pressed || hovered) && s.ghostButtonHover]}
                    >
                      <Ionicons name="eye-outline" size={15} color={WEB.muted} />
                      <Text style={s.ghostButtonLabel}>Prévia</Text>
                    </Pressable>
                    <Pressable
                      onPress={save}
                      accessibilityRole="button"
                      accessibilityLabel="Salvar treino"
                      disabled={saving}
                      style={({ pressed, hovered }: any) => [
                        s.primaryButton,
                        (pressed || hovered) && !saving && s.primaryButtonHover,
                        saving && s.primaryButtonDisabled,
                      ]}
                    >
                      <Ionicons name="checkmark" size={17} color={WEB.text} />
                      <Text style={s.primaryButtonLabel}>{saving ? 'Salvando...' : 'Salvar treino'}</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            </View>

            {/* Campos de cabeçalho ----------------------------------------- */}
            <View style={s.fieldsCard}>
              <View style={[s.fieldsRow, !isTablet && s.fieldsCardStack]}>
                <View style={[s.fieldBlock, s.fieldName]}>
                  <Text style={s.fieldLabel}>Nome do treino</Text>
                  <TextInput
                    value={d.title}
                    onChangeText={(value) => updateDraft((current) => ({ ...current, title: value }))}
                    placeholder="Treino A — Peito e tríceps"
                    placeholderTextColor={WEB.dim}
                    accessibilityLabel="Nome do treino"
                    editable={!readOnly}
                    style={s.input}
                  />
                </View>

                <View style={[s.fieldBlock, s.fieldStudent]}>
                  <Text style={s.fieldLabel}>Aluno</Text>
                  {readOnly ? (
                    <View style={s.readonlyField}>
                      <Text style={s.readonlyFieldText} numberOfLines={1}>{ownerName}</Text>
                    </View>
                  ) : (
                    <Dropdown<string>
                      value={d.studentId ?? ''}
                      options={studentOptions}
                      onChange={(value) => updateDraft((current) => ({ ...current, studentId: value || null }))}
                      placeholder="Modelo (sem aluno)"
                      ariaLabel="Aluno do treino"
                    />
                  )}
                </View>

                <View style={[s.fieldBlock, s.fieldFocus]}>
                  <Text style={s.fieldLabel}>Foco</Text>
                  {readOnly ? (
                    <View style={s.readonlyField}>
                      <Text style={s.readonlyFieldText}>{focusLabel(d.focus)}</Text>
                    </View>
                  ) : (
                    <Dropdown<string>
                      value={d.focus}
                      options={focusOptions}
                      onChange={(value) => updateDraft((current) => ({ ...current, focus: value }))}
                      placeholder="Hipertrofia"
                      ariaLabel="Foco do treino"
                    />
                  )}
                </View>
              </View>

              {(!readOnly || !!d.desc) && (
                <View style={s.notesBlock}>
                  <Text style={s.fieldLabel}>Observações técnicas</Text>
                  {readOnly ? (
                    <Text style={s.notesReadonly}>{d.desc}</Text>
                  ) : canUseNotes ? (
                    <TextInput
                      value={d.desc}
                      onChangeText={(value) => updateDraft((current) => ({ ...current, desc: value }))}
                      placeholder="Controle o movimento. Sinta cada fase."
                      placeholderTextColor={WEB.dim}
                      multiline
                      textAlignVertical="top"
                      accessibilityLabel="Descrição do treino"
                      style={s.notesInput}
                    />
                  ) : (
                    <Pressable
                      onPress={() => openModal({ type: 'notesPaywall' })}
                      accessibilityRole="button"
                      accessibilityLabel="Notas técnicas exclusivas do Pro"
                      style={({ pressed, hovered }: any) => [s.notesLocked, (pressed || hovered) && s.notesLockedHover]}
                    >
                      <TextInput
                        value={d.desc}
                        onChangeText={() => {}}
                        editable={false}
                        multiline
                        textAlignVertical="top"
                        style={s.notesInput}
                      />
                      <View style={s.notesLockedOverlay} pointerEvents="none">
                        <Ionicons name="lock-closed" size={15} color={WEB.redSoft} />
                        <Text style={s.notesLockedLabel}>Notas técnicas exclusivas do Pro</Text>
                      </View>
                    </Pressable>
                  )}
                </View>
              )}
            </View>

            {/* Conteúdo ---------------------------------------------------- */}
            <View style={[s.columns, !isDesktop && s.columnsStack]}>
              {/* Exercícios ------------------------------------------------ */}
              <View style={s.mainColumn}>
                <View style={s.sectionHead}>
                  <View style={s.sectionHeadCopy}>
                    <Text style={s.sectionTitle}>Exercícios do treino</Text>
                    <Text style={s.sectionSub}>
                      {paramsCount} {paramsCount === 1 ? 'exercício' : 'exercícios'} · ~{minutes} min · {videos} com vídeo
                    </Text>
                  </View>
                </View>

                {d.items.length ? (
                  <View style={s.exerciseList}>
                    {d.items.map((item, index) => (
                      <ExerciseCard
                        key={item.eid}
                        item={item}
                        index={index}
                        patch={patchItem}
                        readOnly={readOnly}
                        canUseAdvanced={canUseAdvanced}
                        onUpgrade={() => openModal({ type: 'techPaywall' })}
                        onRemove={() => removeItem(index)}
                      />
                    ))}
                  </View>
                ) : (
                  <View style={s.emptyCard}>
                    <View style={s.emptyIcon}>
                      <Ionicons name="barbell-outline" size={24} color={WEB.redSoft} />
                    </View>
                    <Text style={s.emptyTitle}>
                      {readOnly ? 'Nenhum exercício neste treino.' : 'Adicione o primeiro exercício para começar.'}
                    </Text>
                    <Text style={s.emptyBody}>
                      {readOnly
                        ? 'O treino ainda não tem movimentos prescritos.'
                        : 'A biblioteca já está pronta com os movimentos do seu método.'}
                    </Text>
                    {!readOnly && (
                      <Pressable
                        onPress={() => setLibraryOpen(true)}
                        accessibilityRole="button"
                        accessibilityLabel="Adicionar primeiro exercício"
                        style={({ pressed, hovered }: any) => [s.primaryButton, (pressed || hovered) && s.primaryButtonHover]}
                      >
                        <Ionicons name="add" size={17} color={WEB.text} />
                        <Text style={s.primaryButtonLabel}>Adicionar exercício</Text>
                      </Pressable>
                    )}
                  </View>
                )}

                {!readOnly && (
                  <Pressable
                    onPress={() => setLibraryOpen(true)}
                    accessibilityRole="button"
                    accessibilityLabel="Adicionar exercício"
                    style={({ pressed, hovered }: any) => [s.addExerciseButton, (pressed || hovered) && s.addExerciseButtonHover]}
                  >
                    <Ionicons name="add" size={18} color={WEB.redSoft} />
                    <Text style={s.addExerciseButtonLabel}>Adicionar exercício</Text>
                  </Pressable>
                )}
              </View>

              {/* Sidebar --------------------------------------------------- */}
              <View style={s.sideColumn}>
                <View style={s.sideCard}>
                  <Text style={s.sideTitle}>Resumo do treino</Text>

                  <View style={s.summaryIdentity}>
                    <View style={s.summaryAvatar}>
                      <Ionicons name="person-outline" size={16} color={WEB.muted} />
                    </View>
                    <View style={s.summaryIdentityCopy}>
                      <Text style={s.summaryStudent} numberOfLines={1}>{ownerName}</Text>
                      <Text style={s.summaryFocus} numberOfLines={1}>
                        {focusLabel(d.focus)} · ~{minutes} min
                      </Text>
                    </View>
                  </View>

                  <View style={s.sideDivider} />

                  <Text style={s.sideKicker}>DIA DO TREINO</Text>
                  {readOnly ? (
                    <Text style={s.dayReadonly}>
                      {dayOptions.find((option) => option.value === d.dayOfWeek)?.label ?? 'Não definido'}
                    </Text>
                  ) : (
                    <Dropdown<string>
                      value={d.dayOfWeek ?? ''}
                      options={dayOptions}
                      onChange={(value) => updateDraft((current) => ({ ...current, dayOfWeek: value as Workout['dayOfWeek'] }))}
                      placeholder="Selecionar dia"
                      ariaLabel="Dia do treino"
                    />
                  )}

                  <View style={s.sideDivider} />

                  <Text style={s.sideKicker}>TEMPO DE EXECUÇÃO PADRÃO</Text>
                  <View style={s.tempoRows}>
                    <View style={s.tempoRow}>
                      <Text style={s.tempoLabel}>Excêntrica</Text>
                      <Text style={[s.tempoValue, s.tempoOrange]}>{tempo[0]}s</Text>
                    </View>
                    <View style={s.tempoRow}>
                      <Text style={s.tempoLabel}>Pausa</Text>
                      <Text style={[s.tempoValue, s.tempoOrange]}>{tempo[1]}s</Text>
                    </View>
                    <View style={s.tempoRow}>
                      <Text style={s.tempoLabel}>Concêntrica</Text>
                      <Text style={[s.tempoValue, s.tempoBlue]}>{tempo[2]}s</Text>
                    </View>
                    <View style={s.tempoRow}>
                      <Text style={s.tempoLabel}>Descanso</Text>
                      <Text style={[s.tempoValue, s.tempoWhite]}>{tempo[3]}s</Text>
                    </View>
                  </View>

                  <Text style={s.sideFoot}>Controle o movimento. Sinta cada fase.</Text>
                </View>

                {!readOnly && (
                  <View style={s.sideCard}>
                    <Text style={s.sideTitle}>Biblioteca de exercícios</Text>
                    <Text style={s.sideSub}>Encontre o próximo movimento.</Text>

                    <View style={s.librarySearch}>
                      <Ionicons name="search-outline" size={15} color={WEB.dim} />
                      <TextInput
                        value={libraryQuery}
                        onChangeText={setLibraryQuery}
                        placeholder="Buscar exercício"
                        placeholderTextColor={WEB.dim}
                        accessibilityLabel="Buscar exercício na biblioteca"
                        style={s.librarySearchInput}
                      />
                      {!!libraryQuery && (
                        <Pressable
                          onPress={() => setLibraryQuery('')}
                          accessibilityRole="button"
                          accessibilityLabel="Limpar busca da biblioteca"
                          style={s.libraryClear}
                        >
                          <Ionicons name="close-circle" size={15} color={WEB.dim} />
                        </Pressable>
                      )}
                    </View>

                    <View style={s.suggestionList}>
                      {suggestions.length ? suggestions.map((exercise) => (
                        <View key={exercise.id} style={s.suggestionRow}>
                          <View style={s.suggestionCopy}>
                            <Text style={s.suggestionName} numberOfLines={1}>{exercise.name}</Text>
                            <Text style={s.suggestionMeta} numberOfLines={1}>
                              {[exercise.group, exercise.equip].filter(Boolean).join(' · ')}
                            </Text>
                          </View>
                          <Pressable
                            onPress={() => addFromLibrary(exercise.id)}
                            accessibilityRole="button"
                            accessibilityLabel={`Adicionar ${exercise.name}`}
                            style={({ pressed, hovered }: any) => [
                              s.suggestionAdd,
                              (pressed || hovered) && s.suggestionAddHover,
                            ]}
                          >
                            <Ionicons name="add" size={16} color={WEB.text} />
                          </Pressable>
                        </View>
                      )) : (
                        <Text style={s.suggestionEmpty}>Nenhum exercício encontrado.</Text>
                      )}
                    </View>

                    <Pressable
                      onPress={() => setLibraryOpen(true)}
                      accessibilityRole="button"
                      accessibilityLabel="Abrir biblioteca"
                      style={({ pressed, hovered }: any) => [s.libraryButton, (pressed || hovered) && s.libraryButtonHover]}
                    >
                      <Text style={s.libraryButtonLabel}>Abrir biblioteca</Text>
                      <Ionicons name="arrow-forward" size={14} color={WEB.muted} />
                    </Pressable>
                  </View>
                )}
              </View>
            </View>
          </View>
        </SafeAreaView>
      </Screen>
    </View>
    <ExerciseLibraryModal
      visible={libraryOpen}
      onClose={() => setLibraryOpen(false)}
      catalog={catalog}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Estilos                                                                     */
/* -------------------------------------------------------------------------- */

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: WEB.bg },
  safeArea: { flex: 1, backgroundColor: WEB.bg },
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 40 },
  contentDesktop: { paddingHorizontal: 32, paddingTop: 12, paddingBottom: 56 },

  /* Cabeçalho --------------------------------------------------------------- */
  pageHead: { marginTop: 24 },
  breadcrumbRow: { flexDirection: 'row', alignItems: 'center', gap: 7, minWidth: 0 },
  backButton: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -4,
  },
  crumbMuted: { color: WEB.dim, fontFamily: F.bodyB, fontSize: 10, letterSpacing: 1.2 },
  crumbSeparator: { color: '#4B5563', fontFamily: F.body, fontSize: 11 },
  crumbActive: {
    flexShrink: 1,
    color: WEB.muted,
    fontFamily: F.bodyB,
    fontSize: 10,
    letterSpacing: 1.1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 20,
    marginTop: 14,
  },
  titleRowStack: { flexDirection: 'column', alignItems: 'stretch', gap: 14 },
  titleCopy: { flex: 1, minWidth: 0 },
  pageTitle: {
    color: WEB.text,
    fontFamily: F.disp,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: -0.7,
  },
  pageTitleDesktop: { fontSize: 36, lineHeight: 42, letterSpacing: -1 },
  dirtyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.28)',
    backgroundColor: 'rgba(245, 158, 11, 0.09)',
  },
  dirtyDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: WEB.amber },
  dirtyLabel: { color: WEB.amber, fontFamily: F.bodyS, fontSize: 10.5 },
  pageActions: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 0 },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 10,
    backgroundColor: WEB.red,
  },
  primaryButtonHover: { backgroundColor: '#BE123C' },
  primaryButtonDisabled: { opacity: 0.7 },
  primaryButtonLabel: { color: WEB.text, fontFamily: F.bodyS, fontSize: 13.5 },
  ghostButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    paddingHorizontal: 13,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: WEB.border,
  },
  ghostButtonHover: { backgroundColor: WEB.hover, borderColor: '#333741' },
  ghostButtonLabel: { color: WEB.muted, fontFamily: F.bodyS, fontSize: 12.5 },

  /* Campos ------------------------------------------------------------------ */
  fieldsCard: {
    marginTop: 22,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.card,
    zIndex: 30,
  },
  fieldsRow: { position: 'relative', zIndex: 40, flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  fieldsCardStack: { flexDirection: 'column', alignItems: 'stretch' },
  fieldBlock: { minWidth: 0 },
  fieldName: { flex: 1.5 },
  fieldStudent: { flex: 1.2 },
  fieldFocus: { flex: 1 },
  fieldLabel: {
    color: WEB.dim,
    fontFamily: F.bodyM,
    fontSize: 10,
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    marginBottom: 7,
  },
  input: {
    height: 46,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.input,
    color: WEB.text,
    fontFamily: F.body,
    fontSize: 14,
    ...Platform.select({ web: { outlineStyle: 'none' } as any, default: {} }),
  },
  readonlyField: {
    height: 46,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.input,
  },
  readonlyFieldText: { color: WEB.text, fontFamily: F.body, fontSize: 14 },
  notesBlock: { marginTop: 14 },
  notesInput: {
    minHeight: 74,
    paddingHorizontal: 12,
    paddingTop: 11,
    paddingBottom: 11,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.input,
    color: WEB.text,
    fontFamily: F.body,
    fontSize: 13.5,
    lineHeight: 20,
    ...Platform.select({ web: { outlineStyle: 'none', resize: 'vertical' } as any, default: {} }),
  },
  notesReadonly: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.input,
    color: WEB.text,
    fontFamily: F.body,
    fontSize: 13.5,
    lineHeight: 20,
  },
  notesLocked: {
    position: 'relative',
    borderRadius: 9,
    overflow: 'hidden',
  },
  notesLockedHover: { opacity: 0.9 },
  notesLockedOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    backgroundColor: 'rgba(9, 11, 15, 0.72)',
  },
  notesLockedLabel: { color: WEB.redSoft, fontFamily: F.bodyS, fontSize: 12 },

  /* Dropdown ---------------------------------------------------------------- */
  dropWrap: { position: 'relative', zIndex: 30 },
  dropWrapOpen: { zIndex: 80 },
  dropButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    height: 46,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.input,
  },
  dropHover: { borderColor: '#333741', backgroundColor: WEB.hover },
  dropOpen: { borderColor: '#3F434B' },
  dropDisabled: { opacity: 0.6 },
  dropLabel: { flex: 1, color: WEB.text, fontFamily: F.body, fontSize: 14 },
  techniqueTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 2,
    paddingVertical: 6,
    borderRadius: 7,
  },
  techniqueTriggerHover: { backgroundColor: 'rgba(225, 29, 72, 0.07)' },
  techniqueTriggerLabel: { color: WEB.redSoft, fontFamily: F.bodyS, fontSize: 12.5 },
  dropMenu: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    marginTop: 4,
    padding: 5,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.card,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
    zIndex: 90,
  },
  dropMenuCompact: { left: 'auto' as any, right: 0, minWidth: 180 },
  dropMenuRight: { left: 'auto' as any, right: 0, minWidth: 180 },
  dropScroll: { maxHeight: 236 },
  dropOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 7,
  },
  dropOptionHover: { backgroundColor: WEB.hover },
  dropOptionActive: { backgroundColor: 'rgba(225, 29, 72, 0.08)' },
  dropOptionLocked: { opacity: 0.55 },
  dropOptionLabel: { flex: 1, color: WEB.muted, fontFamily: F.bodyM, fontSize: 12.5 },
  dropOptionLabelActive: { color: WEB.text, fontFamily: F.bodyS },

  /* Layout ------------------------------------------------------------------ */
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 20, marginTop: 22 },
  columnsStack: { flexDirection: 'column', alignItems: 'stretch', gap: 16 },
  mainColumn: { flex: 1.65, minWidth: 0 },
  sideColumn: { flex: 1, minWidth: 0, gap: 16 },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 14,
  },
  sectionHeadCopy: { flex: 1, minWidth: 0 },
  sectionTitle: {
    color: WEB.text,
    fontFamily: F.disp,
    fontSize: 19,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  sectionSub: { color: WEB.muted, fontFamily: F.body, fontSize: 12.5, marginTop: 4 },

  /* Exercícios -------------------------------------------------------------- */
  exerciseList: { gap: 12 },
  exerciseCard: {
    padding: 16,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.card,
    zIndex: 1,
    ...Platform.select({ web: { overflow: 'visible' } as any, default: {} }),
  },
  exerciseCardRaised: { zIndex: 40 },
  exerciseTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, zIndex: 20 },
  exerciseThumb: {
    width: 46,
    height: 46,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.input,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  exerciseThumbImage: { width: '100%', height: '100%' },
  exerciseMain: { flex: 1, minWidth: 0 },
  exerciseName: {
    color: WEB.text,
    fontFamily: F.bodyB,
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
  },
  exerciseMetaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5, marginTop: 4 },
  exerciseMeta: { color: WEB.dim, fontFamily: F.body, fontSize: 11.5, flexShrink: 1 },
  metaDot: { color: '#3F434B', fontFamily: F.body, fontSize: 11 },
  videoMetaPress: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 5 },
  videoMetaHover: { opacity: 0.75 },
  videoMetaLabel: { color: WEB.green, fontFamily: F.bodyM, fontSize: 11 },
  exerciseActions: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 },
  techniqueReadOnly: { color: WEB.redSoft, fontFamily: F.bodyS, fontSize: 12 },
  iconButton: {
    width: 30,
    height: 30,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonHover: { backgroundColor: WEB.hover },
  iconButtonActive: { backgroundColor: 'rgba(225, 29, 72, 0.1)' },

  paramsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
    paddingTop: 13,
    borderTopWidth: 1,
    borderTopColor: WEB.divider,
    zIndex: 1,
  },
  paramCell: { flexBasis: '22%', minWidth: 72, flexGrow: 1, minHeight: 38, justifyContent: 'center' },
  paramCellLabel: {
    color: WEB.dim,
    fontFamily: F.bodyM,
    fontSize: 9.5,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  paramCellValue: { color: WEB.text, fontFamily: F.bodyS, fontSize: 14, marginTop: 3 },
  exerciseTip: {
    color: WEB.muted,
    fontFamily: F.body,
    fontSize: 11.5,
    fontStyle: 'italic',
    lineHeight: 16,
    marginTop: 12,
  },

  /* Painel de edição -------------------------------------------------------- */
  editPanel: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: WEB.divider,
    gap: 14,
  },
  editPanelHead: { gap: 3 },
  editPanelTitle: { color: WEB.text, fontFamily: F.bodyS, fontSize: 12.5 },
  editPanelHint: { color: WEB.dim, fontFamily: F.body, fontSize: 11 },
  subLabel: {
    color: WEB.dim,
    fontFamily: F.bodyB,
    fontSize: 9.5,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  paramSection: { gap: 10 },
  partnerBlock: { gap: 8 },
  partnerButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: WEB.border,
  },
  partnerButtonHover: { backgroundColor: WEB.hover, borderColor: '#333741' },
  partnerButtonLabel: { color: WEB.text, fontFamily: F.bodyS, fontSize: 12 },
  partnerSelected: {
    padding: 11,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.input,
  },
  partnerLabel: { color: WEB.redSoft, fontFamily: F.bodyB, fontSize: 9, letterSpacing: 0.7 },
  partnerName: { color: WEB.text, fontFamily: F.body, fontSize: 12.5, marginTop: 3 },
  paramGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  numField: {
    flexBasis: '17%',
    minWidth: 92,
    flexGrow: 1,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.input,
    alignItems: 'center',
  },
  numInput: {
    width: '100%',
    color: WEB.text,
    fontFamily: F.bodyB,
    fontSize: 14,
    textAlign: 'center',
    padding: 0,
    ...Platform.select({ web: { outlineStyle: 'none' } as any, default: {} }),
  },
  numLabel: { color: WEB.dim, fontFamily: F.body, fontSize: 9, marginTop: 3, textAlign: 'center' },
  tempoEditRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tempoEditField: {
    flexBasis: '20%',
    minWidth: 84,
    flexGrow: 1,
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.input,
    alignItems: 'center',
  },
  tempoEditInput: {
    width: '100%',
    color: WEB.text,
    fontFamily: F.bodyB,
    fontSize: 14,
    textAlign: 'center',
    padding: 0,
    ...Platform.select({ web: { outlineStyle: 'none' } as any, default: {} }),
  },
  tempoEditLabel: { color: WEB.dim, fontFamily: F.body, fontSize: 9, marginTop: 3 },
  editActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  softButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: WEB.border,
  },
  softButtonHover: { backgroundColor: WEB.hover, borderColor: '#333741' },
  softButtonLabel: { color: WEB.text, fontFamily: F.bodyS, fontSize: 11.5 },
  removeButton: { borderColor: 'rgba(225, 29, 72, 0.3)' },
  removeButtonHover: { backgroundColor: 'rgba(225, 29, 72, 0.08)' },
  removeButtonLabel: { color: WEB.redSoft },

  /* Biblioteca / resumo ----------------------------------------------------- */
  sideCard: {
    padding: 17,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.card,
    zIndex: 10,
  },
  sideTitle: { color: WEB.text, fontFamily: F.disp, fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  sideSub: { color: WEB.muted, fontFamily: F.body, fontSize: 12, marginTop: 3 },
  summaryIdentity: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 },
  summaryAvatar: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: WEB.input,
    borderWidth: 1,
    borderColor: WEB.border,
  },
  summaryIdentityCopy: { flex: 1, minWidth: 0 },
  summaryStudent: { color: WEB.text, fontFamily: F.bodyS, fontSize: 13 },
  summaryFocus: { color: WEB.muted, fontFamily: F.body, fontSize: 11.5, marginTop: 2 },
  sideDivider: { height: 1, backgroundColor: WEB.divider, marginVertical: 14 },
  sideKicker: {
    color: WEB.dim,
    fontFamily: F.bodyB,
    fontSize: 9.5,
    letterSpacing: 1.1,
    marginBottom: 9,
  },
  dayReadonly: { color: WEB.text, fontFamily: F.body, fontSize: 13 },
  tempoRows: { gap: 9 },
  tempoRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  tempoLabel: { color: WEB.muted, fontFamily: F.body, fontSize: 12 },
  tempoValue: { fontFamily: F.bodyS, fontSize: 12.5 },
  tempoOrange: { color: WEB.amber },
  tempoBlue: { color: '#3B82F6' },
  tempoWhite: { color: WEB.text },
  sideFoot: {
    color: WEB.muted,
    fontFamily: F.body,
    fontSize: 11.5,
    fontStyle: 'italic',
    lineHeight: 17,
    marginTop: 15,
  },
  librarySearch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    height: 38,
    marginTop: 13,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.input,
  },
  librarySearchInput: {
    flex: 1,
    minWidth: 0,
    color: WEB.text,
    fontFamily: F.body,
    fontSize: 12.5,
    padding: 0,
    ...Platform.select({ web: { outlineStyle: 'none' } as any, default: {} }),
  },
  libraryClear: { padding: 1 },
  suggestionList: { marginTop: 9 },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: WEB.divider,
  },
  suggestionCopy: { flex: 1, minWidth: 0 },
  suggestionName: { color: WEB.text, fontFamily: F.bodyM, fontSize: 12 },
  suggestionMeta: { color: WEB.dim, fontFamily: F.body, fontSize: 10.5, marginTop: 2 },
  suggestionAdd: {
    width: 27,
    height: 27,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(225, 29, 72, 0.12)',
  },
  suggestionAddHover: { backgroundColor: 'rgba(225, 29, 72, 0.22)' },
  suggestionEmpty: { color: WEB.dim, fontFamily: F.body, fontSize: 11.5, paddingVertical: 12 },
  libraryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 36,
    marginTop: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: WEB.border,
  },
  libraryButtonHover: { backgroundColor: WEB.hover, borderColor: '#333741' },
  libraryButtonLabel: { color: WEB.muted, fontFamily: F.bodyS, fontSize: 11.5 },

  /* Estados ----------------------------------------------------------------- */
  emptyCard: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 38,
    paddingHorizontal: 22,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.card,
  },
  emptyIcon: {
    width: 46,
    height: 46,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(225, 29, 72, 0.1)',
    marginBottom: 2,
  },
  emptyTitle: {
    color: WEB.text,
    fontFamily: F.bodyS,
    fontSize: 14.5,
    textAlign: 'center',
    marginTop: 2,
  },
  emptyBody: { color: WEB.muted, fontFamily: F.body, fontSize: 12.5, textAlign: 'center', marginBottom: 6 },
  addExerciseButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 46,
    marginTop: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: WEB.border,
  },
  addExerciseButtonHover: { borderColor: 'rgba(225, 29, 72, 0.45)', backgroundColor: 'rgba(225, 29, 72, 0.04)' },
  addExerciseButtonLabel: { color: WEB.muted, fontFamily: F.bodyS, fontSize: 12.5 },
});
