import { Platform } from 'react-native';
import { C, TECH_COLOR } from '../theme';
import { Exercise, TechMeta, Technique, Tempo, WorkoutItem } from './types';
import { EXERCISE_MEDIA } from './mediaCatalog';

export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
export const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

export const TECHS: Record<Technique, TechMeta> = {
  normal: {
    key: 'normal', name: 'Série convencional', short: 'Convencional', color: TECH_COLOR.normal,
    desc: 'Séries com descanso completo entre elas. A base de tudo.',
    prep: 'Siga o ritmo do vídeo: cadência controlada e descanso completo entre as séries.',
    example: '4× 10–12 reps · 90s de descanso',
  },
  drop: {
    key: 'drop', name: 'Drop-set', short: 'Drop-set', color: TECH_COLOR.drop,
    desc: 'Falhou? Reduza a carga e continue imediatamente, sem descanso.',
    prep: 'Deixe anilhas e halteres fáceis de trocar: as quedas são sem descanso.',
    example: '12 reps → −20% → falha → −20% → falha',
  },
  rp: {
    key: 'rp', name: 'Rest-pause', short: 'Rest-pause', color: TECH_COLOR.rp,
    desc: 'Vá até a falha, pause poucos segundos e faça mais reps com a MESMA carga.',
    prep: 'Após a série principal o app cronometra pausas curtas e libera mini-séries até a falha.',
    example: '12 reps + 3 pausas de 15s com mini-séries',
  },
  bi: {
    key: 'bi', name: 'Exercício combinado', short: 'Combinado', color: TECH_COLOR.bi,
    desc: 'Dois exercícios em sequência, sem descanso entre eles. Descanso só ao fechar a dupla.',
    prep: 'Posicione os dois exercícios antes de começar. A troca entre eles é sem descanso.',
    example: 'Crucifixo 12 reps → Flexão 15 reps → descanso',
  },
  iso: {
    key: 'iso', name: 'Isometria', short: 'Isometria', color: TECH_COLOR.iso,
    desc: 'Sem repetições: segure a contração parada pelo tempo definido.',
    prep: 'O app troca reps por um cronômetro de sustentação, com guia de respiração.',
    example: '3× 30s segurando na metade do movimento',
  },
  amrap: {
    key: 'amrap', name: 'AMRAP', short: 'AMRAP', color: TECH_COLOR.amrap,
    desc: 'Máximo de repetições dentro de um tempo. O app conta o tempo e você toca cada rep.',
    prep: 'Contra o relógio: técnica limpa vale mais que velocidade.',
    example: '45s para o máximo de reps com técnica limpa',
  },
};

export const TECH_KEYS = Object.keys(TECHS) as Technique[];

