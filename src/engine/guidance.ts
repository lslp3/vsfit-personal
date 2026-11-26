import { TECHS, repsLabel } from '../domain/library';
import { Step } from './compile';

/** Texto do coach contextual — muda a cada etapa, técnica e posição no fluxo. */
export function guideFor(s: Step): string {
  switch (s.k) {
    case 'prep':
      return TECHS[s.entry.tech].prep;
    case 'work':
      if (s.tech === 'drop')
        return `Drop ${s.drop}/${s.drops} — siga o vídeo e vá até a falha técnica. Terminou? Reduza a carga na hora, sem descanso.`;
      if (s.tech === 'rp' && s.main)
        return `Série principal: chegue perto da falha em ${repsLabel(s.entry)} reps. Depois vêm ${s.pauses} pausas curtas com mini-séries.`;
      if (s.tech === 'rp')
        return `Pausa ${s.pause} concluída — mesma carga, máximo de reps até a falha (≈${s.reps[0]}–${s.reps[1]}).`;
      if (s.tech === 'bi' && s.side === 'A1')
        return `Round ${s.set}/${s.sets} · A1. Terminou? Vá DIRETO para ${s.exB?.name}, sem descanso.`;
      if (s.tech === 'bi')
        return `A2 do round ${s.set}/${s.sets}. O descanso só chega quando a dupla fechar.`;
      return `Siga o ritmo do vídeo: ${s.entry.tempo.join('-')} (excêntrica · pausa · concêntrica · descanso). Pare 1–2 reps antes da falha.`;
    case 'rest':
      return 'Respire fundo e solte os braços. O vídeo acima já mostra o próximo exercício — deixe tudo posicionado.';
    case 'pause':
      return 'Pausa curta — fique no aparelho e respire. A carga NÃO muda.';
    case 'swap':
      return `Reduza ${s.pct}% da carga e volte imediatamente. Queda ${(s.drop ?? 0) + 1} de ${s.drops} vindo aí.`;
    case 'switch':
      return `Sem descanso! Assista ao próximo movimento e vá para ${s.exB?.name}.`;
    case 'hold':
      return 'Segure na posição de maior tensão, como no vídeo. Respire contínuo, sem prender o ar.';
    case 'amrap':
      return `${s.sec}s no relógio: máximo de reps com a técnica do vídeo. Toque +1 a cada repetição.`;
  }
}

export function ctaLabel(s: Step): string {
  switch (s.k) {
    case 'prep': return 'Iniciar série';
    case 'work':
      if (s.tech === 'drop' || s.pause) return 'Até a falha';
      if (s.side === 'A2') return 'Fechar a dupla';
      return 'Concluir série';
    case 'rest': return 'Pular descanso';
    case 'pause': return 'Estou pronto — vamos';
    case 'swap': return 'Já troquei — continuar';
    case 'switch': return 'Próximo exercício';
    case 'hold': return 'Começar a segurar';
    case 'amrap': return 'Iniciar tempo';
  }
}

export const isGreenCta = (s: Step) =>
  s.k === 'swap' || (s.k === 'work' && (s.tech === 'drop' || !!s.pause));