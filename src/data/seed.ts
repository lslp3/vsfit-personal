import { daysAgo, exById, mkItem, todayKey, uid, clamp } from '../domain/library';
import { AppData, Session, SetLog, Student, Workout } from '../domain/types';

export function seedData(): AppData {
  const students: Student[] = [
    { id: 'st-marina', name: 'Marina Costa', email: 'marina.costa@gmail.com', goal: 'Hipertrofia', status: 'ativo', adherence: 92, code: 'MAR-8F3K', notes: 'Prefere treinar à noite. Ombro direito sensível — cuidar amplitude no desenvolvimento.', since: daysAgo(120) },
    { id: 'st-joao', name: 'João Pedro Sales', email: 'jp.sales@hotmail.com', goal: 'Emagrecimento', status: 'ativo', adherence: 78, code: 'JPS-2K9D', notes: 'Iniciante. Foco em aderência e progressão gradual de carga.', since: daysAgo(64) },
    { id: 'st-bruno', name: 'Bruno Tavares', email: 'bruno.tav@gmail.com', goal: 'Força', status: 'ativo', adherence: 88, code: 'BRT-7Q1M', notes: 'Powerlifter amador. Descansos longos são inegociáveis.', since: daysAgo(200) },
    { id: 'st-camila', name: 'Camila Ferreira', email: 'camila.ferreira@outlook.com', goal: 'Condicionamento', status: 'ativo', adherence: 81, code: 'CAM-4X7P', notes: 'Corre meia-maratona. Pernas 1×/semana.', since: daysAgo(90) },
    { id: 'st-felipe', name: 'Felipe Andrade', email: 'fe.andrade@gmail.com', goal: 'Hipertrofia', status: 'ativo', adherence: 95, code: 'FEL-9T2B', notes: 'Avançado. Responde bem a drop-set e rest-pause.', since: daysAgo(150) },
    { id: 'st-diego', name: 'Diego Nogueira', email: 'diego.nog@gmail.com', goal: 'Força', status: 'ativo', adherence: 66, code: 'DIE-5H8R', notes: 'Viaja muito a trabalho. Treinos curtos e objetivos.', since: daysAgo(45) },
    { id: 'st-larissa', name: 'Larissa Mendes', email: 'lari.mendes@gmail.com', goal: 'Hipertrofia', status: 'pendente', adherence: null, code: 'LAR-3W6N', notes: 'Indicação da Marina. Aguardando aceitar o convite.', since: daysAgo(3) },
    { id: 'st-ana', name: 'Ana Beatriz Rocha', email: 'ana.rocha@gmail.com', goal: 'Condicionamento', status: 'pausado', adherence: 54, code: 'ANA-6J4L', notes: 'Pausou 30 dias — recuperação de lesão no joelho.', since: daysAgo(180) },
  ];

  const workouts: Workout[] = [
    {
      id: 'w-a', title: 'Treino A — Peito & Tríceps', focus: 'Hipertrofia', studentId: 'st-marina', dayOfWeek: 'monday',
      desc: 'Ênfase em técnicas de intensidade no final de cada grupo.', updatedAt: Date.now() - 2 * 864e5,
      items: [
        mkItem('supino-reto', 'normal', { sets: 4, repsMin: 8, repsMax: 10, load: 60, rest: 90 }),
        mkItem('supino-incl', 'drop', { sets: 1, repsMin: 10, repsMax: 12, load: 26, drops: 3, dropPct: 20, swap: 12, rest: 90 }),
        mkItem('crucifixo-maq', 'bi', { sets: 3, repsMin: 12, repsMax: 12, load: 35, partnerId: 'flexao', repsB: 15, loadB: 0, swap: 8, rest: 75 }),
        mkItem('triceps-corda', 'rp', { sets: 1, repsMin: 12, repsMax: 14, load: 25, pauses: 3, pauseSec: 15, miniMin: 3, miniMax: 5, rest: 90 }),
        mkItem('prancha', 'iso', { sets: 3, hold: 30, rest: 45 }),
      ],
    },
    {
      id: 'w-b', title: 'Treino B — Pernas & Glúteos', focus: 'Hipertrofia', studentId: 'st-marina', dayOfWeek: 'wednesday',
      desc: 'Volume alto em quadríceps com finalizador metabólico de panturrilha.', updatedAt: Date.now() - 4 * 864e5,
      items: [
        mkItem('agacho', 'normal', { sets: 4, repsMin: 6, repsMax: 8, load: 80, rest: 120 }),
        mkItem('leg-45', 'drop', { sets: 1, repsMin: 10, repsMax: 12, load: 160, drops: 3, dropPct: 25, swap: 15, rest: 120 }),
        mkItem('extensora', 'rp', { sets: 1, repsMin: 12, repsMax: 14, load: 45, pauses: 2, pauseSec: 20, miniMin: 4, miniMax: 6, rest: 90 }),
        mkItem('stiff', 'normal', { sets: 3, repsMin: 8, repsMax: 10, load: 50, rest: 90 }),
        mkItem('pelvica', 'normal', { sets: 3, repsMin: 10, repsMax: 12, load: 70, rest: 90 }),
        mkItem('panturrilha', 'amrap', { sets: 2, dur: 45, load: 60, rest: 60, tempo: [1, 0, 1, 0] }),
      ],
    },
    {
      id: 'w-c', title: 'Treino C — Costas & Bíceps', focus: 'Hipertrofia', studentId: 'st-marina', dayOfWeek: 'friday',
      desc: 'Puxadas pesadas + combinado postural no meio do treino.', updatedAt: Date.now() - 6 * 864e5,
      items: [
        mkItem('puxada-alta', 'normal', { sets: 4, repsMin: 8, repsMax: 10, load: 55, rest: 90 }),
        mkItem('remada-curvada', 'normal', { sets: 3, repsMin: 8, repsMax: 10, load: 50, rest: 90 }),
        mkItem('remada-baixa', 'bi', { sets: 3, repsMin: 12, repsMax: 12, load: 40, partnerId: 'face-pull', repsB: 15, loadB: 15, swap: 8, rest: 75 }),
        mkItem('rosca-scott', 'drop', { sets: 1, repsMin: 10, repsMax: 12, load: 25, drops: 2, dropPct: 20, swap: 10, rest: 75 }),
        mkItem('rosca-martelo', 'rp', { sets: 1, repsMin: 10, repsMax: 12, load: 14, pauses: 2, pauseSec: 15, miniMin: 3, miniMax: 4, rest: 60 }),
        mkItem('abd-supra', 'amrap', { sets: 2, dur: 40, load: 0, rest: 45, tempo: [1, 0, 1, 0] }),
      ],
    },
    {
      id: 'w-j', title: 'Full Body — Emagrecimento', focus: 'Condicionamento', studentId: 'st-joao', dayOfWeek: 'monday',
      desc: 'Circuito de corpo inteiro com descansos curtos e combinado final.', updatedAt: Date.now() - 864e5,
      items: [
        mkItem('agacho', 'normal', { sets: 3, repsMin: 12, repsMax: 15, load: 40, rest: 60 }),
        mkItem('supino-reto', 'normal', { sets: 3, repsMin: 12, repsMax: 15, load: 40, rest: 60 }),
        mkItem('puxada-alta', 'normal', { sets: 3, repsMin: 12, repsMax: 15, load: 35, rest: 60 }),
        mkItem('remada-baixa', 'bi', { sets: 2, repsMin: 15, repsMax: 15, load: 30, partnerId: 'abd-supra', repsB: 20, loadB: 0, swap: 8, rest: 60 }),
        mkItem('prancha', 'iso', { sets: 2, hold: 40, rest: 40 }),
      ],
    },
    {
      id: 'w-br', title: 'Força — Superior', focus: 'Força', studentId: 'st-bruno', dayOfWeek: 'monday',
      desc: 'Básicos pesados, 5×5 e descansos longos. Sem técnicas de intensidade.', updatedAt: Date.now() - 8 * 864e5,
      items: [
        mkItem('supino-reto', 'normal', { sets: 5, repsMin: 5, repsMax: 5, load: 85, rest: 180, tempo: [2, 1, 1, 0] }),
        mkItem('remada-curvada', 'normal', { sets: 5, repsMin: 5, repsMax: 5, load: 70, rest: 150 }),
        mkItem('desenvolvimento', 'normal', { sets: 4, repsMin: 6, repsMax: 6, load: 24, rest: 120 }),
        mkItem('triceps-testa', 'normal', { sets: 3, repsMin: 8, repsMax: 10, load: 30, rest: 90 }),
        mkItem('rosca-direta', 'normal', { sets: 3, repsMin: 8, repsMax: 10, load: 35, rest: 75 }),
      ],
    },
  ];

  const plan: [string, string, number][] = [
    ['st-marina', 'w-c', 1], ['st-marina', 'w-b', 2], ['st-marina', 'w-a', 3], ['st-marina', 'w-c', 4],
    ['st-marina', 'w-b', 7], ['st-marina', 'w-a', 9], ['st-marina', 'w-c', 11],
    ['st-joao', 'w-j', 1], ['st-joao', 'w-j', 3], ['st-joao', 'w-j', 5],
    ['st-bruno', 'w-br', 1], ['st-bruno', 'w-br', 2], ['st-bruno', 'w-br', 4],
    ['st-camila', 'w-j', 2], ['st-camila', 'w-j', 6],
    ['st-felipe', 'w-a', 0], ['st-felipe', 'w-b', 2],
    ['st-diego', 'w-br', 1], ['st-diego', 'w-br', 5],
  ];

  const sessions: Session[] = plan.map(([sid, wid, ago], i) => {
    const w = workouts.find((x) => x.id === wid)!;
    const logs: SetLog[] = [];
    w.items.forEach((it, ei) => {
      const ex = exById(it.exId);
      const n = it.tech === 'bi' ? it.sets * 2 : it.tech === 'drop' ? it.drops : it.tech === 'rp' ? 1 + it.pauses : it.sets;
      for (let k = 0; k < n; k++) {
        const reps = it.tech === 'iso' ? 0 : it.tech === 'amrap' ? 14 + ((i + k) % 8) : clamp(it.repsMax - ((i + k) % 3), 3, 30);
        const label =
          it.tech === 'iso' ? `S${k + 1} · ${it.hold}s` :
          it.tech === 'amrap' ? `S${k + 1} · ${it.dur}s` :
          it.tech === 'drop' ? `Drop ${k + 1}` :
          it.tech === 'rp' ? (k === 0 ? 'Principal' : `Pausa ${k} · mini`) :
          it.tech === 'bi' ? (k % 2 === 0 ? `A1 · R${Math.floor(k / 2) + 1}` : `A2 · R${Math.floor(k / 2) + 1}`) :
          `Série ${k + 1}`;
        logs.push({
          ei, exId: it.exId, exName: ex.name, tech: it.tech, label, reps,
          load: it.tech === 'drop' ? Math.round(it.load * Math.pow(1 - it.dropPct / 100, k)) : (it.tech === 'bi' && k % 2 ? it.loadB : it.load),
          rpe: 7 + ((i + k) % 3),
          secs: it.tech === 'iso' ? it.hold : it.tech === 'amrap' ? it.dur : 0,
        });
      }
    });
    const d = new Date(); d.setDate(d.getDate() - ago); d.setHours(7 + (i % 12), (i * 17) % 60, 0, 0);
    const rpes = logs.filter((l) => l.rpe);
    return {
      id: `seed-${i}`, studentId: sid, workoutId: wid, title: w.title, date: daysAgo(ago), ts: d.getTime(),
      duration: 2300 + ((i * 211) % 1500),
      volume: logs.reduce((a, l) => a + l.reps * l.load, 0),
      sets: logs.length,
      rpeAvg: +(rpes.reduce((a, l) => a + (l.rpe ?? 0), 0) / rpes.length).toFixed(1),
      partial: false, logs,
    };
  }).sort((a, b) => b.ts - a.ts);

  return {
    coach: { name: 'Rafael Duarte', email: 'rafa@forja.fit', cref: 'CREF 043211-G/SP' },
    students, programs: [], workouts, sessions, progressMeasurements: [], progressPhotos: [],
    messages: [
      { id: uid(), studentId: 'st-marina', senderRole: 'student', from: 'Marina Costa', text: 'Coach, o rest-pause de tríceps me destruiu ontem 😅 subimos a carga semana que vem?', ts: Date.now() - 3 * 36e5 },
      { id: uid(), studentId: 'st-bruno', senderRole: 'student', from: 'Bruno Tavares', text: 'Fechei o 5×5 de supino com 85kg limpo. Bora tentar 87,5?', ts: Date.now() - 26 * 36e5 },
    ],
    settings: { sound: true, haptics: true, autoflow: true, keepAwake: true },
  };
}

export const emptyData = (): AppData => ({
  coach: { name: 'Meu estúdio', email: '', cref: '' },
  students: [], programs: [], workouts: [], sessions: [], progressMeasurements: [], progressPhotos: [], messages: [],
  settings: { sound: true, haptics: true, autoflow: true, keepAwake: true },
});

export const newInviteCode = (name: string) =>
  name.split(/\s+/).map((w) => w[0]).join('').slice(0, 3).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();

export const todayISO = todayKey;