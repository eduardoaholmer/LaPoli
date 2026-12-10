import { describe, expect, it } from 'vitest';
import { countStitches, looksEnglish, parsePattern, patternInfo, repeatsIn, stepTitle, translatePattern } from './pattern';
import { speakable, splitGlossary, termsIn, videoUrl, GLOSSARY } from './glossary';

const CAPIVARA = `Capivara amigurumi
Material: fio Amigurumi Círculo 125 m, agulha 2,5 mm, olhos 9 mm, enchimento
- marcador de ponto

Cabeça
C1: 6 pb no AM (6)
C2: 6 aum (12)
C3: (1 pb, 1 aum) x6 (18)
C4 a C6: 18 pb (18)
Encha a cabeça.
C7: (1 pb, 1 dim) x6 (12)

Braços (faça 2)
C1: 5 pb no AM (5)
C2-C3: 5 pb (5)
Arremate.`;

describe('parsePattern', () => {
  const parsed = parsePattern(CAPIVARA);

  it('separa as partes, abre os intervalos e repete as partes com "faça 2"', () => {
    expect(parsed.sections.map(s => [s.name, s.copies, s.count])).toEqual([
      ['Cabeça', 1, 8],
      ['Braços', 2, 8]
    ]);
    const labels = parsed.steps.map(s => (s.kind === 'row' ? s.label : 'nota'));
    expect(labels.slice(0, 8)).toEqual(['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'nota', 'C7']);
    expect(parsed.steps[4].span).toEqual({ n: 2, of: 3, from: 4, to: 6 });
    expect(parsed.steps.slice(8).map(s => `${s.copy?.n}:${s.label || 'nota'}`)).toEqual(['1:C1', '1:C2', '1:C3', '1:nota', '2:C1', '2:C2', '2:C3', '2:nota']);
    expect(parsed.rows).toBe(13);
  });

  it('guarda o total de pontos, as repetições e a instrução sem o "C3:"', () => {
    const c3 = parsed.steps[2];
    expect(c3.text).toBe('(1 pb, 1 aum) x6');
    expect(c3.total).toBe(18);
    expect(c3.totalFromText).toBe(true);
    expect(c3.repeats).toBe(6);
    expect(stepTitle(c3)).toBe('Cabeça · C3');
    expect(stepTitle(parsed.steps[12])).toBe('Braços 2/2 · C1');
  });

  it('lê materiais e agulha do começo da receita', () => {
    expect(parsed.info.hook).toBe('2,5 mm');
    expect(parsed.info.materials).toEqual(['fio Amigurumi Círculo 125 m', 'agulha 2,5 mm', 'olhos 9 mm', 'enchimento', 'marcador de ponto']);
    expect(parsed.warnings).toEqual([]);
  });

  it('avisa quando a conta não bate com o total escrito', () => {
    const p = parsePattern('C1: 6 pb no AM (6)\nC2: 6 aum (14)');
    expect(p.warnings).toEqual(['C2: a conta dá 12 pontos e a receita diz 14.']);
  });

  it('entende notação americana e separa carreiras grudadas (texto de PDF)', () => {
    const p = parsePattern('Rnd 1: 6 sc in MR (6) Rnd 2: inc x6 (12)\nRnds 3-4: sc around (12)\nRow 5. sc in each st (12)');
    expect(p.steps.map(s => s.label)).toEqual(['R1', 'R2', 'R3', 'R4', 'R5']);
    expect(p.steps[2].total).toBe(12);
  });

  it('aceita "Carreira 1", "1ª carreira" e "C5 ao C7"', () => {
    const p = parsePattern('Carreira 1: 6 pb no AM\n2ª carreira: 6 aum\nC3 ao C4: 12 pb');
    expect(p.steps.map(s => [s.label, s.total])).toEqual([['C1', 6], ['C2', 12], ['C3', 12], ['C4', 12]]);
  });

  it('não confunde instruções com nomes de parte', () => {
    const p = parsePattern('Corpo\nC1: 6 pb no AM (6)\nCoLoque os olhos entre a C7 e a C8\nC2: 6 aum (12)');
    expect(p.sections.map(s => s.name)).toEqual(['Corpo']);
    expect(p.steps.map(s => s.kind)).toEqual(['row', 'note', 'row']);
  });

  it('receita sem carreiras vira um passo por linha', () => {
    const p = parsePattern('Faça uma correntinha de 20\n- Volte em pb\n\nArremate');
    expect(p.steps.map(s => s.text)).toEqual(['Faça uma correntinha de 20', 'Volte em pb', 'Arremate']);
    expect(p.rows).toBe(0);
  });

  it('texto vazio não quebra', () => {
    expect(parsePattern('').steps).toEqual([]);
  });

  it('intervalo enorme ou ao contrário vira uma carreira só', () => {
    expect(parsePattern('C9 a C3: 12 pb').steps).toHaveLength(1);
    expect(parsePattern('C1 a C900: 12 pb').steps).toHaveLength(1);
  });
});

describe('countStitches', () => {
  it.each([
    ['6 pb no AM', undefined, 6],
    ['6 aum', undefined, 12],
    ['(1 pb, 1 aum) x6', undefined, 18],
    ['6x (2 pb, 1 aum)', undefined, 24],
    ['(2 pb, 1 dim) 6 vezes', undefined, 18],
    ['24 pb', undefined, 24],
    ['pb em todos os pontos', 18, 18],
    ['aum em cada ponto', 6, 12],
    ['sc around', 18, 18],
    ['inc x6', undefined, 12],
    ['(sc, inc) x6', undefined, 18],
    ['ch 1, sc 6', undefined, 6],
    ['6 pb na alça de trás', undefined, 6],
    ['(1 pb, (1 aum) x2) x3', undefined, 15]
  ])('"%s" (antes: %s) = %s', (text, previous, expected) => {
    expect(countStitches(text, previous)).toBe(expected);
  });

  it.each([['3 leques'], ['1 pb nos próximos 3 pontos'], ['pb em todos os pontos'], ['Encha a cabeça']])('"%s" não tem conta segura', text => {
    expect(countStitches(text)).toBeUndefined();
  });
});

describe('repeatsIn', () => {
  it('acha as repetições da carreira', () => {
    expect(repeatsIn('(1 pb, 1 aum) x6')).toBe(6);
    expect(repeatsIn('6x (2 pb, 1 aum)')).toBe(6);
    expect(repeatsIn('*2 pb, 1 aum* repita 6 vezes')).toBe(6);
    expect(repeatsIn('24 pb')).toBeUndefined();
  });
});

describe('patternInfo (Ravelry)', () => {
  it('lê agulha, fio, metragem e amostra', () => {
    const info = patternInfo('Yarn weight: DK (11 wpi)\nHook size: 3.5 mm (E)\nYardage: 200 - 300 yards (183 - 274 m)\nGauge: 20 stitches and 24 rows = 4 inches');
    expect(info).toMatchObject({ hook: '3,5 mm', yarnWeight: 'DK', yardage: '183–274 m', gauge: '20 stitches and 24 rows = 4 inches' });
  });

  it('converte jardas quando não há metros', () => {
    expect(patternInfo('about 100 yds of worsted').yardage).toBe('91 m');
  });
});

describe('translatePattern', () => {
  it('troca siglas americanas pelas brasileiras', () => {
    expect(translatePattern('Rnd 3: (sc, inc) x6 (18)')).toBe('C3: (pb, aum) x6 (18)');
    expect(translatePattern('Rnd 4: sc in each st around')).toBe('C4: pb em cada ponto');
  });

  it('termos britânicos: dc do Reino Unido é o pb', () => {
    expect(translatePattern('Rnd 1: 6 dc in MR', { uk: true })).toBe('C1: 6 pb em AM');
  });

  it('reconhece receita em inglês', () => {
    expect(looksEnglish('Rnd 1: 6 sc in MR\nRnd 2: inc x6\nRnd 3: (sc, inc) x6')).toBe(true);
    expect(looksEnglish(CAPIVARA)).toBe(false);
  });
});

describe('glossário', () => {
  it('marca as siglas, a mais longa primeiro', () => {
    const pieces = splitGlossary('6 pbx, 2 pb e 1 dim inv');
    expect(pieces.filter(p => p.term).map(p => [p.text, p.term?.id])).toEqual([
      ['pbx', 'pbx'],
      ['pb', 'pb'],
      ['dim inv', 'dim']
    ]);
    expect(pieces.map(p => p.text).join('')).toBe('6 pbx, 2 pb e 1 dim inv');
  });

  it('não marca pedaço de palavra nem "pb x6" como ponto baixíssimo', () => {
    expect(termsIn('pacote de papel').map(t => t.id)).toEqual([]);
    expect(termsIn('(1 pb x6)').map(t => t.id)).toEqual(['pb']);
  });

  it('acha siglas em inglês e com acento', () => {
    expect(termsIn('6 sc in MR, ponto baixíssimo').map(t => t.id)).toEqual(['pb', 'am', 'pbx']);
  });

  it('lê a instrução por extenso', () => {
    expect(speakable('(1 pb, 1 aum) x6 (18)')).toBe('1 ponto baixo, 1 aumento, repetir 6 vezes. Total de 18 pontos');
    expect(speakable('inc x6')).toBe('aumento 6 vezes');
  });

  it('usa o vídeo escolhido ou uma busca no YouTube', () => {
    const pb = GLOSSARY.find(t => t.id === 'pb')!;
    expect(videoUrl(pb, { pb: 'https://youtu.be/abc' })).toBe('https://youtu.be/abc');
    expect(videoUrl(pb)).toBe('https://www.youtube.com/results?search_query=ponto%20baixo%20croch%C3%AA');
  });
});
