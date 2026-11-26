import React from 'react';
import {
  View, Text, ScrollView, Pressable, StyleSheet, Modal, Platform, AppState,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeepAwake, deactivateKeepAwake } from 'expo-keep-awake';
import Animated, { FadeInDown, FadeIn, ZoomIn } from 'react-native-reanimated';
import { C, F, R, S, T, TECH_COLOR, alpha, glow } from '../theme';
import { useExec, execStats } from '../state/execStore';
import { useApp } from '../state/appStore';
import { currentStep } from '../state/execStore';
import { Step, isEffort } from '../engine/compile';
import { stepLabel } from '../engine/compile';
import { ctaLabel, guideFor, isGreenCta } from '../engine/guidance';
import { TECHS, exById, fmtKg, fmtVol, mmss, repsLabel } from '../domain/library';
import { PhaseKey } from '../domain/rigs';
import { DemoPlayer } from '../components/DemoPlayer';
import { TimerRing } from '../components/TimerRing';
import { Btn, Card, Chip, IconBtn, Kicker, Row, Spacer, Stepper, TechBadge, TechSig, Toggle } from '../components/ui';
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

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, zIndex: 100 }]}>
      <LinearGradient colors={[alpha(color, 0.18), 'transparent']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 320 }} />

      {/* HEADER */}
      <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 14, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: C.line }}>
        <Row gap={10}>
          <IconBtn name="close" onPress={ex.openMenu} />
          <View style={{ flex: 1 }}>
            <Row gap={7}>
              <Text style={[T.label, { flex: 1 }]} numberOfLines={1}>{ex.workout.title}</Text>
              {ex.preview && <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5, borderWidth: 1, borderColor: alpha(C.violet, 0.5), backgroundColor: alpha(C.violet, 0.12) }}>
                <Text style={[T.label, { color: C.violet, fontSize: 8.5 }]}>PRÉVIA</Text>
              </View>}
              <Text style={[T.label, { color }]}>{`EX ${Math.min(step.ei + 1, exCount)}/${exCount} · ${mmss(ex.elapsed)}`}</Text>
            </Row>
            <View style={{ height: 4, borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.08)', marginTop: 7, overflow: 'hidden' }}>
              <View style={{ width: `${progress}%`, height: '100%', backgroundColor: color, borderRadius: 99 }} />
            </View>
          </View>
          <IconBtn name={settings.sound ? 'volume-high' : 'volume-mute'} badge={!settings.sound} onPress={() => updateSettings({ sound: !settings.sound })} />
          <IconBtn name="pause" onPress={ex.openMenu} />
        </Row>
      </View>

      {/* BODY */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          flexGrow: 1,
          padding: S.lg,
          paddingBottom: 24,
          alignItems: 'center',
          justifyContent: step.k === 'rest' ? 'center' : 'flex-start',
          gap: 12,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View
          key={step.id}
          entering={FadeInDown.duration(320)}
          style={{
            width: '100%',
            maxWidth: 520,
            gap: 12,
            alignItems: 'center',
            justifyContent: step.k === 'rest' ? 'center' : 'flex-start',
            flex: step.k === 'rest' ? 1 : undefined,
          }}
        >
          {step.k === 'rest' ? (
            <TimerRing
              left={ex.timerLeft}
              total={ex.timerTotal || step.sec}
              color={color}
              running={ex.timerRunning}
              size={288}
              label="descanso"
              premium
            />
          ) : (
            <>
          <TechStrip step={step} color={color} />

          <DemoPlayer
            exId={step.k === 'switch' ? (step.exB?.id ?? step.ex.id) : step.k === 'pause' ? (step.next?.ex.id ?? step.ex.id) : step.ex.id}
            item={step.k === 'pause' ? step.next?.entry ?? step.entry : step.entry}
            compact={step.k === 'pause' || step.k === 'swap'}
            activeBadge={step.tech === 'bi'}
            playing={ex.demoPlaying}
            onPlayingChange={(v) => ex.setDemo(v)}
            onPhase={(p) => setPhase(p)}
          />

          <InfoCard step={step} />

          {step.k === 'work' && step.tech === 'drop' && <DropCard step={step} />}
          {step.k === 'work' && step.tech === 'bi' && step.side === 'A1' && <NextExerciseCard step={step} />}
          {step.k === 'swap' && <SwapWeights step={step} />}

          {timed && (
            <TimerRing
              left={ex.timerLeft}
              total={ex.timerTotal || step.sec}
              color={color}
              running={ex.timerRunning}
              size={step.k === 'swap' || step.k === 'switch' || step.k === 'amrap' ? 176 : 226}
            />
          )}

          <Coach text={guideFor(step)} color={color} />

          {step.k === 'work' && <WorkControls />}
          {step.k === 'amrap' && <AmrapCounter />}
          {step.k === 'prep' && <CueBox step={step} />}

          {step.k !== 'pause' && (
            <Pressable onPress={ex.skipExercise} style={xs.skip}>
              <Ionicons name="play-skip-forward" size={13} color={C.dim} />
              <Text style={[T.small, { fontSize: 11.5 }]}>pular exercício</Text>
            </Pressable>
          )}

          <StepMap />
            </>
          )}
        </Animated.View>
      </ScrollView>

      {/* FOOTER */}
      <View style={{ padding: 14, paddingBottom: insets.bottom + 14, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: 'rgba(8,9,26,0.92)' }}>
        <Row gap={10} style={{ maxWidth: 520, width: '100%', alignSelf: 'center', flexWrap: 'wrap' }}>
          {(step.k === 'rest' || step.k === 'pause') && (
            <>
              <Btn label={step.k === 'pause' ? '+10s' : '−15s'} size="sm" onPress={() => ex.addTime(step.k === 'pause' ? 10 : -15)} />
              {step.k === 'rest' && <Btn label="+30s" size="sm" onPress={() => ex.addTime(30)} />}
              <Btn label={ex.timerRunning ? 'Pausar' : 'Retomar'} icon={ex.timerRunning ? 'pause' : 'play'} size="sm" onPress={ex.toggleTimer} />
            </>
          )}
          {timed && timerStarted && step.k !== 'rest' && step.k !== 'pause' && (
            <Btn label={ex.timerRunning ? 'Pausar' : 'Retomar'} icon={ex.timerRunning ? 'pause' : 'play'} size="sm" onPress={ex.toggleTimer} />
          )}

          {ex.awaiting ? (
            <Btn label="Iniciar próxima etapa" icon="play" variant="orange" size="lg" full style={{ flex: 1 }} onPress={ex.advance} />
          ) : timed && !timerStarted ? (
            <Btn label={`${ctaLabel(step)} · ${step.sec}s`} icon="play" variant="orange" size="lg" full style={{ flex: 1 }} onPress={ex.startTimed} />
          ) : (
            <Btn
              label={ctaLabel(step)}
              icon={step.k === 'work' ? 'checkmark' : step.k === 'rest' || step.k === 'pause' ? 'play-skip-forward' : 'play'}
              variant={isGreenCta(step) ? 'green' : 'orange'}
              size="lg" full style={{ flex: 1 }}
              onPress={() => {
                if (step.k === 'work') ex.completeSet();
                else if (step.k === 'prep') ex.advance();
                else ex.skipTimer();
              }}
            />
          )}
        </Row>
      </View>

      <MenuSheet />
    </View>
  );
}

