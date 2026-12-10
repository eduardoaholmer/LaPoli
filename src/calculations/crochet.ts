import type { CrochetProgress } from '../types';
import type { PatternStep } from './pattern';
import { speakable } from './glossary';

/**
 * Modo crochê: onde parei, quanto tempo cada carreira levou e quando a peça deve ficar pronta.
 * Funções puras; a tela grava o resultado no pedido (ou no produto) e a nuvem leva para o outro aparelho.
 */

export const emptyProgress = (): CrochetProgress => ({ step: 0, piece: 1, count: 0, stepSeconds: 0, done: [], updatedAt: new Date() });

const since = (d: Date | undefined, now: number): number => (d ? Math.max(0, (now - new Date(d).getTime()) / 1000) : 0);

/** Segundos no passo atual, contando a sessão que está rodando. */
export const currentStepSeconds = (p: CrochetProgress, now = Date.now()): number => p.stepSeconds + since(p.runningSince, now);

export const isRunning = (p: CrochetProgress): boolean => !!p.runningSince;

export const startProgress = (p: CrochetProgress, now = Date.now()): CrochetProgress =>
  p.runningSince ? p : { ...p, runningSince: new Date(now), updatedAt: new Date(now) };

export const pauseProgress = (p: CrochetProgress, now = Date.now()): CrochetProgress =>
  p.runningSince ? { ...p, stepSeconds: currentStepSeconds(p, now), runningSince: undefined, updatedAt: new Date(now) } : p;

/**
 * Próximo passo. O tempo do passo que terminou vai para `done` (só quando passou mais de alguns segundos,
 * para um toque sem querer não estragar o ritmo). No fim da receita, começa a próxima peça do pedido.
 */
export const nextStep = (p: CrochetProgress, steps: PatternStep[], pieces = 1, now = Date.now()): CrochetProgress => {
  const seconds = currentStepSeconds(p, now);
  const step = steps[p.step];
  const done = seconds >= 5 && step ? [...p.done, { step: p.step, seconds: Math.round(seconds), stitches: step.kind === 'row' ? step.total : undefined, date: new Date(now) }].slice(-400) : p.done;
  const piece = p.piece ?? 1;
  const last = p.step >= steps.length - 1;
  if (last && piece >= pieces) return { ...p, step: steps.length, count: 0, stepSeconds: 0, runningSince: p.runningSince ? new Date(now) : undefined, done, updatedAt: new Date(now) };
  return {
    ...p,
    step: last ? 0 : p.step + 1,
    piece: last ? piece + 1 : piece,
    count: 0,
    stepSeconds: 0,
    runningSince: p.runningSince ? new Date(now) : undefined,
    done,
    updatedAt: new Date(now)
  };
};

/** Passo anterior (sem mexer no tempo já registrado). */
export const previousStep = (p: CrochetProgress, steps: PatternStep[], now = Date.now()): CrochetProgress => {
  const piece = p.piece ?? 1;
  if (p.step <= 0 && piece <= 1) return p;
  const back = p.step <= 0 ? { step: steps.length - 1, piece: piece - 1 } : { step: Math.min(p.step, steps.length) - 1, piece };
  return { ...p, ...back, count: 0, stepSeconds: 0, runningSince: p.runningSince ? new Date(now) : undefined, updatedAt: new Date(now) };
};

export const goToStep = (p: CrochetProgress, index: number, steps: PatternStep[], now = Date.now()): CrochetProgress => ({
  ...p,
  step: Math.max(0, Math.min(index, Math.max(0, steps.length - 1))),
  count: 0,
  stepSeconds: 0,
  runningSince: p.runningSince ? new Date(now) : undefined,
  updatedAt: new Date(now)
});

export const countUp = (p: CrochetProgress, delta = 1): CrochetProgress => ({ ...p, count: Math.max(0, p.count + delta), updatedAt: new Date() });

export const isFinished = (p: CrochetProgress, steps: PatternStep[]): boolean => steps.length > 0 && p.step >= steps.length;

// ---------- Ritmo e previsão ----------

export interface Rhythm {
  secondsPerStitch?: number; // das carreiras com total de pontos
  secondsPerRow?: number; // média por passo, para quando a receita não diz os pontos
  samples: number;
}