export const LIB: Exercise[] = [
  { id: 'supino-reto', name: 'Supino reto com barra', group: 'Peito', equip: 'Barra', rig: 'bench', cue: 'Pés firmes, escápulas retraídas. Desça a barra na linha do esterno e suba explosivo.' },
  { id: 'supino-incl', name: 'Supino inclinado c/ halteres', group: 'Peito', equip: 'Halteres', rig: 'incline', cue: 'Banco a 30°. Cotovelos a ~45° do tronco, amplitude completa sem bater os halteres.' },
  { id: 'crucifixo-maq', name: 'Crucifixo máquina', group: 'Peito', equip: 'Máquina', rig: 'fly', cue: 'Cotovelos semiflexionados, aperte 1s no centro e controle a volta.' },
  { id: 'crossover', name: 'Crossover na polia', group: 'Peito', equip: 'Cabo', rig: 'cross', cue: 'Tronco levemente à frente, cruze as mãos à frente do quadril.' },
  { id: 'flexao', name: 'Flexão de braço', group: 'Peito', equip: 'Peso corporal', rig: 'pushup', cue: 'Corpo em prancha, peito a um punho do chão. Sem deixar o quadril cair.' },
  { id: 'puxada-alta', name: 'Puxada alta', group: 'Costas', equip: 'Cabo', rig: 'pulldown', cue: 'Puxe a barra até o alto do peito, cotovelos apontando para o chão.' },
  { id: 'remada-curvada', name: 'Remada curvada', group: 'Costas', equip: 'Barra', rig: 'row', cue: 'Tronco a 45°, puxe ao umbigo, coluna neutra do início ao fim.' },
  { id: 'remada-baixa', name: 'Remada baixa', group: 'Costas', equip: 'Cabo', rig: 'seatrow', cue: 'Peito alto, puxe o triângulo ao abdômen sem balançar o tronco.' },
  { id: 'face-pull', name: 'Face pull', group: 'Costas', equip: 'Cabo', rig: 'facepull', cue: 'Puxe a corda na altura dos olhos com rotação externa no final.' },
  { id: 'agacho', name: 'Agachamento livre', group: 'Pernas', equip: 'Barra', rig: 'squat', cue: 'Desça até quebrar a paralela, joelhos acompanham a ponta dos pés.' },
  { id: 'leg-45', name: 'Leg press 45°', group: 'Pernas', equip: 'Máquina', rig: 'legpress', cue: 'Pés na largura dos ombros. Não tire o quadril do banco na descida.' },
  { id: 'extensora', name: 'Cadeira extensora', group: 'Pernas', equip: 'Máquina', rig: 'legext', cue: 'Suba em 1s, segure 1s no topo, desça em 3s.' },
  { id: 'flexora', name: 'Mesa flexora', group: 'Pernas', equip: 'Máquina', rig: 'legcurl', cue: 'Quadril colado no banco, puxe o rolo além dos 90°.' },
  { id: 'stiff', name: 'Stiff com barra', group: 'Pernas', equip: 'Barra', rig: 'stiff', cue: 'Quadril para trás, barra rente às pernas, sinta alongar o posterior.' },
  { id: 'pelvica', name: 'Elevação pélvica', group: 'Pernas', equip: 'Barra', rig: 'hipthrust', cue: 'Queixo para baixo, suba até a extensão total e aperte 2s no topo.' },
  { id: 'panturrilha', name: 'Panturrilha em pé', group: 'Pernas', equip: 'Máquina', rig: 'calf', cue: 'Amplitude total: alongue embaixo, aperte 1s no topo.' },
  { id: 'bulgaro', name: 'Agachamento búlgaro', group: 'Pernas', equip: 'Halteres', rig: 'bulgarian', cue: 'Tronco 15° à frente, desça até a coxa da frente ficar paralela.' },
  { id: 'desenvolvimento', name: 'Desenvolvimento c/ halteres', group: 'Ombros', equip: 'Halteres', rig: 'ohp', cue: 'Cotovelos levemente à frente do tronco, suba sem bater os halteres.' },
  { id: 'elev-lateral', name: 'Elevação lateral', group: 'Ombros', equip: 'Halteres', rig: 'lateral', cue: 'Suba até a linha dos ombros, mindinho levemente acima do polegar.' },
  { id: 'encolhimento', name: 'Encolhimento de ombros', group: 'Ombros', equip: 'Halteres', rig: 'shrug', cue: 'Suba os ombros em direção às orelhas, 1s no topo.' },
  { id: 'rosca-direta', name: 'Rosca direta', group: 'Braços', equip: 'Barra', rig: 'curl', cue: 'Cotovelos fixos ao lado do corpo, sem balanço de tronco.' },
  { id: 'rosca-martelo', name: 'Rosca martelo', group: 'Braços', equip: 'Halteres', rig: 'hammer', cue: 'Pegada neutra, controle total na descida.' },
  { id: 'rosca-scott', name: 'Rosca scott', group: 'Braços', equip: 'Barra W', rig: 'scott', cue: 'Axilas no apoio, estenda quase por completo sem travar o cotovelo.' },
  { id: 'triceps-corda', name: 'Tríceps corda', group: 'Braços', equip: 'Cabo', rig: 'pushdown', cue: 'Cotovelos colados ao tronco, abra a corda no final do movimento.' },
  { id: 'triceps-testa', name: 'Tríceps testa', group: 'Braços', equip: 'Barra W', rig: 'skull', cue: 'Desça a barra à testa, cotovelos apontando ao teto, sem abrir.' },
  { id: 'mergulho-banco', name: 'Mergulho no banco', group: 'Braços', equip: 'Banco', rig: 'dips', cue: 'Desça até 90° do cotovelo, ombros longe das orelhas.' },
  { id: 'prancha', name: 'Prancha abdominal', group: 'Core', equip: 'Solo', rig: 'plank', cue: 'Glúteos contraídos, corpo em linha reta, respire contínuo.' },
  { id: 'abd-supra', name: 'Abdominal supra', group: 'Core', equip: 'Solo', rig: 'crunch', cue: 'Enrole a coluna tirando as escápulas do chão, solte o ar na subida.' },
];

export const GROUPS = ['Todos', 'Peito', 'Costas', 'Pernas', 'Ombros', 'Braços', 'Core'];
export const GOALS = ['Hipertrofia', 'Emagrecimento', 'Força', 'Condicionamento'];

/** Catalogo efetivo: começa com os 28 curados e pode ser ampliado com os
 * registros reais lidos de exercise_media (somente leitura). */
let catalog: Exercise[] = LIB;
export function setExerciseCatalog(list: Exercise[]) {
  if (list?.length) catalog = list;
}
export function allExercises(): Exercise[] { return catalog; }