/* ---------- peças ---------- */

function TechStrip({ step, color }: { step: Step; color: string }) {
  if (!['prep', 'work', 'hold', 'amrap'].includes(step.k)) {
    return (
      <View style={{ width: '100%', alignItems: 'center' }}>
        <Text style={[T.kicker, { color, fontSize: 11 }]}>{stepLabel(step)}</Text>
      </View>
    );
  }
  const t = step.tech as keyof typeof TECHS;
  const meta = TECHS[t];
  const solid = t === 'drop';
  const info =
    t === 'drop' ? `QUEDA ${step.drop ?? 1}/${step.entry.drops}` :
    t === 'bi' ? `${step.side ?? 'A1'} · R${step.set}/${step.sets}` :
    t === 'rp' ? (step.main ? 'PRINCIPAL' : step.pause ? `MINI ${step.pause}` : 'PREP') :
    t === 'amrap' ? `${step.sec || step.entry.dur}s` :
    `SÉRIE ${step.set || 1}/${step.sets || step.entry.sets}`;
  const title =
    t === 'drop' ? 'DROP SET!' :
    t === 'bi' ? 'BLOCO COMBINADO' :
    t === 'rp' ? 'REST-PAUSE' :
    t === 'iso' ? 'ISOMETRIA' :
    t === 'amrap' ? 'EXECUÇÃO POR TEMPO' : 'EXECUÇÃO POR TEMPO';
  const icon: any = t === 'bi' ? 'link' : t === 'drop' ? 'arrow-down' : t === 'rp' ? 'pause' : t === 'iso' ? 'time-outline' : 'pulse';

  return (
    <View style={[xs.strip, solid ? { borderWidth: 0, overflow: 'hidden' } : { borderColor: alpha(color, 0.45), backgroundColor: alpha(color, 0.08) }]}>
      {solid && <LinearGradient colors={[C.orange, C.hot]} style={StyleSheet.absoluteFill} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} />}
      <Ionicons name={icon} size={19} color={solid ? '#fff' : color} />
      <Text style={[xs.stripTitle, { color: solid ? '#fff' : color }]} numberOfLines={1}>{title}</Text>
      <Spacer />
      <Text style={[T.label, { color: solid ? 'rgba(255,255,255,0.9)' : color, fontSize: 9.5 }]}>{info}</Text>
    </View>
  );
}

