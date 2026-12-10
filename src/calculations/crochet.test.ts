import { describe, expect, it } from 'vitest';
import { breakDue, countUp, currentStepSeconds, durationText, emptyProgress, forecast, isFinished, nextStep, paceText, pauseProgress, previousStep, rhythm, startProgress, stepSpeech } from './crochet';
import { parsePattern } from './pattern';

const steps = parsePattern('C1: 6 pb no AM (6)\nC2: 6 aum (12)\nC3: (1 pb, 1 aum) x6 (18)\nEncha.\nC4: 18 pb (18)').steps;
const T0 = new Date(2026, 11, 10, 9, 0, 0).getTime();

describe('modo crochê: progresso', () => {
  it('conta o tempo só com o cronômetro ligado e guarda o tempo de cada carreira', () => {
    let p = startProgress(emptyProgress(), T0);
    p = pauseProgress(p, T0 + 60_000); // 1 min
    expect(currentStepSeconds(p, T0 + 600_000)).toBe(60); // pausado: não anda
    p = startProgress(p, T0 + 600_000);
    p = nextStep(p, steps, 1, T0 + 630_000); // +30 s
    expect(p.step).toBe(1);
    expect(p.done).toEqual([{ step: 0, seconds: 90, stitches: 6, date: new Date(T0 + 630_000) }]);
    expect(p.runningSince).toEqual(new Date(T0 + 630_000));
  });

  it('toque sem querer (menos de 5 s) não entra no ritmo', () => {
    const p = nextStep(startProgress(emptyProgress(), T0), steps, 1, T0 + 2000);
    expect(p.step).toBe(1);
    expect(p.done).toEqual([]);
  });

  it('no fim da receita passa para a próxima peça do pedido e depois termina', () => {
    let p = { ...emptyProgress(), step: steps.length - 1 };
    p = nextStep(p, steps, 2, T0);
    expect([p.step, p.piece]).toEqual([0, 2]);
    p = previousStep(p, steps, T0);
    expect([p.step, p.piece]).toEqual([steps.length - 1, 1]);
    p = nextStep(nextStep(p, steps, 2, T0), steps, 2, T0);
    p = { ...p, step: steps.length - 1 };
    p = nextStep(p, steps, 2, T0);
    expect(isFinished(p, steps)).toBe(true);
  });

  it('voltar no primeiro passo não faz nada; o contador não fica negativo', () => {
    const p = emptyProgress();
    expect(previousStep(p, steps)).toBe(p);
    expect(countUp(p, -1).count).toBe(0);
    expect(countUp(countUp(p), 1).count).toBe(2);
  });
});

describe('modo crochê: ritmo e previsão', () => {
  const done = [
    { step: 0, seconds: 60, stitches: 6, date: new Date(T0) },
    { step: 1, seconds: 120, stitches: 12, date: new Date(T0) },
    { step: 3, seconds: 30, date: new Date(T0) } // "Encha": sem pontos
  ];

  it('calcula segundos por ponto e por passo', () => {
    const r = rhythm({ ...emptyProgress(), done });
    expect(r.secondsPerStitch).toBe(10);
    expect(r.secondsPerRow).toBe(70);
    expect(paceText(r)).toBe('10 s por ponto');
  });

  it('prevê o que falta: pontos × ritmo, passos sem pontos pela média, mais as outras peças', () => {
    const p = { ...emptyProgress(), step: 2, done }; // falta C3 (18), Encha, C4 (18)
    const f = forecast(p, steps, 1, 4, T0)!;
    expect(f.remainingSeconds).toBe(180 + 70 + 180);
    expect(f.remainingSteps).toBe(3);
    const two = forecast(p, steps, 2, 4, T0)!;
    expect(two.remainingSeconds).toBe(430 + (60 + 120 + 180 + 70 + 180));
  });

  it('sem ritmo ainda, sem previsão; com muitas horas, conta os dias de crochê', () => {
    expect(forecast(emptyProgress(), steps, 1, 4, T0)).toBeNull();
    const slow = { ...emptyProgress(), done: [{ step: 0, seconds: 3 * 3600, stitches: 6, date: new Date(T0) }] };
    const f = forecast(slow, steps, 1, 4, T0)!; // 30 min por ponto: muitos dias
    expect(f.days).toBeGreaterThan(1);
    expect(f.finishDate.getDate()).toBe(new Date(T0 + (Math.ceil(f.days) - 1) * 86400000).getDate());
  });

  it('textos de duração', () => {
    expect(durationText(20)).toBe('menos de 1 min');
    expect(durationText(12 * 60)).toBe('12 min');
    expect(durationText(65 * 60)).toBe('1 h 05');
    expect(durationText(120 * 60)).toBe('2 h');
  });

  it('lembrete de pausa depois do tempo combinado', () => {
    expect(breakDue(T0, 45, T0 + 44 * 60000)).toBe(false);
    expect(breakDue(T0, 45, T0 + 45 * 60000)).toBe(true);
    expect(breakDue(T0, 0, T0 + 999 * 60000)).toBe(false);
    expect(breakDue(null, 45, T0)).toBe(false);
  });
});

describe('stepSpeech', () => {
  it('anuncia a parte, a carreira por extenso e o total', () => {
    const { steps } = parsePattern('Cabeça\nC1: 6 pb no anel mágico (6)\nC2: 6 aum (12)');
    expect(stepSpeech(steps[0])).toBe('Cabeça. Carreira 1. 6 ponto baixo no anel mágico. Total de 6 pontos');
    // a parte só é falada quando muda
    expect(stepSpeech(steps[1], steps[0])).toBe('Carreira 2. 6 aumento. Total de 12 pontos');
  });
});