const FALLBACK: Exercise = { id: '?', name: 'Exercício', group: '—', equip: '—', rig: 'curl', cue: '' };
export const exById = (id: string): Exercise => {
  const exercise = catalog.find((e) => e.id === id);
  const media = Platform.OS === 'android' ? EXERCISE_MEDIA[id] : undefined;
  if (exercise) {
    const rawName = exercise.name.trim();
    return {
      ...exercise,
      name: media && (!rawName || /^\d+$/.test(rawName)) ? media.name : exercise.name,
      group: media && (!exercise.group.trim() || exercise.group === 'Outros') ? media.group : exercise.group,
      equip: media && (!exercise.equip.trim() || exercise.equip === 'Outros') ? media.equip : exercise.equip,
    };
  }
  if (media) {
    return {
      id,
      name: media.name,
      group: media.group,
      equip: media.equip,
      rig: 'custom',
      cue: '',
    };
  }
  return { ...FALLBACK, id, name: id };
};

export const DEFAULT_TEMPO: Tempo = [3, 1, 2, 0];

export function newItem(exId: string): WorkoutItem {
  return {
    eid: uid(), exId, tech: 'normal',
    sets: 3, repsMin: 10, repsMax: 12, load: 20, rest: 75,
    drops: 3, dropPct: 20, swap: 12,
    pauses: 3, pauseSec: 15, miniMin: 3, miniMax: 5,
    partnerId: exId === 'flexao' ? 'crucifixo-maq' : 'flexao', repsB: 12, loadB: 0,
    hold: 30, dur: 45, video: '', tempo: [...DEFAULT_TEMPO] as Tempo,
  };
}

export const mkItem = (exId: string, tech: Technique, over: Partial<WorkoutItem> = {}): WorkoutItem =>
  ({ ...newItem(exId), tech, ...over });

/* ---------- formatação ---------- */
export const fmtKg = (n: number) => (Math.round((+n || 0) * 10) / 10).toLocaleString('pt-BR');
export const fmtVol = (n: number) => Math.round(+n || 0).toLocaleString('pt-BR');
export const mmss = (s: number) => {
  s = Math.max(0, Math.round(s));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
export const vtime = (s: number) => {
  s = Math.max(0, Math.floor(s));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
const WD = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const dKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const todayKey = () => dKey(new Date());
export const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return dKey(d); };
export const weekday = (d: Date) => WD[d.getDay()];
export const monthShort = (d: Date) => MO[d.getMonth()];
export const fmtDate = (ts: number) => { const d = new Date(ts); return `${WD[d.getDay()]}, ${d.getDate()} ${MO[d.getMonth()]}`; };
export const timeAgo = (ts: number) => {
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return 'agora';
  if (m < 60) return `há ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'ontem' : `há ${d} dias`;
};
export const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 19 ? 'Boa tarde' : 'Boa noite'; };

export function repsLabel(it: WorkoutItem) {
  return it.repsMin === it.repsMax ? `${it.repsMin}` : `${it.repsMin}–${it.repsMax}`;
}

export function flowText(it: WorkoutItem): string {
  const rm = repsLabel(it);
  switch (it.tech) {
    case 'normal': return `${it.sets}× ${rm} reps · ${fmtKg(it.load)} kg · ${it.rest}s descanso`;
    case 'drop': return `${rm} reps → ${it.drops} quedas de −${it.dropPct}% · troca ${it.swap}s`;
    case 'rp': return `${rm} reps + ${it.pauses} pausas de ${it.pauseSec}s · mini ${it.miniMin}–${it.miniMax}`;
    case 'bi': return `${it.sets} rounds: ${it.repsMin} ${exById(it.exId).name.split(' ')[0]} + ${it.repsB} ${exById(it.partnerId).name.split(' ')[0]}`;
    case 'iso': return `${it.sets}× ${it.hold}s segurando · ${it.rest}s descanso`;
    case 'amrap': return `${it.sets}× ${it.dur}s de máx. reps${it.load ? ` · ${fmtKg(it.load)} kg` : ''}`;
  }
}

export function estMinutes(items: WorkoutItem[]): number {
  let s = 0;
  for (const it of items) {
    switch (it.tech) {
      case 'normal': s += it.sets * 40 + (it.sets - 1) * it.rest; break;
      case 'drop': s += it.sets * (it.drops * 35 + (it.drops - 1) * it.swap) + (it.sets - 1) * it.rest; break;
      case 'rp': s += it.sets * (40 + it.pauses * (it.pauseSec + 25)) + (it.sets - 1) * it.rest; break;
      case 'bi': s += it.sets * 75 + (it.sets - 1) * it.rest; break;
      case 'iso': s += it.sets * it.hold + (it.sets - 1) * it.rest; break;
      case 'amrap': s += it.sets * it.dur + (it.sets - 1) * it.rest; break;
    }
    s += 20;
  }
  s += Math.max(0, items.length - 1) * 70;
  return Math.max(5, Math.round(s / 60));
}

export const STATUS_COLOR: Record<string, string> = { ativo: C.green, pendente: C.amber, pausado: C.dim };
export const adhColor = (v: number) => (v >= 85 ? C.green : v >= 65 ? C.orange : C.red);