function InfoCard({ step }: { step: Step }) {
  const ex = step.k === 'switch' ? step.exB! : step.ex;
  const load = step.k === 'switch' ? step.entry.loadB : step.load;
  const reps =
    step.k === 'prep'
      ? step.tech === 'iso' ? `${step.entry.hold}s segurando`
        : step.tech === 'amrap' ? `${step.entry.dur}s máx. reps`
        : `${repsLabel(step.entry)} reps`
      : step.k === 'hold' ? `${step.sec}s segurando`
      : step.k === 'amrap' ? `${step.sec}s no relógio`
      : step.k === 'switch' ? `${step.entry.repsB} reps`
      : `${step.reps[0]}${step.reps[1] !== step.reps[0] ? '–' + step.reps[1] : ''} reps`;
  const pct = step.sets > 1 ? ((step.set - 1) / step.sets) * 100 : 0;

  return (
    <View style={xs.info}>
      <Text style={T.h1}>
        {ex.name}
        {step.k === 'prep' && step.tech === 'bi' && (
          <Text style={{ color: C.magenta }}>{` + ${exById(step.entry.partnerId).name}`}</Text>
        )}
      </Text>
      <Row gap={14} style={{ marginTop: 8, flexWrap: 'wrap' }}>
        <Text style={{ fontFamily: F.dispX, fontSize: 24, color: C.green }}>{fmtKg(load)}kg</Text>
        <Text style={{ fontFamily: F.bodyS, fontSize: 16, color: C.tx }}>{reps}</Text>
      </Row>
      {step.sets > 1 && (
        <View style={{ height: 6, borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.09)', marginTop: 12, overflow: 'hidden' }}>
          <View style={{ width: `${pct}%`, height: '100%', backgroundColor: C.orange, borderRadius: 99 }} />
        </View>
      )}
    </View>
  );
}

function DropCard({ step }: { step: Step }) {
  const next = Math.round(step.load * (1 - step.entry.dropPct / 100) * 2) / 2;
  const last = (step.drop ?? 1) >= (step.drops ?? 1);
  return (
    <>
      <Row gap={14} style={xs.drop}>
        <View style={xs.dropArr}><Ionicons name="arrow-down" size={20} color={C.orange} /></View>
        <View style={{ flex: 1 }}>
          <Text style={T.small}>{last ? 'Última queda — até a falha' : 'Ao falhar, reduzir para'}</Text>
          <Text style={{ fontFamily: F.dispX, fontSize: 22, color: C.tx }}>{last ? 'MÁXIMO' : `${fmtKg(next)}kg`}</Text>
        </View>
      </Row>
      <Row gap={9} style={{ justifyContent: 'center' }}>
        {Array.from({ length: step.drops ?? 1 }).map((_, i) => {
          const n = i + 1, cur = step.drop ?? 1;
          return (
            <View key={i} style={{
              width: 15, height: 15, borderRadius: 8,
              backgroundColor: n < cur ? C.orange : 'transparent',
              borderWidth: n === cur ? 2 : 1,
              borderColor: n <= cur ? C.orange : C.line2,
            }} />
          );
        })}
      </Row>
    </>
  );
}

function NextExerciseCard({ step }: { step: Step }) {
  if (!step.exB) return null;
  return (
    <Row gap={13} style={xs.next}>
      <View style={{ width: 104, aspectRatio: 16 / 9, borderRadius: R.sm, overflow: 'hidden', borderWidth: 1, borderColor: C.line2 }}>
        <DemoPlayer exId={step.exB.id} item={step.entry} hideControls playing={false} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[T.label, { color: C.magenta, fontSize: 9 }]}>A SEGUIR · SEM DESCANSO</Text>
        <Text style={[T.h3, { marginTop: 3 }]} numberOfLines={2}>{step.exB.name}</Text>
        <Text style={[T.mono, { color: C.mut, marginTop: 4 }]}>
          {step.entry.repsB} reps{step.entry.loadB ? ` · ${fmtKg(step.entry.loadB)}kg` : ''}
        </Text>
      </View>
    </Row>
  );
}

