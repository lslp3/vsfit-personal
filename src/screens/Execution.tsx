import React from 'react';
import {
  View, Text, ScrollView, Pressable, StyleSheet, Modal, Platform, AppState,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeepAwake, deactivateKeepAwake } from 'expo-keep-awake';
import Animated, { FadeInDown, FadeIn, ZoomIn } from 'react-native-reanimated';
import { C, F, R, T, TECH_COLOR, alpha, glow } from '../theme';
import { useExec, execStats } from '../state/execStore';
import { useApp } from '../state/appStore';
import { currentStep } from '../state/execStore';
import { Step, isEffort } from '../engine/compile';
import { ctaLabel, guideFor } from '../engine/guidance';
import { SetLog, Technique } from '../domain/types';
import { DEFAULT_TEMPO, exById, fmtKg, fmtVol, mmss, repsLabel } from '../domain/library';
import { PhaseKey } from '../domain/rigs';
import { DemoPlayer } from '../components/DemoPlayer';
import { TempoStrip } from '../components/TempoStrip';
import { TimerRing } from '../components/TimerRing';
import { Btn, IconBtn, Row, Toggle } from '../components/ui';
import { LinearGradient } from '../components/LinearGradient';
import { haptic } from '../services/native';
import { openModal } from '../state/uiStore';

const TAG = 'forja-exec';