/** Ritmo das últimas carreiras (até 30), sem contar tempos muito fora do normal (pausa esquecida). */
export const rhythm = (p: CrochetProgress): Rhythm => {
  const recent = p.done.filter(d => d.seconds > 0 && d.seconds < 4 * 3600).slice(-30);
  if (!recent.length) return { samples: 0 };
  const withStitches = recent.filter(d => d.stitches && d.stitches > 0);
  const stitchSeconds = withStitches.reduce((s, d) => s + d.seconds, 0);
  const stitches = withStitches.reduce((s, d) => s + (d.stitches ?? 0), 0);
  return {
    secondsPerStitch: stitches > 0 ? stitchSeconds / stitches : undefined,
    secondsPerRow: recent.reduce((s, d) => s + d.seconds, 0) / recent.length,
    samples: recent.length
  };
};

export interface Forecast {
  remainingSeconds: number;
  remainingSteps: number;
  days: number; // dias de crochê, com as horas por dia das Configurações
  finishDate: Date;
}

/** Quanto falta, pelo ritmo de agora: os passos que faltam desta peça e as peças seguintes inteiras. */
export const forecast = (p: CrochetProgress, steps: PatternStep[], pieces = 1, hoursPerDay = 4, now = Date.now()): Forecast | null => {
  const r = rhythm(p);
  if (!r.samples || !steps.length) return null;
  const cost = (s: PatternStep) => (s.kind === 'row' && s.total && r.secondsPerStitch ? s.total * r.secondsPerStitch : (r.secondsPerRow ?? 0));
  const whole = steps.reduce((sum, s) => sum + cost(s), 0);
  const current = steps[p.step] ? Math.max(0, cost(steps[p.step]) - currentStepSeconds(p, now)) : 0;
  const rest = steps.slice(p.step + 1).reduce((sum, s) => sum + cost(s), 0);
  const piecesLeft = Math.max(0, pieces - (p.piece ?? 1));
  const remainingSeconds = current + rest + piecesLeft * whole;
  const perDay = Math.max(0.5, hoursPerDay) * 3600;
  const days = remainingSeconds / perDay;
  // hoje conta como o 1º dia: 6 h de trabalho com 4 h por dia terminam amanhã
  const finish = new Date(now);
  finish.setDate(finish.getDate() + Math.ceil(days - 1e-9) - 1);
  return {
    remainingSeconds,
    remainingSteps: Math.max(0, steps.length - p.step) + piecesLeft * steps.length,
    days,
    finishDate: days <= 1 ? new Date(now + remainingSeconds * 1000) : finish
  };
};

/** "12 min", "1 h 05", "3 h". */
export const durationText = (seconds: number): string => {
  const m = Math.round(seconds / 60);
  if (m < 1) return 'menos de 1 min';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} h ${String(rest).padStart(2, '0')}` : `${h} h`;
};

/** "1 min 20 s por carreira", "8 s por ponto". */
export const paceText = (r: Rhythm): string | null => {
  if (r.secondsPerStitch) {
    const s = r.secondsPerStitch;
    return s < 60 ? `${Math.round(s)} s por ponto` : `${(s / 60).toFixed(1).replace('.', ',')} min por ponto`;
  }
  if (r.secondsPerRow) {
    const s = r.secondsPerRow;
    return s < 60 ? `${Math.round(s)} s por carreira` : `${durationText(s)} por carreira`;
  }
  return null;
};

/** Hora da pausa: depois de `everyMinutes` de crochê seguido (contando só o tempo com o cronômetro ligado). */
export const breakDue = (workingSince: number | null, everyMinutes: number | undefined, now = Date.now()): boolean =>
  !!workingSince && !!everyMinutes && everyMinutes > 0 && now - workingSince >= everyMinutes * 60000;

/** Texto que o app fala ao chegar num passo. */
export const stepSpeech = (step: PatternStep, prev?: PatternStep): string => {
  const parts: string[] = [];
  if (step.section && (step.section !== prev?.section || step.copy?.n !== prev?.copy?.n)) parts.push(step.copy ? `${step.section}, peça ${step.copy.n} de ${step.copy.of}` : step.section);
  if (step.kind === 'row') parts.push(`${step.label.replace(/^C/, 'Carreira ').replace(/^R/, 'Carreira ')}${step.span ? `, ${step.span.n}ª de ${step.span.of} iguais` : ''}`);
  parts.push(speakable(step.text));
  if (step.total) parts.push(`Total de ${step.total} pontos`);
  return parts.join('. ');
};