function SwapWeights({ step }: { step: Step }) {
  return (
    <Row gap={16} style={{ justifyContent: 'center' }}>
      <Text style={{ fontFamily: F.dispX, fontSize: 36, color: C.dim, textDecorationLine: 'line-through' }}>
        {fmtKg(step.from ?? 0)}<Text style={{ fontSize: 15 }}> kg</Text>
      </Text>
      <Ionicons name="arrow-forward" size={26} color={C.orange} />
      <Text style={{ fontFamily: F.dispX, fontSize: 40, color: C.orange }}>
        {fmtKg(step.to ?? 0)}<Text style={{ fontSize: 16, color: C.dim }}> kg</Text>
      </Text>
    </Row>
  );
}

function Coach({ text, color }: { text: string; color: string }) {
  return (
    <Row gap={12} style={[xs.coach, { borderColor: alpha(color, 0.32), backgroundColor: alpha(color, 0.07) }]}>
      <Ionicons name="flash" size={17} color={color} style={{ marginTop: 2 }} />
      <Text style={[T.body, { flex: 1, fontSize: 13.5 }]}>{text}</Text>
    </Row>
  );
}

function CueBox({ step }: { step: Step }) {
  return (
    <View style={xs.info}>
      <Row gap={7} style={{ marginBottom: 6 }}>
        <Ionicons name="locate-outline" size={13} color={C.dim} />
        <Text style={T.label}>execução</Text>
      </Row>
      <Text style={T.small}>{step.ex.cue}</Text>
      {step.tech === 'bi' && (
        <>
          <View style={{ height: 1, backgroundColor: C.line, marginVertical: 9 }} />
          <Text style={T.small}>
            <Text style={{ color: C.magenta, fontFamily: F.bodyS }}>A2 · {exById(step.entry.partnerId).name}: </Text>
            {exById(step.entry.partnerId).cue}
          </Text>
        </>
      )}
    </View>
  );
}