export default function Execution() {
  const insets = useSafeAreaInsets();
  const ex = useExec();
  const settings = useApp((s) => s.settings);
  const updateSettings = useApp((s) => s.updateSettings);
  const [phase, setPhase] = React.useState<PhaseKey | null>(null);
  const step = currentStep(ex);

  useKeepAwake(TAG);

  React.useEffect(() => {
    if (!settings.keepAwake) deactivateKeepAwake(TAG);
  }, [settings.keepAwake]);

  React.useEffect(() => {
    const id = setInterval(() => useExec.getState().tick(), 100);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') useExec.getState().tick(); });
    return () => { clearInterval(id); sub.remove(); deactivateKeepAwake(TAG); };
  }, []);

  React.useEffect(() => { setPhase(null); }, [ex.i]);

  if (!ex.active || !ex.workout) return null;
  if (ex.finished) return <Complete />;
  if (!step) return null;

  const color = step.k === 'rest' ? C.orange : TECH_COLOR[step.tech] ?? C.orange;
  const exCount = ex.workout.items.length;
  const progress = Math.round((ex.i / Math.max(1, ex.steps.length)) * 100);
  const timed = ['rest', 'pause', 'swap', 'switch', 'hold', 'amrap'].includes(step.k);
  const timerStarted = ex.timerTotal > 0;

  // Tres layouts visuais, sem tocar na maquina de timers/series.
  const layout: 'executing' | 'combined' | 'rest' =
    step.k === 'switch' ? 'combined'
      : step.k === 'rest' || step.k === 'pause' ? 'rest'
        : 'executing';

  // Mesma maquina de estados de antes — a transicao combinada so avanca no toque do aluno.
  const onCta = () => {
    if (layout === 'combined') ex.advance();
    else if (ex.awaiting) ex.advance();
    else if (timed && !timerStarted) ex.startTimed();
    else if (step.k === 'work') ex.completeSet();
    else if (step.k === 'prep') ex.advance();
    else ex.skipTimer();
  };
  const restDone = layout === 'rest' && timerStarted && ex.timerLeft <= 0;
  const dropStage = step.tech === 'drop' && (step.k === 'work' || step.k === 'swap');
  const dropTransition = step.k === 'swap' && step.tech === 'drop';
  const rpPause = step.tech === 'rp' && step.k === 'pause';
  const isoMode = step.tech === 'iso';
  const isoDone = isoMode && timerStarted && ex.timerLeft <= 0;
  const dropTotal = step.drops ?? step.entry.drops ?? 1;
  const dropActive = step.k === 'swap' ? (step.drop ?? 0) + 1 : (step.drop ?? 1);
  const ctaText = layout === 'combined'
    ? `Iniciar ${step.exB?.name ?? 'próximo exercício'}`
    : rpPause
      ? 'Iniciar Reps Extras'
      : isoMode
        ? isoDone ? 'Série Concluída ✓'
          : timerStarted ? 'Concluir Isometria'
          : step.k === 'hold' ? 'Iniciar Isometria' : 'Preparar Posição'
        : layout === 'rest'
          ? restDone ? 'Próximo exercício' : ctaLabel(step)
          : dropStage
            ? dropTransition ? 'Iniciar Próxima Queda' : dropActive < dropTotal ? 'Próxima Queda' : 'Finalizar Drop'
            : ex.awaiting
              ? 'Iniciar próxima etapa'
              : timed && !timerStarted ? `${ctaLabel(step)} · ${step.sec}s` : ctaLabel(step);

  return (
    <View style={xs.root}>
      {/* HEADER MINIMALISTA */}
      <View style={[xs.header, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={ex.openMenu} accessibilityRole="button" accessibilityLabel="Fechar" hitSlop={8} style={xs.iconBtn}>
          <Ionicons name="close" size={24} color="#FFFFFF" />
        </Pressable>

        <View style={xs.headerCenter}>
          <Text style={xs.headerMeta} numberOfLines={1}>
            {`EX ${Math.min(step.ei + 1, exCount)}/${exCount} • ${mmss(ex.elapsed)}`}{ex.preview ? ' • PRÉVIA' : ''}
          </Text>
          <View style={xs.progressTrack}>
            <View style={[xs.progressFill, { width: `${progress}%` }]} />
          </View>
        </View>

        <Pressable
          onPress={() => updateSettings({ sound: !settings.sound })}
          accessibilityRole="button"
          accessibilityLabel={settings.sound ? 'Silenciar som' : 'Ativar som'}
          hitSlop={8}
          style={xs.iconBtn}
        >
          <Ionicons name={settings.sound ? 'volume-high' : 'volume-mute'} size={24} color="#FFFFFF" />
        </Pressable>
        <Pressable onPress={ex.openMenu} accessibilityRole="button" accessibilityLabel="Pausar" hitSlop={8} style={xs.iconBtn}>
          <Ionicons name="pause" size={24} color="#FFFFFF" />
        </Pressable>
      </View>

      {/* BODY · execucao / transicao combinada / descanso */}
      <ScrollView style={xs.scroll} contentContainerStyle={xs.scrollContent} showsVerticalScrollIndicator={false}>
        <Animated.View
          key={step.id}
          entering={FadeInDown.duration(320)}
          style={[
            xs.stepWrap,
            (layout === 'rest' || layout === 'combined') && xs.stepWrapCenter,
          ]}
        >
          {layout === 'rest' ? (
            rpPause ? <RestPauseScreen step={step} /> : <RestScreen step={step} color={color} />
          ) : layout === 'combined' ? (
            <CombinedTransition step={step} />
          ) : (
            <>
              {isoMode ? (
                <IsoScreen
                  step={step}
                  phase={phase}
                  playing={ex.demoPlaying}
                  onPlayingChange={(v) => ex.setDemo(v)}
                  onPhase={(p) => setPhase(p)}
                />
              ) : (
                <>
                  <VideoCard
                    step={step}
                    phase={phase}
                    playing={ex.demoPlaying}
                    onPlayingChange={(v) => ex.setDemo(v)}
                    onPhase={(p) => setPhase(p)}
                  />

                  <InfoCard step={step} />

                  {dropStage
                    ? <DropLadder step={step} />
                    : step.tech === 'rp'
                      ? <RestPauseGuide step={step} />
                      : <InstructionCard step={step} />}

                  {timed && (
                    <View style={xs.timerBlock}>
                      <TimerRing
                        left={ex.timerLeft}
                        total={ex.timerTotal || step.sec}
                        color={dropTransition ? '#E8112D' : color}
                        running={ex.timerRunning}
                        size={step.k === 'swap' || step.k === 'amrap' ? 176 : 226}
                        label={dropTransition ? 'TROCA DE CARGA' : undefined}
                        labelStyle={dropTransition ? xs.dropTimerLabel : undefined}
                      />
                      {dropTransition && (
                        <Text style={xs.dropTransitionHint}>Troque a carga e prepare-se. Sem descanso longo.</Text>
                      )}
                    </View>
                  )}

                  {step.k === 'work' && <WorkControls step={step} />}
                  {step.k === 'amrap' && <AmrapCounter />}
                </>
              )}

              <Pressable onPress={ex.skipExercise} style={xs.skip}>
                <Ionicons name="play-skip-forward" size={13} color="#8E8E93" />
                <Text style={xs.skipLabel}>pular exercício</Text>
              </Pressable>

              <StepMap />
            </>
          )}
        </Animated.View>
      </ScrollView>

      {/* FOOTER */}
      <View style={[xs.footer, { paddingBottom: insets.bottom + 12 }]}>
        <View style={xs.footerInner}>
          {isoMode && timed && timerStarted ? (
            <>
              <Pressable
                onPress={onCta}
                accessibilityRole="button"
                accessibilityLabel={ctaText}
                style={({ pressed }) => [xs.cta, pressed && xs.ctaPressed, isoDone && xs.ctaGreen]}
              >
                <Ionicons name={isoDone ? 'checkmark' : 'play'} size={18} color="#FFFFFF" />
                <Text style={xs.ctaLabel}>{ctaText}</Text>
              </Pressable>
              <Row gap={10} style={[xs.secondaryRow, xs.isoSecondaryRow]}>
                <Btn
                  label={ex.timerRunning ? 'Pausar Timer' : 'Retomar Timer'}
                  icon={ex.timerRunning ? 'pause' : 'play'}
                  size="sm"
                  onPress={ex.toggleTimer}
                />
              </Row>
            </>
          ) : (
            <>
              {timed && timerStarted && layout === 'executing' && (
                <Row gap={10} style={xs.secondaryRow}>
                  <Btn label={ex.timerRunning ? 'Pausar' : 'Retomar'} icon={ex.timerRunning ? 'pause' : 'play'} size="sm" onPress={ex.toggleTimer} />
                </Row>
              )}

              <Pressable
                onPress={onCta}
                accessibilityRole="button"
                accessibilityLabel={ctaText}
                style={({ pressed }) => [xs.cta, pressed && xs.ctaPressed, rpPause && xs.ctaGreen]}
              >
                <Ionicons name="play" size={18} color="#FFFFFF" />
                <Text style={xs.ctaLabel}>{ctaText}</Text>
              </Pressable>
            </>
          )}
        </View>
      </View>

      <MenuSheet />
    </View>
  );
}

/* ---------- peças ---------- */

const TECH_BADGE: Record<string, string> = {
  bi: '🔗 Combinado',
  drop: '🔥 Drop-set',
  rp: '⏸ Rest-Pause',
  iso: '⏱️ Isometria',
  amrap: '⚡ AMRAP',
};

function rpMainReps(step: Step): string {
  const it = step.entry;
  return it.repsMin === it.repsMax ? `${it.repsMin}` : `${it.repsMin}-${it.repsMax}`;
}

function rpMiniReps(step: Step): string {
  const it = step.entry;
  return it.miniMin === it.miniMax ? `${it.miniMin}` : `${it.miniMin}-${it.miniMax}`;
}

function rpTotalReps(step: Step): string {
  return [rpMainReps(step), ...Array.from({ length: step.entry.pauses }, () => rpMiniReps(step))].join(' + ') + ' reps';
}

/** Nome do exercicio sem repetir o parceiro na parte A2 (bug "Agachamento + Agachamento"). */
function exerciseTitle(step: Step): string {
  const current = step.k === 'switch' ? step.exB! : step.ex;
  if (step.entry.tech !== 'bi' || step.side === 'A2' || step.k === 'switch') return current.name;

  const partner = step.exB ?? exById(step.entry.partnerId);
  if (!partner || partner.id === current.id) return current.name;

  const sameName = partner.name.trim().toLocaleLowerCase('pt-BR') === current.name.trim().toLocaleLowerCase('pt-BR');
  return sameName ? current.name : `${current.name} + ${partner.name}`;
}

function VideoCard({ step, phase, playing, onPlayingChange, onPhase }: {
  step: Step;
  phase: PhaseKey | null;
  playing: boolean;
  onPlayingChange: (v: boolean) => void;
  onPhase: (p: PhaseKey | null) => void;
}) {
  const videoItem = step.k === 'pause' ? step.next?.entry ?? step.entry : step.entry;

  return (
    <View style={xs.videoSection}>
      <View style={xs.videoCard}>
        <DemoPlayer
          exId={step.k === 'switch' ? (step.exB?.id ?? step.ex.id) : step.k === 'pause' ? (step.next?.ex.id ?? step.ex.id) : step.ex.id}
          item={videoItem}
          compact={step.k === 'pause' || step.k === 'swap'}
          playing={playing}
          onPlayingChange={onPlayingChange}
          hideControls
          onPhase={onPhase}
        />
        {Platform.OS === 'android' && (
          <Pressable
            onPress={() => onPlayingChange(!playing)}
            accessibilityRole="button"
            accessibilityLabel={playing ? 'Pausar vídeo' : 'Reproduzir vídeo'}
            style={xs.videoPlayAndroid}
          >
            <View style={xs.videoPlayCircleAndroid}>
              <Ionicons name={playing ? 'pause' : 'play'} size={20} color="#FFFFFF" />
            </View>
          </Pressable>
        )}
      </View>
      <View style={xs.cadenceHeading}>
        <Ionicons name="timer-outline" size={15} color={C.orange} />
        <Text style={xs.cadenceHeadingText}>CADÊNCIA DO EXERCÍCIO</Text>
      </View>
      <TempoStrip tempo={videoItem.tempo ?? DEFAULT_TEMPO} phase={phase} />
    </View>
  );
}

function InfoCard({ step }: { step: Step }) {
  const load = step.k === 'switch' ? step.entry.loadB : step.k === 'swap' ? step.to ?? step.load : step.load;
  const dropWork = step.k === 'work' && step.tech === 'drop';
  const rpWork = step.tech === 'rp';
  const reps = rpWork
    ? rpTotalReps(step)
    : step.k === 'prep'
      ? step.tech === 'iso' ? `${step.entry.hold}s segurando`
        : step.tech === 'amrap' ? `${step.entry.dur}s máx. reps`
        : `${repsLabel(step.entry)} reps`
      : step.k === 'hold' ? `${step.sec}s segurando`
      : step.k === 'amrap' ? `${step.sec}s no relógio`
      : `${step.reps[0]}${step.reps[1] !== step.reps[0] ? '–' + step.reps[1] : ''} reps${dropWork ? ' até a falha' : ''}`;
  const badge = TECH_BADGE[step.tech];

  return (
    <View style={xs.infoCard}>
      {!!badge && <Text style={[xs.techBadge, rpWork && xs.badgeRp]}>{badge}</Text>}
      <Text style={xs.exName}>{exerciseTitle(step)}</Text>
      <View style={xs.metrics}>
        <Text style={xs.load}>{fmtKg(load)}kg</Text>
        <Text style={xs.reps}>{reps}</Text>
      </View>
      {rpWork && <Text style={xs.fixedLoad}>CARGA FIXA · NÃO TROCAR</Text>}
      {step.sets > 1 && <Text style={xs.setMeta}>{`SÉRIE ${step.set || 1}/${step.sets}`}</Text>}
    </View>
  );
}

/** Cargas de cada queda, alinhadas ao compileWorkout (round2 a cada degrau). */
function dropLoads(step: Step): number[] {
  const total = step.drops ?? step.entry.drops ?? 1;
  const pct = step.entry.dropPct || 0;
  return Array.from({ length: total }, (_, i) => Math.round(step.entry.load * Math.pow(1 - pct / 100, i) * 2) / 2);
}

function dropReps(step: Step): string {
  return step.entry.repsMin === step.entry.repsMax
    ? `${step.entry.repsMin}`
    : `${step.entry.repsMin}-${step.entry.repsMax}`;
}

/** DROP-SET: escada de quedas em cards, sem parágrafos. */
function DropLadder({ step }: { step: Step }) {
  const loads = dropLoads(step);
  const total = loads.length;
  const active = step.k === 'swap' ? (step.drop ?? 0) + 1 : (step.drop ?? 1);
  const reps = dropReps(step);
  const last = active >= total;

  return (
    <View style={xs.dropLadder}>
      <Text style={xs.dropLadderLabel}>SEQUÊNCIA DE QUEDAS</Text>
      <View style={xs.dropList}>
        {loads.map((load, i) => {
          const n = i + 1;
          const isActive = n === active;
          const isDone = n < active;
          const isLast = n === total;
          return (
            <View key={n} style={[xs.dropRow, isActive && xs.dropRowActive, isDone && xs.dropRowDone]}>
              <View style={[xs.dropNumber, isActive && xs.dropNumberActive, isDone && xs.dropNumberDone]}>
                {isDone ? (
                  <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                ) : (
                  <Text style={[xs.dropNumberText, isActive && xs.dropNumberTextActive]}>{n}</Text>
                )}
              </View>
              <Text style={[xs.dropRowText, isActive && xs.dropRowTextActive]} numberOfLines={1}>
                {`DROP ${n}: ${fmtKg(load)}kg • ${isLast ? 'Falha' : `${reps} reps`}`}
              </Text>
              {isActive && <Text style={xs.dropStatus}>EM PROGRESSO</Text>}
            </View>
          );
        })}
      </View>
      <View style={xs.dropAlert}>
        <Ionicons name="flash" size={16} color="#FBBF24" />
        <Text style={xs.dropAlertText}>
          {last
            ? 'Última queda: vá até a falha técnica.'
            : `Reduza a carga em ${step.entry.dropPct}% imediatamente. Sem descanso.`}
        </Text>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* ISOMETRIA: tempo sob tensao + postura, sem reps/carga/rpe na contagem */
/* ------------------------------------------------------------------ */

function isoTimerColor(left: number, done: boolean): string {
  if (done) return '#22C55E';
  if (left <= 3) return '#FFFFFF';
  if (left < 10) return '#F59E0B';
  return '#E8112D';
}

function IsoRpe({ value, onChange }: { value: number | null; onChange: (v: number) => void }) {
  return (
    <View style={xs.isoRpe}>
      <Text style={xs.rpeLabel}>REGISTRE O ESFORÇO · RPE</Text>
      <View style={xs.rpeRow}>
        {[6, 7, 8, 9, 10].map((v) => (
          <Pressable
            key={v}
            onPress={() => onChange(v)}
            accessibilityRole="button"
            accessibilityLabel={`RPE ${v}`}
            style={[xs.rpeBtn, value === v && xs.rpeBtnActive]}
          >
            <Text style={[xs.rpeBtnText, value === v && xs.rpeBtnTextActive]}>{v}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function IsoScreen({ step, phase, playing, onPlayingChange, onPhase }: {
  step: Step;
  phase: PhaseKey | null;
  playing: boolean;
  onPlayingChange: (v: boolean) => void;
  onPhase: (p: PhaseKey | null) => void;
}) {
  const timerLeft = useExec((s) => s.timerLeft);
  const timerTotal = useExec((s) => s.timerTotal);
  const timerRunning = useExec((s) => s.timerRunning);
  const rpe = useExec((s) => s.rpe);
  const setRpe = useExec((s) => s.setRpe);

  const target = step.entry.hold || step.sec;
  const started = timerTotal > 0;
  const done = started && timerLeft <= 0;
  const left = started ? timerLeft : target;
  const finalSeconds = started && !done && left <= 3;
  const color = isoTimerColor(left, done);

  return (
    <View style={xs.isoScreen}>
      <VideoCard
        step={step}
        phase={phase}
        playing={playing}
        onPlayingChange={onPlayingChange}
        onPhase={onPhase}
      />

      <View style={xs.isoHeader}>
        <Text style={[xs.techBadge, xs.badgeIso]}>{TECH_BADGE[step.tech]}</Text>
        <Text style={xs.exName}>{exerciseTitle(step)}</Text>
        <Row gap={12} style={xs.isoMetricsRow}>
          <Text style={xs.isoLoad}>{step.load > 0 ? `${fmtKg(step.load)}kg` : 'Peso Corporal'}</Text>
          <Text style={xs.isoTarget}>{`${target}s`}</Text>
        </Row>
        <Text style={xs.isoTargetSub}>Segure a posição</Text>
        {step.sets > 1 && <Text style={xs.setMeta}>{`SÉRIE ${step.set || 1}/${step.sets}`}</Text>}
      </View>

      <View style={[xs.isoRingWrap, finalSeconds && xs.isoRingFinal]}>
        <TimerRing
          left={left}
          total={started ? timerTotal : target}
          color={color}
          strokeWidth={8}
          size={220}
          running={timerRunning}
          label={done ? 'CONCLUÍDO' : started ? 'TEMPO SOB TENSÃO' : 'PRONTO PARA SEGURAR'}
          labelStyle={xs.isoTimerLabel}
          format="sec"
        />
      </View>

      <View style={xs.isoPosture}>
        <Row gap={10} style={xs.tipRow}>
          <Ionicons name="warning-outline" size={18} color="#F59E0B" style={xs.tipIcon} />
          <View style={xs.isoPostureBody}>
            <Text style={xs.isoPostureTitle}>POSTURA</Text>
            <Text style={xs.isoPostureText}>Coluna neutra. Abdômen contraído. Não prenda a respiração.</Text>
          </View>
        </Row>
      </View>

      {done && <IsoRpe value={rpe} onChange={setRpe} />}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* REST-PAUSE: serie principal -> micro-pausa -> reps extras           */
/* ------------------------------------------------------------------ */

function rpPhaseIndex(step: Step): number {
  if (step.k === 'pause') return (step.pause ?? 1) * 2 - 1;
  if (step.k === 'work' && step.pause) return step.pause * 2;
  return 0;
}

function rpRoundsDone(step: Step): number {
  if (step.k === 'pause') return (step.pause ?? 1) - 1;
  if (step.k === 'work' && step.pause) return step.pause;
  return 0;
}

function RpPhaseHeader({ step }: { step: Step }) {
  const done = rpRoundsDone(step);
  const total = Math.max(1, step.entry.pauses);
  const isPause = step.k === 'pause';
  const isExtra = step.k === 'work' && !!step.pause;
  const title = isPause
    ? `MICRO-PAUSA: ${step.sec}s`
    : isExtra
      ? `FASE ${(step.pause ?? 1) + 1}: +${rpMiniReps(step)} reps extras`
      : 'FASE 1: Até a falha';

  return (
    <View style={xs.rpPhase}>
      <Text style={[
        xs.rpPhaseTitle,
        isPause ? xs.rpPhasePause : isExtra ? xs.rpPhaseExtra : xs.rpPhaseMain,
      ]}>{title}</Text>
      <Text style={xs.rpRoundMeta}>{`ROUNDS DE PAUSA · ${done}/${total}`}</Text>
      <View style={xs.rpProgressTrack}>
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={[xs.rpProgressSeg, i < done && xs.rpProgressSegDone]} />
        ))}
      </View>
    </View>
  );
}

function RpRoundList({ step }: { step: Step }) {
  const current = rpPhaseIndex(step);
  const load = fmtKg(step.entry.load);
  const phases: Array<{
    idx: number; title: string; detail: string;
    icon: 'checkmark' | 'pause' | 'add'; tone: 'main' | 'pause' | 'extra';
  }> = [{
    idx: 0,
    title: 'ROUND 1 · PRINCIPAL',
    detail: `${rpMainReps(step)} reps · ${load}kg`,
    icon: 'checkmark',
    tone: 'main',
  }];

  for (let p = 1; p <= step.entry.pauses; p++) {
    phases.push({
      idx: 2 * p - 1,
      title: `MICRO-PAUSA ${p}`,
      detail: `${step.entry.pauseSec}s descanso`,
      icon: 'pause',
      tone: 'pause',
    });
    phases.push({
      idx: 2 * p,
      title: `ROUND ${p + 1} · EXTRA`,
      detail: `+${rpMiniReps(step)} reps · ${load}kg`,
      icon: 'add',
      tone: 'extra',
    });
  }

  return (
    <View style={xs.rpList}>
      {phases.map((item) => {
        const state = item.idx < current ? 'done' : item.idx === current ? 'active' : 'pending';
        const activeStyle = item.tone === 'pause'
          ? xs.rpRoundActivePause
          : item.tone === 'extra' ? xs.rpRoundActiveExtra : xs.rpRoundActive;
        const iconColor = state === 'done'
          ? '#22C55E'
          : state === 'active'
            ? item.tone === 'pause' ? '#F59E0B' : item.tone === 'extra' ? '#22C55E' : '#FFFFFF'
            : '#6B7280';

        return (
          <View key={item.idx} style={[
            xs.rpRoundRow,
            state === 'active' && activeStyle,
            state === 'done' && xs.rpRoundDone,
          ]}>
            <View style={[xs.rpRoundIcon, state === 'active' && activeStyle, state === 'done' && xs.rpRoundIconDone]}>
              <Ionicons
                name={state === 'done' ? 'checkmark' : item.icon}
                size={13}
                color={iconColor}
              />
            </View>
            <Text style={[xs.rpRoundTitle, state === 'pending' && xs.rpRoundPending]}>{item.title}</Text>
            <Text style={[xs.rpRoundDetail, state === 'pending' && xs.rpRoundPending]}>{item.detail}</Text>
          </View>
        );
      })}
    </View>
  );
}

function RpSafetyAlert() {
  return (
    <View style={xs.rpSafety}>
      <Ionicons name="warning-outline" size={16} color="#F59E0B" />
      <Text style={xs.rpSafetyText}>Não troque a carga. Use o mesmo peso da série principal.</Text>
    </View>
  );
}

function RestPauseGuide({ step }: { step: Step }) {
  return (
    <View style={xs.rpGuide}>
      <RpPhaseHeader step={step} />
      <RpRoundList step={step} />
      <RpSafetyAlert />
    </View>
  );
}

/** MICRO-PAUSA: timer de troca curta, sem controles de descanso comum. */
function RestPauseScreen({ step }: { step: Step }) {
  const timerLeft = useExec((s) => s.timerLeft);
  const timerTotal = useExec((s) => s.timerTotal);
  const timerRunning = useExec((s) => s.timerRunning);

  return (
    <View style={xs.rpPauseScreen}>
      <RpPhaseHeader step={step} />
      <TimerRing
        left={timerLeft}
        total={timerTotal || step.sec}
        color="#E8112D"
        strokeWidth={8}
        size={240}
        running={timerRunning}
        label="MICRO-PAUSA"
        labelStyle={xs.rpTimerLabel}
        format="sec"
      />
      <Text style={xs.rpPauseHint}>
        {`Respire. Mantenha a pegada. Prepare-se para +${rpMiniReps(step)} reps.`}
      </Text>
      <RpRoundList step={step} />
      <RpSafetyAlert />
    </View>
  );
}

/** TRANSIÇÃO COMBINADA: apenas preview do exercício B, sem timer gigante. */
function CombinedTransition({ step }: { step: Step }) {
  const next = step.exB;
  if (!next) return null;

  return (
    <View style={xs.transition}>
      <Text style={xs.transitionEyebrow}>A SEGUIR • SEM DESCANSO</Text>
      <View style={xs.transitionCard}>
        <View style={xs.transitionThumb}>
          <DemoPlayer exId={next.id} item={step.entry} hideControls hideBadge playing={false} />
        </View>
        <View style={xs.transitionBody}>
          <Text style={xs.transitionName} numberOfLines={2}>{next.name}</Text>
          <Text style={xs.transitionMeta}>
            {step.entry.repsB} reps{step.entry.loadB ? ` · ${fmtKg(step.entry.loadB)}kg` : ''}
          </Text>
        </View>
      </View>
      <Text style={xs.transitionHint}>{guideFor(step)}</Text>
    </View>
  );
}

/** DESCANSO: timer central + controles rápidos, sem video/instruções. */
function RestScreen({ step, color }: { step: Step; color: string }) {
  const timerLeft = useExec((s) => s.timerLeft);
  const timerTotal = useExec((s) => s.timerTotal);
  const timerRunning = useExec((s) => s.timerRunning);
  const addTime = useExec((s) => s.addTime);
  const toggleTimer = useExec((s) => s.toggleTimer);

  const done = timerTotal > 0 && timerLeft <= 0;
  const label = done ? 'DESCANSO CONCLUÍDO' : timerRunning ? 'DESCANSO' : 'PAUSADO';

  return (
    <View style={xs.restScreen}>
      <Text style={xs.restEyebrow}>RECUPERE O RITMO</Text>
      <TimerRing
        left={timerLeft}
        total={timerTotal || step.sec}
        color={color}
        strokeWidth={8}
        running={timerRunning}
        size={312}
        label={label}
        premium
      />
      <View style={xs.restPills}>
        <Pressable onPress={() => addTime(-15)} accessibilityRole="button" accessibilityLabel="Reduzir 15 segundos" style={xs.restPill}>
          <Text style={xs.restPillText}>−15s</Text>
        </Pressable>
        <Pressable onPress={() => addTime(30)} accessibilityRole="button" accessibilityLabel="Adicionar 30 segundos" style={xs.restPill}>
          <Text style={xs.restPillText}>+30s</Text>
        </Pressable>
        <Pressable
          onPress={toggleTimer}
          accessibilityRole="button"
          accessibilityLabel={timerRunning ? 'Pausar descanso' : 'Retomar descanso'}
          style={xs.restPill}
        >
          <Ionicons name={timerRunning ? 'pause' : 'play'} size={15} color="#FFFFFF" />
          <Text style={xs.restPillText}>{timerRunning ? 'Pausar' : 'Retomar'}</Text>
        </Pressable>
      </View>
      <Text style={xs.restBottomLabel}>{step.between ? 'PRÓXIMO EXERCÍCIO' : 'PRÓXIMA SÉRIE'}</Text>
    </View>
  );
}

/** Instrução técnica em um unico card limpo: dica + execução com separador sutil. */
function InstructionCard({ step }: { step: Step }) {
  const ex = step.k === 'switch' ? step.exB! : step.ex;
  const partner = step.tech === 'bi' ? exById(step.entry.partnerId) : null;
  const hasTechniqueGuide = step.tech !== 'normal';

  return (
    <View style={xs.instruction}>
      <Text style={xs.instructionTitle}>Execução</Text>
      <Text style={xs.bodyText}>{ex.cue || 'Instrução não cadastrada para este exercício.'}</Text>
      {!!partner && (
        <>
          <Text style={xs.sectionLabelPartner}>{`A2 · ${partner.name}`}</Text>
          <Text style={xs.bodyText}>{partner.cue || 'Instrução não cadastrada para este exercício.'}</Text>
        </>
      )}
      {hasTechniqueGuide && (
        <>
          <View style={xs.divider} />
          <Text style={xs.sectionLabel}>ORIENTAÇÃO DA SÉRIE</Text>
          <Row gap={10} style={xs.tipRow}>
            <Ionicons name="flash" size={18} color="#FBBF24" style={xs.tipIcon} />
            <Text style={xs.tipText}>{guideFor(step)}</Text>
          </Row>
        </>
      )}
    </View>
  );
}

function WorkControls({ step }: { step: Step }) {
  const reps = useExec((s) => s.reps);
  const load = useExec((s) => s.load);
  const rpe = useExec((s) => s.rpe);
  const setStepValue = useExec((s) => s.step);
  const setRpe = useExec((s) => s.setRpe);

  const loads = step.tech === 'drop' ? dropLoads(step) : [];
  const currentDrop = step.drop ?? 1;
  const nextDropLoad = step.tech === 'drop' ? loads[currentDrop] : undefined;

  const changeReps = (delta: number) => {
    const next = Math.max(0, Math.min(99, reps + delta));
    setStepValue('reps', next - reps);
  };
  const changeLoad = (delta: number) => {
    const next = Math.max(0, Math.min(600, Math.round((load + delta) * 2) / 2));
    setStepValue('load', next - load);
  };

  return (
    <View style={xs.controls}>
      <Text style={xs.controlsLabel}>REGISTRO DA SÉRIE</Text>
      <View style={xs.inputRow}>
        <View style={xs.inputCard}>
          <Text style={xs.inputLabel}>REPS FEITAS</Text>
          <View style={xs.inputValueRow}>
            <Pressable onPress={() => changeReps(-1)} accessibilityRole="button" accessibilityLabel="Menos uma repetição" style={xs.stepBtn}>
              <Text style={xs.stepBtnText}>−</Text>
            </Pressable>
            <Text style={xs.inputValue}>{reps}</Text>
            <Pressable onPress={() => changeReps(1)} accessibilityRole="button" accessibilityLabel="Mais uma repetição" style={xs.stepBtn}>
              <Text style={xs.stepBtnText}>+</Text>
            </Pressable>
          </View>
        </View>

        <View style={xs.inputCard}>
          <Text style={xs.inputLabel}>CARGA USADA</Text>
          <View style={xs.inputValueRow}>
            <Pressable onPress={() => changeLoad(-2.5)} accessibilityRole="button" accessibilityLabel="Reduzir carga" style={xs.stepBtn}>
              <Text style={xs.stepBtnText}>−</Text>
            </Pressable>
            <Text style={xs.inputValue}>{fmtKg(load)}</Text>
            <Pressable onPress={() => changeLoad(2.5)} accessibilityRole="button" accessibilityLabel="Aumentar carga" style={xs.stepBtn}>
              <Text style={xs.stepBtnText}>+</Text>
            </Pressable>
          </View>
          {!!nextDropLoad && <Text style={xs.inputHint}>{`PRÓXIMA QUEDA: ${fmtKg(nextDropLoad)}kg`}</Text>}
        </View>
      </View>

      <Text style={xs.rpeLabel}>ESFORÇO PERCEBIDO · RPE</Text>
      <View style={xs.rpeRow}>
        {[6, 7, 8, 9, 10].map((v) => (
          <Pressable
            key={v}
            onPress={() => setRpe(v)}
            accessibilityRole="button"
            accessibilityLabel={`RPE ${v}`}
            style={[xs.rpeBtn, rpe === v && xs.rpeBtnActive]}
          >
            <Text style={[xs.rpeBtnText, rpe === v && xs.rpeBtnTextActive]}>{v}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function AmrapCounter() {
  const reps = useExec((s) => s.reps);
  const step = useExec((s) => s.step);
  return (
    <>
      <Text style={{ fontFamily: F.monoB, fontSize: 76, lineHeight: 80, color: C.tx }}>{reps}</Text>
      <Text style={T.small}>repetições contadas</Text>
      <Row gap={14}>
        <Pressable onPress={() => step('reps', -1)} style={xs.bigBtn}><Ionicons name="remove" size={24} color={C.tx} /></Pressable>
        <Pressable onPress={() => step('reps', 1)} style={[xs.bigBtn, { backgroundColor: C.hot, borderColor: C.hot }, glow(C.hot)]}>
          <Ionicons name="add" size={28} color={C.bg} />
        </Pressable>
      </Row>
    </>
  );
}

function StepMap() {
  const steps = useExec((s) => s.steps);
  const i = useExec((s) => s.i);
  const cur = steps[i];
  if (!cur) return null;
  const mine = steps.map((s, idx) => ({ s, idx })).filter((x) => x.s.ei === cur.ei && x.s.k !== 'prep');
  return (
    <Row gap={5} style={{ justifyContent: 'center', flexWrap: 'wrap', paddingVertical: 6 }}>
      {mine.map(({ s, idx }) => {
        const wide = isEffort(s.k);
        const done = idx < i, isCur = idx === i;
        const col = s.k === 'rest' ? C.blue : s.k === 'swap' ? C.orange : s.k === 'switch' ? C.magenta : TECH_COLOR[s.tech] ?? C.orange;
        return (
          <View key={s.id} style={{
            width: wide ? 26 : 9, height: isCur ? 11 : 9, borderRadius: 99,
            backgroundColor: done ? col : 'transparent',
            borderWidth: isCur ? 2 : done ? 0 : 1,
            borderColor: isCur ? col : C.s3,
            opacity: done ? 0.85 : 1,
          }} />
        );
      })}
    </Row>
  );
}

function MenuSheet() {
  const insets = useSafeAreaInsets();
  const menu = useExec((s) => s.menu);
  const logs = useExec((s) => s.logs);
  const elapsed = useExec((s) => s.elapsed);
  const closeMenu = useExec((s) => s.closeMenu);
  const restart = useExec((s) => s.restartExercise);
  const endPartial = useExec((s) => s.endPartial);
  const discard = useExec((s) => s.discard);
  const settings = useApp((s) => s.settings);
  const update = useApp((s) => s.updateSettings);

  return (
    <Modal visible={menu} transparent animationType="fade" onRequestClose={() => closeMenu(true)}>
      <Pressable style={xs.scrim} onPress={() => closeMenu(true)}>
        <Pressable style={[xs.sheet, { paddingBottom: insets.bottom + 22 }]} onPress={(e) => e.stopPropagation()}>
          <Animated.View entering={FadeInDown.duration(240)} style={{ gap: 9 }}>
            <Text style={T.h2}>Treino pausado</Text>
            <Text style={T.small}>{logs.length} série(s) registradas · {mmss(elapsed)}</Text>
            <Toggle label="Sons e bipes" icon="volume-high-outline" value={settings.sound} onChange={(v) => update({ sound: v })} />
            <Toggle label="Vibração" icon="phone-portrait-outline" value={settings.haptics} onChange={(v) => update({ haptics: v })} />
            <Toggle label="Auto-avançar timers" icon="play-forward-outline" value={settings.autoflow} onChange={(v) => update({ autoflow: v })} />
            <Toggle label="Manter tela acesa" icon="sunny-outline" value={settings.keepAwake} onChange={(v) => update({ keepAwake: v })} />
            <Btn label="Retomar treino" icon="play" variant="orange" size="lg" full onPress={() => closeMenu(true)} style={{ marginTop: 6 }} />
            <Btn label="Reiniciar este exercício" icon="refresh" full onPress={restart} />
            <Btn label="Encerrar e salvar parcial" icon="checkmark" full onPress={endPartial} />
            <Btn label="Descartar sessão" icon="close" variant="danger" full onPress={discard} />
          </Animated.View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/* ---------- Resumo: agrupamento visual das séries (sem tocar no banco) ---------- */

interface SummaryGroup {
  ei: number;
  exId: string;
  name: string;
  group: string;
  tech: Technique;
  logs: SetLog[];
}

const SUMMARY_BADGE: Partial<Record<Technique, { label: string; color: string }>> = {
  bi: { label: 'Combinado', color: '#D946EF' },
  drop: { label: 'Drop-set', color: '#E8112D' },
  rp: { label: 'Rest-pause', color: '#06B6D4' },
  iso: { label: 'Isometria', color: '#8B5CF6' },
  amrap: { label: 'AMRAP', color: '#F59E0B' },
};

function muscleIcon(group?: string): keyof typeof Ionicons.glyphMap {
  const text = (group ?? '').toLocaleLowerCase('pt-BR');
  if (/(peito|tr[íi]ceps|supino)/.test(text)) return 'barbell-outline';
  if (/(pernas|inferiores|quadr[íi]ceps|posterior|gl[úu]teo)/.test(text)) return 'walk-outline';
  if (/(costas|dorsal|b[íi]ceps|remada)/.test(text)) return 'body-outline';
  if (/(ombros|deltoide)/.test(text)) return 'fitness-outline';
  if (/(abd[ôo]men|core)/.test(text)) return 'accessibility-outline';
  return 'barbell-outline';
}

/** "12" quando igual; "10–12" quando houve variacao. */
function summaryRange(values: number[], kg = false): string {
  const nums = values.filter((v) => Number.isFinite(v) && v > 0);
  if (!nums.length) return '0';
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const fmt = (v: number) => (kg ? fmtKg(v) : String(Math.round(v)));
  return min === max ? fmt(min) : `${fmt(min)}–${fmt(max)}`;
}

function loadSuffix(logs: SetLog[]): string {
  const loads = logs.map((l) => l.load).filter((v) => v > 0);
  return loads.length ? ` @ ${summaryRange(loads, true)}kg` : '';
}

/** Normal / combinado: uma linha consolidada em vez de uma linha por serie. */
function standardLines(logs: SetLog[]): string[] {
  return [`${logs.length} x ${summaryRange(logs.map((l) => l.reps))} reps${loadSuffix(logs)}`];
}

function timedLines(logs: SetLog[], tech: Technique): string[] {
  const secs = summaryRange(logs.map((l) => l.secs ?? 0));
  if (tech === 'iso') return [`${logs.length} x ${secs}s segurado${loadSuffix(logs)}`];
  return [`${logs.length} x ${summaryRange(logs.map((l) => l.reps))} reps em ${secs}s${loadSuffix(logs)}`];
}

/** Drop-set: agrupa quedas consecutivas em series e deduplica series identicas. */
function dropLines(logs: SetLog[]): string[] {
  const series: SetLog[][] = [];
  let current: SetLog[] = [];
  logs.forEach((l) => {
    const drop = Number(/Drop\s+(\d+)/i.exec(l.label)?.[1] ?? 0);
    if (drop <= 1 && current.length) { series.push(current); current = []; }
    current.push(l);
  });
  if (current.length) series.push(current);

  const seen = new Map<string, { first: number; count: number }>();
  series.forEach((set, idx) => {
    const body = `${summaryRange(set.map((l) => l.reps))} reps @ ${set.map((l) => `${fmtKg(l.load)}kg`).join(' → ')}`;
    const found = seen.get(body);
    if (found) found.count += 1;
    else seen.set(body, { first: idx + 1, count: 1 });
  });

  return Array.from(seen.entries()).map(([body, { first, count }]) =>
    count > 1 ? `${count} séries: ${body}` : `Série ${first}: ${body}`);
}

/** Rest-pause: principal em destaque e mini-pausas resumidas; blocos iguais viram um so. */
function restPauseLines(logs: SetLog[]): string[] {
  type Block = { main?: SetLog; minis: SetLog[] };
  const blocks: Block[] = [];
  logs.forEach((l) => {
    const isMain = /Principal/i.test(l.label);
    if (isMain || !blocks.length) blocks.push(isMain ? { main: l, minis: [] } : { minis: [] });
    if (!isMain) blocks[blocks.length - 1].minis.push(l);
  });

  const seen = new Map<string, number>();
  blocks.forEach((block) => {
    const main = block.main
      ? `Principal: ${block.main.reps} reps${loadSuffix([block.main])}`
      : '';
    const mini = block.minis.length
      ? `+ ${block.minis.length} mini-pausas de ${summaryRange(block.minis.map((l) => l.reps))} reps${loadSuffix(block.minis)}`
        + ` · ${summaryRange(block.minis.map((l) => Number(/Pausa\s+(\d+)/i.exec(l.label)?.[1] ?? 0)))}s cada`
      : '';
    const key = `${main}||${mini}`;
    seen.set(key, (seen.get(key) ?? 0) + 1);
  });

  return Array.from(seen.entries()).flatMap(([key, count]) => {
    const [main, mini] = key.split('||');
    const lines: string[] = [];
    if (main) lines.push(count > 1 ? `${count}× ${main}` : main);
    if (mini) lines.push(count > 1 ? `${count}× ${mini}` : mini);
    return lines;
  });
}

function summaryLines(group: SummaryGroup): string[] {
  if (group.tech === 'drop') return dropLines(group.logs);
  if (group.tech === 'rp') return restPauseLines(group.logs);
  if (group.tech === 'iso' || group.tech === 'amrap') return timedLines(group.logs, group.tech);
  return standardLines(group.logs);
}

function SummaryExerciseCard({ group }: { group: SummaryGroup }) {
  const badge = SUMMARY_BADGE[group.tech];
  const lines = summaryLines(group);
  return (
    <View style={xs.logCard}>
      <View style={xs.logHead}>
        <View style={[xs.muscleIcon, badge && { backgroundColor: alpha(badge.color, 0.14) }]}>
          <Ionicons name={muscleIcon(group.group)} size={16} color={badge?.color ?? C.mut} />
        </View>
        <Text style={xs.logName} numberOfLines={1}>{group.name}</Text>
        {!!badge && (
          <View style={[xs.techPill, {
            backgroundColor: alpha(badge.color, 0.16),
            borderColor: alpha(badge.color, 0.36),
          }]}>
            <Text style={[xs.techPillLabel, { color: badge.color }]}>{badge.label}</Text>
          </View>
        )}
      </View>
      <View style={xs.logBody}>
        {lines.map((line, i) => (
          <Text key={i} style={[xs.logLine, i > 0 && xs.logLineSub]}>{line}</Text>
        ))}
      </View>
    </View>
  );
}

function Complete() {
  const insets = useSafeAreaInsets();
  const ex = useExec();
  const stats = execStats(ex);
  const groups = React.useMemo<SummaryGroup[]>(() => {
    const g: SummaryGroup[] = [];
    ex.logs.forEach((l) => {
      const found = g.find((x) => x.ei === l.ei && x.exId === l.exId);
      if (found) found.logs.push(l);
      else g.push({
        ei: l.ei, exId: l.exId, name: l.exName, group: exById(l.exId).group,
        tech: l.tech, logs: [l],
      });
    });
    return g;
  }, [ex.logs]);

  const minutes = Math.max(1, Math.round(stats.duration / 60));
  const finishLabel = ex.preview ? 'Encerrar prévia' : ex.partial ? 'Salvar sessão parcial' : 'Salvar e Concluir';

  return (
    <View style={xs.root}>
      <LinearGradient colors={[alpha('#064E3B', 0.62), C.bg]} style={xs.summaryGlow} />
      <View style={[xs.summaryHeader, { paddingTop: insets.top + 10 }]}>
        <Row gap={10}>
          <IconBtn name="close" onPress={ex.discard} />
          <View style={xs.summaryHeadCenter}>
            <Text style={T.label} numberOfLines={1}>{ex.workout?.title}</Text>
            <View style={xs.summaryHeadTrack}>
              <View style={xs.summaryHeadFill} />
            </View>
          </View>
          <Text style={xs.summaryHeadStatus}>{ex.partial ? 'PARCIAL' : 'CONCLUÍDO'}</Text>
        </Row>
      </View>

      <ScrollView contentContainerStyle={xs.summaryScroll}>
        <Animated.View entering={ZoomIn.duration(450)} style={[xs.successCircle, glow(C.green, 24)]}>
          <Ionicons name="checkmark" size={44} color={C.green} />
        </Animated.View>
        <Text style={xs.successTitle}>{ex.partial ? 'Treino encerrado' : 'Treino concluído!'} 💪</Text>
        <Text style={xs.successSubtitle}>
          {ex.partial
            ? 'As séries executadas foram registradas.'
            : 'Cada técnica, cada queda, cada pausa — tudo no ritmo certo.'}
        </Text>

        <View style={xs.metricRow}>
          {[
            [`${minutes}m`, 'tempo'],
            [`${fmtVol(stats.volume)}kg`, 'volume'],
            [String(stats.sets), 'séries'],
          ].map(([value, label]) => (
            <View key={label} style={xs.metricCard}>
              <Text style={xs.metricValue} numberOfLines={1}>{value}</Text>
              <Text style={xs.metricLabel}>{label}</Text>
            </View>
          ))}
        </View>
        {stats.rpeAvg != null && (
          <View style={xs.rpeBadge}>
            <Text style={xs.summaryRpeLabel}>RPE Médio: {String(stats.rpeAvg).replace('.', ',')}</Text>
          </View>
        )}

        <View style={xs.summarySection}>
          <Text style={xs.summarySectionTitle}>LOG TÉCNICO</Text>
          {groups.map((g) => (
            <SummaryExerciseCard key={`${g.ei}-${g.exId}`} group={g} />
          ))}
          {!groups.length && <Text style={xs.emptyLog}>Nenhuma série registrada.</Text>}
        </View>
      </ScrollView>

      <View style={[xs.summaryFooter, { paddingBottom: insets.bottom + 14 }]}>
        <Pressable
          onPress={() => { haptic.tap(); ex.save(); }}
          accessibilityRole="button"
          style={({ pressed }) => [xs.finishButton, pressed && xs.finishPressed]}
        >
          <Ionicons name="checkmark" size={20} color="#FFFFFF" />
          <Text style={xs.finishLabel}>{finishLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const xs = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, backgroundColor: '#0A0B0E', zIndex: 100 },

  /* Header minimalista: X · progresso fino · som/pausa */
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 10,
    backgroundColor: '#0A0B0E', borderBottomWidth: 1, borderBottomColor: '#2A2B30',
  },
  iconBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  headerCenter: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center' },
  headerMeta: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 12, marginBottom: 6 },
  progressTrack: { width: '100%', height: 4, borderRadius: 99, backgroundColor: '#2A2B30', overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 99, backgroundColor: '#E8112D' },
  scroll: { flex: 1, backgroundColor: '#0A0B0E' },
  scrollContent: { flexGrow: 1, paddingTop: 16, paddingHorizontal: 20, paddingBottom: 112 },
  stepWrap: { width: '100%', maxWidth: 520, alignSelf: 'center', gap: 16 },
  stepWrapCenter: { flex: 1, justifyContent: 'center' },

  /* Video: o controle fica sobre o player, sem barra separada. */
  videoSection: { width: '100%', gap: 8 },
  videoCard: { width: '100%', borderRadius: 20, overflow: 'hidden', backgroundColor: '#141519' },
  cadenceHeading: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 2 },
  cadenceHeadingText: { color: C.mut, fontFamily: F.bodyB, fontSize: 10, letterSpacing: 0.8 },
  videoPlayAndroid: {
    position: 'absolute', right: 12, bottom: 12,
    width: 48, height: 48, alignItems: 'center', justifyContent: 'center',
  },
  videoPlayCircleAndroid: {
    width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(10,11,14,0.82)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.24)',
    alignItems: 'center', justifyContent: 'center',
  },

  /* Informacoes principais */
  infoCard: {
    width: '100%', backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 16, padding: 16, marginTop: 8,
  },
  techBadge: { color: '#E8112D', fontFamily: F.bodyB, fontSize: 12, fontWeight: '700', marginBottom: 6 },
  exName: { color: '#FFFFFF', fontFamily: F.dispX, fontSize: 24, lineHeight: 32, fontWeight: '700' },
  metrics: { marginTop: 8, flexWrap: 'wrap', alignItems: 'baseline' },
  load: { fontFamily: F.dispX, fontSize: 32, fontWeight: '800', color: '#22C55E' },
  reps: { fontFamily: F.bodyS, fontSize: 18, color: '#D1D5DB' },
  setMeta: { color: '#8E8E93', fontFamily: F.body, fontSize: 12, marginTop: 8 },

  /* Instrucao: dica + execucao no mesmo card, separados por linha sutil. */
  instruction: {
    width: '100%', backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 16, padding: 16,
  },
  instructionTitle: { color: '#FFFFFF', fontFamily: F.disp, fontSize: 16, fontWeight: '700', marginBottom: 8 },
  tipRow: { alignItems: 'flex-start' },
  tipIcon: { marginTop: 2 },
  tipText: { flex: 1, color: '#D1D5DB', fontFamily: F.body, fontSize: 14, lineHeight: 20 },
  divider: { height: 1, backgroundColor: '#2A2B30', marginVertical: 12 },
  sectionLabel: {
    color: '#8E8E93', fontFamily: F.bodyB, fontSize: 10, letterSpacing: 1,
    textTransform: 'uppercase', marginBottom: 6,
  },
  sectionLabelPartner: {
    color: '#E8112D', fontFamily: F.bodyB, fontSize: 10, letterSpacing: 1,
    textTransform: 'uppercase', marginTop: 12, marginBottom: 6,
  },
  bodyText: { color: '#D1D5DB', fontFamily: F.body, fontSize: 14, lineHeight: 20 },

  /* Registro: dois cards compactos + RPE */
  controls: { width: '100%', gap: 12 },
  controlsLabel: { color: '#8E8E93', fontFamily: F.bodyB, fontSize: 10, letterSpacing: 1, textTransform: 'uppercase' },
  inputRow: { width: '100%', flexDirection: 'row', gap: 12 },
  inputCard: {
    flex: 1, minWidth: 0, backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 16, padding: 14, gap: 8,
  },
  inputLabel: { color: '#8E8E93', fontFamily: F.bodyB, fontSize: 10, letterSpacing: 1, textTransform: 'uppercase' },
  inputValueRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  inputValue: { flex: 1, textAlign: 'center', color: '#FFFFFF', fontFamily: F.dispX, fontSize: 28, fontWeight: '700' },
  inputHint: { color: '#22C55E', fontFamily: F.bodyB, fontSize: 10, letterSpacing: 0.8, textAlign: 'center' },
  stepBtn: {
    width: 34, height: 34, borderRadius: 17, backgroundColor: '#1C1D22', borderWidth: 1, borderColor: '#2A2B30',
    alignItems: 'center', justifyContent: 'center',
  },
  stepBtnText: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 20, lineHeight: 22 },
  rpeLabel: { color: '#8E8E93', fontFamily: F.bodyB, fontSize: 10, letterSpacing: 1, textTransform: 'uppercase' },
  rpeRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  rpeBtn: {
    width: 46, height: 44, borderRadius: 12, backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    alignItems: 'center', justifyContent: 'center',
  },
  rpeBtnActive: { backgroundColor: '#E8112D', borderColor: '#E8112D' },
  rpeBtnText: { color: '#D1D5DB', fontFamily: F.bodyB, fontSize: 15 },
  rpeBtnTextActive: { color: '#FFFFFF' },

  /* Transição combinada: preview compacto, sem timer gigante. */
  transition: { width: '100%', alignItems: 'center', gap: 16, paddingVertical: 24 },
  transitionEyebrow: {
    color: '#E8112D', fontFamily: F.bodyB, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase',
  },
  transitionCard: {
    width: '100%', flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30', borderRadius: 16, padding: 14,
  },
  transitionThumb: {
    width: 116, height: 72, borderRadius: 10, overflow: 'hidden',
    backgroundColor: '#0A0B0E', borderWidth: 1, borderColor: '#2A2B30',
  },
  transitionBody: { flex: 1, minWidth: 0 },
  transitionName: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 19, lineHeight: 24 },
  transitionMeta: { color: '#D1D5DB', fontFamily: F.body, fontSize: 14, marginTop: 6 },
  transitionHint: { color: '#8E8E93', fontFamily: F.body, fontSize: 13, lineHeight: 19, textAlign: 'center' },

  /* Descanso premium: tudo centralizado, sem elementos de execução. */
  restScreen: { width: '100%', alignItems: 'center', justifyContent: 'center', gap: 26, paddingVertical: 24 },
  restEyebrow: { color: '#8E8E93', fontFamily: F.bodyB, fontSize: 11, letterSpacing: 2, textTransform: 'uppercase' },
  restPills: { flexDirection: 'row', gap: 10, flexWrap: 'wrap', justifyContent: 'center' },
  restPill: {
    minWidth: 96, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 99,
    backgroundColor: '#1C1D22', borderWidth: 1, borderColor: '#2A2B30',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  restPillText: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 14 },
  restBottomLabel: { color: '#6B7280', fontFamily: F.bodyB, fontSize: 10, letterSpacing: 1.5, textTransform: 'uppercase' },

  /* CTA sticky */
  footer: {
    backgroundColor: '#0A0B0E', borderTopWidth: 1, borderTopColor: '#2A2B30',
    paddingHorizontal: 20, paddingTop: 12,
  },
  footerInner: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  secondaryRow: { marginBottom: 10 },
  cta: {
    height: 56, borderRadius: 16, backgroundColor: '#E8112D',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    shadowColor: '#E8112D', shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 8,
  },
  ctaPressed: { opacity: 0.82 },
  ctaGreen: {
    backgroundColor: '#22C55E', shadowColor: '#22C55E',
  },
  ctaLabel: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 18, fontWeight: '700' },

  /* Drop-set: escada de quedas em cards + alerta compacto. */
  dropLadder: { width: '100%', marginTop: 16, gap: 8 },
  dropLadderLabel: { color: '#8E8E93', fontFamily: F.bodyB, fontSize: 10, letterSpacing: 1, textTransform: 'uppercase' },
  dropList: { width: '100%', gap: 8 },
  dropRow: {
    minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8,
  },
  dropRowActive: { backgroundColor: '#1C1D22', borderColor: '#E8112D' },
  dropRowDone: { opacity: 0.62 },
  dropNumber: {
    width: 26, height: 26, borderRadius: 13, backgroundColor: '#2A2B30',
    alignItems: 'center', justifyContent: 'center',
  },
  dropNumberActive: { backgroundColor: '#E8112D' },
  dropNumberDone: { backgroundColor: '#22C55E' },
  dropNumberText: { color: '#D1D5DB', fontFamily: F.bodyB, fontSize: 12 },
  dropNumberTextActive: { color: '#FFFFFF' },
  dropRowText: { flex: 1, minWidth: 0, color: '#D1D5DB', fontFamily: F.bodyB, fontSize: 14 },
  dropRowTextActive: { color: '#FFFFFF', fontWeight: '700' },
  dropStatus: { color: '#E8112D', fontFamily: F.bodyB, fontSize: 9, letterSpacing: 0.6, textTransform: 'uppercase' },
  dropAlert: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    backgroundColor: 'rgba(234,179,8,0.1)', borderRadius: 12, padding: 12,
  },
  dropAlertText: { flex: 1, color: '#D1D5DB', fontFamily: F.body, fontSize: 14, lineHeight: 20 },

  /* Transição de drop-set: o cronômetro é de troca de carga, não de descanso. */
  timerBlock: { width: '100%', alignItems: 'center' },
  dropTimerLabel: {
    color: '#E8112D', fontFamily: F.bodyB, fontSize: 12, fontWeight: '700',
    letterSpacing: 1, textTransform: 'uppercase',
  },
  dropTransitionHint: {
    color: '#D1D5DB', fontFamily: F.body, fontSize: 14, lineHeight: 20,
    textAlign: 'center', marginTop: 8,
  },

  /* Rest-pause: fase atual + rounds + alerta de carga fixa. */
  badgeRp: { color: '#8B5CF6' },
  fixedLoad: { color: '#22C55E', fontFamily: F.bodyB, fontSize: 10, letterSpacing: 1, marginTop: 8 },
  rpGuide: { width: '100%', gap: 12, marginTop: 16 },
  rpPhase: { width: '100%', gap: 8 },
  rpPhaseTitle: { fontFamily: F.dispX, fontSize: 22, lineHeight: 28, fontWeight: '700' },
  rpPhaseMain: { color: '#FFFFFF' },
  rpPhasePause: { color: '#F59E0B' },
  rpPhaseExtra: { color: '#22C55E' },
  rpRoundMeta: { color: '#8E8E93', fontFamily: F.bodyB, fontSize: 10, letterSpacing: 1, textTransform: 'uppercase' },
  rpProgressTrack: { width: '100%', flexDirection: 'row', gap: 6 },
  rpProgressSeg: { flex: 1, height: 4, borderRadius: 2, backgroundColor: '#2A2B30' },
  rpProgressSegDone: { backgroundColor: '#22C55E' },
  rpList: { width: '100%', gap: 8 },
  rpRoundRow: {
    minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8,
  },
  rpRoundActive: { borderColor: '#E8112D' },
  rpRoundActivePause: { borderColor: '#F59E0B' },
  rpRoundActiveExtra: { borderColor: '#22C55E' },
  rpRoundDone: { opacity: 0.62 },
  rpRoundIcon: {
    width: 22, height: 22, borderRadius: 11, backgroundColor: '#2A2B30',
    alignItems: 'center', justifyContent: 'center',
  },
  rpRoundIconDone: { backgroundColor: 'rgba(34,197,94,0.18)' },
  rpRoundTitle: { flex: 1, minWidth: 0, color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 12 },
  rpRoundDetail: { color: '#D1D5DB', fontFamily: F.body, fontSize: 11 },
  rpRoundPending: { color: '#8E8E93' },
  rpSafety: {
    width: '100%', flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    backgroundColor: 'rgba(245,158,11,0.1)', borderRadius: 12, padding: 12,
  },
  rpSafetyText: { flex: 1, color: '#D1D5DB', fontFamily: F.body, fontSize: 13, lineHeight: 19 },
  rpPauseScreen: { width: '100%', alignItems: 'center', gap: 20, paddingVertical: 8 },
  rpTimerLabel: { color: '#E8112D', fontFamily: F.bodyB, fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  rpPauseHint: { color: '#D1D5DB', fontFamily: F.body, fontSize: 14, lineHeight: 20, textAlign: 'center' },

  /* Isometria: cronômetro de precisão, postura acima de tudo. */
  isoScreen: { width: '100%', alignItems: 'center', gap: 20, paddingVertical: 8 },
  isoHeader: { width: '100%', alignItems: 'center', gap: 4 },
  badgeIso: { color: '#06B6D4' },
  isoMetricsRow: { alignItems: 'baseline', justifyContent: 'center', marginTop: 8 },
  isoLoad: { color: '#22C55E', fontFamily: F.dispX, fontSize: 32, fontWeight: '800' },
  isoTarget: { color: '#E8112D', fontFamily: F.dispX, fontSize: 48, lineHeight: 52, fontWeight: '800' },
  isoTargetSub: { color: '#D1D5DB', fontFamily: F.body, fontSize: 14 },
  isoRingWrap: { alignItems: 'center', justifyContent: 'center' },
  isoRingFinal: { shadowColor: '#FFFFFF', shadowOpacity: 0.35, shadowRadius: 20, elevation: 12 },
  isoTimerLabel: { color: '#8E8E93', fontFamily: F.bodyB, fontSize: 11, letterSpacing: 1, textTransform: 'uppercase' },
  isoPosture: {
    width: '100%', backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 16, padding: 16,
  },
  isoPostureBody: { flex: 1, minWidth: 0 },
  isoPostureTitle: { color: '#8E8E93', fontFamily: F.bodyB, fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 6 },
  isoPostureText: { color: '#FFFFFF', fontFamily: F.body, fontSize: 14, lineHeight: 20 },
  isoRpe: { width: '100%', alignItems: 'center', gap: 10, marginTop: 4 },
  isoSecondaryRow: { marginBottom: 0, marginTop: 10, justifyContent: 'center' },

  bigBtn: { width: 74, height: 64, borderRadius: R.lg, borderWidth: 1, borderColor: C.line2, backgroundColor: C.s1, alignItems: 'center', justifyContent: 'center' },
  skip: { alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 5, padding: 6 },
  skipLabel: { color: '#8E8E93', fontFamily: F.body, fontSize: 11.5 },
  scrim: { flex: 1, backgroundColor: C.scrim, justifyContent: 'flex-end' },
  sheet: { backgroundColor: C.s1, borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl, borderWidth: 1, borderColor: C.line2, padding: 20 },
  /* Resumo de treino: trofeu digital, metricas em destaque e log compacto. */
  summaryGlow: { position: 'absolute', top: 0, left: 0, right: 0, height: 320 },
  summaryHeader: {
    paddingHorizontal: 14, paddingBottom: 10,
    borderBottomWidth: 1, borderBottomColor: '#2A2B30',
  },
  summaryHeadCenter: { flex: 1, minWidth: 0 },
  summaryHeadTrack: { height: 4, borderRadius: 99, backgroundColor: '#2A2B30', marginTop: 7 },
  summaryHeadFill: { height: 4, borderRadius: 99, backgroundColor: '#22C55E' },
  summaryHeadStatus: { color: '#22C55E', fontFamily: F.bodyB, fontSize: 11, letterSpacing: 0.6 },
  summaryScroll: {
    paddingHorizontal: 20, paddingTop: 18, paddingBottom: 28,
    alignItems: 'center', gap: 16,
  },
  successCircle: {
    width: 92, height: 92, borderRadius: 46, marginTop: 6,
    backgroundColor: 'rgba(34,197,94,0.12)', borderWidth: 2, borderColor: '#22C55E',
    alignItems: 'center', justifyContent: 'center',
  },
  successTitle: {
    color: '#FFFFFF', fontFamily: F.dispX, fontSize: 28, lineHeight: 34,
    fontWeight: '800', textAlign: 'center',
  },
  successSubtitle: {
    color: '#D1D5DB', fontFamily: F.body, fontSize: 14, lineHeight: 21,
    textAlign: 'center', maxWidth: 380,
  },
  metricRow: { width: '100%', maxWidth: 520, flexDirection: 'row', gap: 9 },
  metricCard: {
    flex: 1, minWidth: 0, backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 12, padding: 12, alignItems: 'center',
  },
  metricValue: {
    color: '#FFFFFF', fontFamily: F.dispX, fontSize: 22, fontWeight: '700', textAlign: 'center',
  },
  metricLabel: {
    color: '#8E8E93', fontFamily: F.bodyB, fontSize: 10, letterSpacing: 0.9,
    textTransform: 'uppercase', marginTop: 5, textAlign: 'center',
  },
  rpeBadge: {
    alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 7,
    borderRadius: 999, backgroundColor: 'rgba(232,17,45,0.2)',
  },
  summaryRpeLabel: { color: '#E8112D', fontFamily: F.bodyB, fontSize: 12, textAlign: 'center' },
  summarySection: { width: '100%', maxWidth: 520, gap: 10 },
  summarySectionTitle: {
    color: '#8E8E93', fontFamily: F.bodyB, fontSize: 10, letterSpacing: 1.2,
    textTransform: 'uppercase', marginBottom: 2,
  },
  logCard: {
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 16, padding: 16,
  },
  logHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  muscleIcon: {
    width: 30, height: 30, borderRadius: 9, backgroundColor: '#2A2B30',
    alignItems: 'center', justifyContent: 'center',
  },
  logName: { flex: 1, color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 16, fontWeight: '700' },
  techPill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, borderWidth: 1 },
  techPillLabel: { fontFamily: F.bodyB, fontSize: 11 },
  logBody: { marginTop: 10, gap: 6 },
  logLine: { color: '#D1D5DB', fontFamily: F.body, fontSize: 14, lineHeight: 20 },
  logLineSub: { color: '#8E8E93', fontSize: 13, paddingLeft: 12 },
  emptyLog: { color: '#8E8E93', fontFamily: F.body, fontSize: 14, textAlign: 'center' },
  summaryFooter: {
    paddingHorizontal: 14, paddingTop: 12,
    borderTopWidth: 1, borderTopColor: '#2A2B30',
  },
  finishButton: {
    height: 56, width: '100%', maxWidth: 520, alignSelf: 'center',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    borderRadius: 16, backgroundColor: '#22C55E',
    shadowColor: '#22C55E', shadowOpacity: 0.3, shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 }, elevation: 8,
  },
  finishPressed: { opacity: 0.85 },
  finishLabel: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 16, fontWeight: '700' },
});