function WorkControls() {
  const reps = useExec((s) => s.reps);
  const load = useExec((s) => s.load);
  const rpe = useExec((s) => s.rpe);
  const step = useExec((s) => s.step);
  const setRpe = useExec((s) => s.setRpe);

  return (
    <>
      <Row gap={12} style={{ width: '100%', flexWrap: 'wrap' }}>
        <View style={xs.ctl}>
          <Text style={T.label}>Reps feitas</Text>
          <Stepper value={reps} onChange={(v) => step('reps', v - reps)} min={0} max={99} />
        </View>
        <View style={xs.ctl}>
          <Text style={T.label}>Carga usada</Text>
          <Stepper value={load} onChange={(v) => step('load', v - load)} step={2.5} min={0} max={600} suffix="kg" decimals={load % 1 ? 1 : 0} />
        </View>
      </Row>
      <Row gap={7} style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
        <Text style={[T.label, { marginRight: 3 }]}>Esforço (RPE)</Text>
        {[6, 7, 8, 9, 10].map((v) => (
          <Pressable
            key={v}
            onPress={() => setRpe(v)}
            style={[xs.rpe, rpe === v && { backgroundColor: C.orange, borderColor: C.orange }]}
          >
            <Text style={{ fontFamily: F.monoB, fontSize: 14, color: rpe === v ? C.bg : C.mut }}>{v}</Text>
          </Pressable>
        ))}
      </Row>
    </>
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

function Complete() {
  const insets = useSafeAreaInsets();
  const ex = useExec();
  const stats = execStats(ex);
  const groups = React.useMemo(() => {
    const g: { ei: number; exId: string; name: string; tech: any; logs: typeof ex.logs }[] = [];
    ex.logs.forEach((l) => {
      const found = g.find((x) => x.ei === l.ei && x.exId === l.exId);
      if (found) found.logs.push(l);
      else g.push({ ei: l.ei, exId: l.exId, name: l.exName, tech: l.tech, logs: [l] });
    });
    return g;
  }, [ex.logs]);

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, zIndex: 100 }]}>
      <LinearGradient colors={[alpha(C.green, 0.16), 'transparent']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 300 }} />
      <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 14, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: C.line }}>
        <Row gap={10}>
          <IconBtn name="close" onPress={ex.discard} />
          <View style={{ flex: 1 }}>
            <Text style={[T.label, { flex: 1 }]} numberOfLines={1}>{ex.workout?.title}</Text>
            <View style={{ height: 4, borderRadius: 99, backgroundColor: C.green, marginTop: 7 }} />
          </View>
          <Text style={[T.label, { color: C.green }]}>{ex.partial ? 'PARCIAL' : 'CONCLUÍDO'}</Text>
        </Row>
      </View>

      <ScrollView contentContainerStyle={{ padding: S.lg, alignItems: 'center', gap: 14, paddingBottom: 30 }}>
        <Animated.View entering={ZoomIn.duration(450)} style={{ width: 86, height: 86, borderRadius: 43, backgroundColor: alpha(C.green, 0.12), borderWidth: 2, borderColor: C.green, alignItems: 'center', justifyContent: 'center', marginTop: 10 }}>
          <Ionicons name="checkmark" size={40} color={C.green} />
        </Animated.View>
        <Text style={T.hero}>{ex.partial ? 'Treino encerrado' : 'Treino concluído!'} 💪</Text>
        <Text style={[T.small, { textAlign: 'center', maxWidth: 380 }]}>
          {ex.partial ? 'As séries executadas foram registradas.' : 'Cada técnica, cada queda, cada pausa — tudo no ritmo certo.'}
        </Text>

        <Row gap={9} style={{ width: '100%', maxWidth: 520, flexWrap: 'wrap' }}>
          {[[mmss(stats.duration), 'tempo'], [fmtVol(stats.volume), 'volume kg'], [String(stats.sets), 'séries'], [stats.rpeAvg ?? '—', 'rpe médio']].map(([v, l]) => (
            <View key={l as string} style={xs.tg}>
              <Text style={{ fontFamily: F.disp, fontSize: 19, color: C.tx }}>{v}</Text>
              <Text style={[T.label, { marginTop: 2 }]}>{l}</Text>
            </View>
          ))}
        </Row>

        <View style={{ width: '100%', maxWidth: 520, gap: 10 }}>
          {groups.map((g, i) => (
            <View key={`${g.ei}-${g.exId}-${i}`} style={xs.logTable}>
              <Row gap={9} style={xs.logHead}>
                <TechSig tech={g.tech} w={30} />
                <Text style={[T.h3, { flex: 1, fontSize: 13 }]} numberOfLines={1}>{g.name}</Text>
                <Text style={[T.label, { color: TECHS[g.tech as keyof typeof TECHS]?.color }]}>{TECHS[g.tech as keyof typeof TECHS]?.short}</Text>
              </Row>
              {g.logs.map((l, j) => (
                <Row key={j} gap={10} style={xs.logRow}>
                  <Text style={[T.mono, { color: TECHS[l.tech]?.color ?? C.orange, minWidth: 92, fontSize: 11.5 }]}>{l.label}</Text>
                  <Text style={[T.mono, { color: C.tx }]}>
                    {l.tech === 'iso' ? `${l.secs}s segurado` : `${l.reps} reps`}
                  </Text>
                  {!!l.load && <Text style={[T.mono, { color: C.mut }]}>· {fmtKg(l.load)} kg</Text>}
                  {l.tech === 'amrap' && !!l.secs && <Text style={[T.mono, { color: C.mut }]}>· em {l.secs}s</Text>}
                  {!!l.rpe && <Text style={[T.mono, { color: C.mut }]}>· RPE {l.rpe}</Text>}
                </Row>
              ))}
            </View>
          ))}
          {!groups.length && <Text style={T.small}>Nenhuma série registrada.</Text>}
        </View>
      </ScrollView>

      <View style={{ padding: 14, paddingBottom: insets.bottom + 14, borderTopWidth: 1, borderTopColor: C.line }}>
        <Btn
          label={ex.preview ? 'Encerrar prévia' : ex.partial ? 'Salvar sessão parcial' : 'Salvar e concluir'}
          icon="checkmark" variant="green" size="lg" full onPress={ex.save}
          style={{ maxWidth: 520, alignSelf: 'center', width: '100%' }}
        />
      </View>
    </View>
  );
}

const xs = StyleSheet.create({
  strip: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 14, borderRadius: R.md, borderWidth: 1 },
  stripTitle: { fontFamily: F.dispX, fontSize: 17, letterSpacing: 0.3, textTransform: 'uppercase' },
  info: { width: '100%', backgroundColor: C.s1, borderWidth: 1, borderColor: C.line, borderRadius: R.lg, padding: 16 },
  drop: { width: '100%', backgroundColor: C.s2, borderWidth: 1, borderColor: alpha(C.orange, 0.35), borderRadius: R.lg, padding: 14 },
  dropArr: { width: 44, height: 44, borderRadius: 22, backgroundColor: alpha(C.orange, 0.15), borderWidth: 1, borderColor: alpha(C.orange, 0.4), alignItems: 'center', justifyContent: 'center' },
  next: { width: '100%', backgroundColor: C.s2, borderWidth: 1, borderColor: alpha(C.magenta, 0.35), borderRadius: R.lg, padding: 12 },
  coach: { width: '100%', borderWidth: 1, borderRadius: R.md, padding: 14, alignItems: 'flex-start' },
  ctl: { flex: 1, minWidth: 158, backgroundColor: C.s1, borderWidth: 1, borderColor: C.line2, borderRadius: R.lg, padding: 13, gap: 9, alignItems: 'center' },
  rpe: { width: 42, height: 38, borderRadius: R.sm, borderWidth: 1, borderColor: C.line2, backgroundColor: C.s1, alignItems: 'center', justifyContent: 'center' },
  bigBtn: { width: 74, height: 64, borderRadius: R.lg, borderWidth: 1, borderColor: C.line2, backgroundColor: C.s1, alignItems: 'center', justifyContent: 'center' },
  skip: { position: 'absolute', top: -4, right: 0, flexDirection: 'row', alignItems: 'center', gap: 5, padding: 6 },
  scrim: { flex: 1, backgroundColor: C.scrim, justifyContent: 'flex-end' },
  sheet: { backgroundColor: C.s1, borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl, borderWidth: 1, borderColor: C.line2, padding: 20 },
  tg: { flexGrow: 1, minWidth: 100, backgroundColor: C.s1, borderWidth: 1, borderColor: C.line, borderRadius: R.md, padding: 11, alignItems: 'center' },
  logTable: { backgroundColor: C.s1, borderWidth: 1, borderColor: C.line, borderRadius: R.md, overflow: 'hidden' },
  logHead: { backgroundColor: C.s2, paddingVertical: 11, paddingHorizontal: 14 },
  logRow: { paddingVertical: 9, paddingHorizontal: 14, borderTopWidth: 1, borderTopColor: C.line, flexWrap: 'wrap' },
});