import { GLOSSARY, splitGlossary, type GlossaryTerm } from './glossary';

/**
 * Leitura de receitas escritas: transforma o texto ("C1: 6 pb no AM (6)", "C5 a C9: 24 pb (24)",
 * "Braços (faça 2)") numa lista de passos para seguir um por vez no modo crochê. Entende a notação
 * brasileira (C, Carreira, Volta) e a americana (R, Rnd, Row). O texto original não muda: a lista é
 * refeita a cada leitura.
 */

export interface PatternStep {
  index: number;
  kind: 'row' | 'note';
  section: string; // "Cabeça", "Braços"; vazio quando a receita não divide em partes
  copy?: { n: number; of: number }; // "Braços (faça 2)": braço 1 de 2
  label: string; // "C5" (carreira) ou "" (instrução solta)
  row?: number;
  span?: { n: number; of: number; from: number; to: number }; // "C5 a C9": esta é a 1ª de 5
  text: string; // a instrução, sem o "C5:" e sem o total
  total?: number; // pontos no fim da carreira: o "(24)" da receita, ou a conta feita aqui
  totalFromText: boolean; // o total veio escrito na receita
  computed?: number; // a conta dos pontos feita a partir da instrução (para conferir a receita)
  repeats?: number; // "(1 pb, 1 aum) x6": 6 repetições, para o contador da carreira
}

export interface PatternSection {
  name: string;
  copies: number;
  first: number; // índice do primeiro passo
  count: number; // passos (já com as cópias)
}

export interface PatternInfo {
  hook?: string; // "2,5 mm"
  yarnWeight?: string; // "DK", "Worsted", "4 ply"
  yardage?: string; // "183–274 m"
  gauge?: string;
  materials: string[];
}

export interface ParsedPattern {
  steps: PatternStep[];
  sections: PatternSection[];
  info: PatternInfo;
  rows: number; // carreiras (sem contar instruções soltas)
  warnings: string[]; // contas que não batem com o total escrito
}

const MAX_RANGE = 200;
const MAX_COPIES = 20;

const ROW_WORD = String.raw`(?:carreiras?|carr\.?|voltas?|rodadas?|fileiras?|rounds?|rnds?|rows?|[crv])`;
const RANGE_SEP = String.raw`(?:a|ao|à|até|ate|e|to|thru|through|-|–|—|\/)`;
// início da linha: "C1:", "C5 a C9:", "Carreira 3 -", "Rnd 4-6:", "R2.", "1ª carreira:", "Carreiras 5 ao 9"
const ROW_START = new RegExp(
  String.raw`^\s*(?:${ROW_WORD}\s*\.?\s*(\d{1,3})|(\d{1,3})\s*[ªºa°]?\s*(?:carreira|volta|rodada|rnd|round|row))` +
    String.raw`(?:\s*${RANGE_SEP}\s*(?:${ROW_WORD}\s*\.?\s*)?(\d{1,3})(?:\s*[ªºa°])?)?\s*(?:[:.)\-–—]\s*|\s+(?=\S))`,
  'i'
);
// uma carreira no meio de outra linha, depois de um total ou ponto final (texto colado de PDF)
const ROW_INLINE = /(?<=[).])\s+(?=(?:C|R|V|Rnds?|Rows?|Rounds?|Carreiras?|Voltas?)\s*\.?\s*\d{1,3}(?:\s*(?:a|ao|até|-|–|to)\s*(?:C|R|V)?\s*\d{1,3})?\s*:)/g;
const TOTAL_END = /\s*(?:[([]\s*(\d{1,4})\s*(?:pts?|pontos?|sts?|stitches|p)?\.?\s*[)\]]|(?:=|—|–|-|→)\s*(\d{1,4})\s*(?:pts?|pontos?|sts?|stitches)\.?)\s*\.?\s*$/i;
const COPIES = /\s*[([]?\s*(?:faça|fazer|faz|make|repita|repetir)\s*(\d{1,2})\s*(?:vezes|x|peças|pe[çc]as|times)?\s*[)\]]?\s*:?\s*$|\s*[([]\s*(?:x\s*)?(\d{1,2})\s*(?:x|unidades|pe[çc]as)?\s*[)\]]\s*:?\s*$/i;
const BULLET = /^\s*(?:[-•*·▪●◦]|\d+[.)](?!\d))\s*/;
const MATERIAL_HEAD = /^\s*(?:materia(?:l|is)|você vai precisar|vai precisar|lista de materiais|materials?|supplies|you will need|what you need)\b/i;
const MATERIAL_WORD = /\b(?:fio|fios|linha|barbante|agulha|olhos?|olhinhos|enchimento|fibra|marcador(?:es)?|tesoura|feltro|yarn|hook|stuffing|fiberfill|safety eyes|eyes|marker|scissors|needle)\b/i;

const strip = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const isNoteSentence = (line: string): boolean => /[.!?]$/.test(line.trim());

// primeira palavra de uma instrução ("Encha a cabeça", "Costure os braços"): não é nome de parte
const IMPERATIVE = /^(?:encha|enche|coloque|coloca|costure|costura|arremate|arremata|vire|corte|troque|mude|faça|faca|prenda|borde|una|deixe|puxe|posicione|insira|continue|repita|feche|passe|pule|termine|comece|inicie|stuff|sew|fasten|change|join|place|insert|attach|cut|turn|continue|repeat|leave|embroider|finish|start)\b/i;

/** Título de parte da receita ("Cabeça", "BRAÇOS (faça 2)", "Orelhas:"). */
const sectionName = (line: string, nextIsRow: boolean): { name: string; copies: number } | null => {
  const t = line.trim();
  if (!t || t.length > 48 || ROW_START.test(t)) return null;
  const copiesMatch = t.match(COPIES);
  const copies = copiesMatch ? Math.min(MAX_COPIES, Number(copiesMatch[1] ?? copiesMatch[2]) || 1) : 1;
  const name = (copiesMatch ? t.slice(0, copiesMatch.index) : t).replace(/[:\-–—]+\s*$/, '').trim();
  if (!name || /\d+\s*(?:mm|g|m|cm)\b/i.test(name)) return null;
  if (copiesMatch) return { name: tidyName(name), copies };
  if (isNoteSentence(t) || IMPERATIVE.test(strip(name))) return null;
  const caps = name === name.toUpperCase() && /\p{L}{3}/u.test(name);
  if (/:\s*$/.test(t) || caps) return { name: tidyName(name), copies };
  if (nextIsRow && name.split(/\s+/).length <= 4) return { name: tidyName(name), copies };
  return null;
};

const tidyName = (name: string): string => {
  const lower = name === name.toUpperCase() ? name.toLowerCase() : name;
  return lower.replace(/^\p{L}/u, c => c.toUpperCase());
};

// ---------- Conta de pontos ----------

const EACH = /(?:em cada ponto|em todos os pontos|em cada pt|in each st(?:itch)?|in every st(?:itch)?|in all st(?:itche)?s)/i;
const AROUND = /(?:em toda a volta|na volta toda|em volta|ao redor|até o fim|around|across)/i;
const MULT_AFTER = /^\s*(?:(?:x|×)\s*(\d{1,3})|(\d{1,3})\s*(?:x|×|vezes|times)(?![\p{L}]))/iu;

const countingTerm = (item: string): { term?: GlossaryTerm; before: string; after: string; unknown: boolean } => {
  const pieces = splitGlossary(item);
  let seen = '';
  for (let i = 0; i < pieces.length; i++) {
    const p = pieces[i];
    if (p.term && !p.term.ignoreInCount && p.term.id !== 'af' && p.term.id !== 'at') {
      if (p.term.produces === undefined) return { unknown: true, before: '', after: '' };
      return { term: p.term, before: seen, after: pieces.slice(i + 1).map(x => x.text).join(''), unknown: false };
    }
    seen += p.text;
  }
  return { before: seen, after: '', unknown: false };
};

/** Pontos de um trecho sem parênteses ("2 pb, 1 aum"). `undefined`: não dá para contar com segurança. */
const countFlat = (text: string, previous: number | undefined, groups: number[]): number | undefined => {
  let total = 0;
  const items = text.split(/\s*(?:,|;|\be\b|\band\b|\bthen\b|\bdepois\b)\s*/i).map(s => s.trim()).filter(Boolean);
  for (const item of items) {
    const group = item.match(/^(?:(\d{1,3})\s*(?:x|×)\s*)?§(\d+)§\s*(.*)$/i);
    if (group) {
      let times = group[1] ? Number(group[1]) : 1;
      const after = group[3].match(MULT_AFTER);
      if (after) times = Number(after[1] ?? after[2]);
      else if (/\d/.test(group[3]) || (group[3].trim() && !/^(?:vezes|times|ao redor|around|em volta)\.?$/i.test(group[3].trim()))) return undefined;
      const inner = groups[Number(group[2])];
      if (inner === undefined || Number.isNaN(inner)) return undefined;
      total += inner * times;
      continue;
    }
    const { term, before, after, unknown } = countingTerm(item);
    if (unknown) return undefined;
    if (!term) {
      if (/\d/.test(item)) return undefined; // "pule 3 pontos": não sei contar
      continue; // "vire", "no anel mágico"
    }
    const n = before.match(/(\d{1,3})\s*(?:x|×)?\s*$/i);
    let times = n ? Number(n[1]) : 1;
    let rest = after;
    const mult = after.match(MULT_AFTER);
    const trailing = !n && !mult ? after.match(/^\s*(\d{1,3})(?!\s*(?:mm|cm|ª|º|nd|rd|th|st\b))\b/i) : null; // "ch 1", "sc 6"
    if (mult) {
      times *= Number(mult[1] ?? mult[2]);
      rest = after.slice(mult[0].length);
    } else if (trailing) {
      times = Number(trailing[1]);
      rest = after.slice(trailing[0].length);
    }
    const lead = before.replace(/(\d{1,3})\s*(?:x|×)?\s*$/i, '');
    if (/\d/.test(lead)) return undefined;
    if (EACH.test(item)) {
      if (previous === undefined) return undefined;
      total += previous * times * (term.produces ?? 1);
      continue;
    }
    if (!n && !mult && !trailing && AROUND.test(item)) {
      if (previous === undefined) return undefined;
      total += previous * (term.produces ?? 1);
      continue;
    }
    if (/\d/.test(rest.replace(/\b\d+\s*(?:mm|cm)\b/gi, ''))) return undefined; // "1 pb nos próximos 3": deixa a receita dizer
    total += times * (term.produces ?? 0);
  }
  return total;
};

/** Conta os pontos que a instrução produz, entrando nos parênteses: "(1 pb, 1 aum) x6" = 18. */
export const countStitches = (text: string, previous?: number): number | undefined => {
  let work = text.replace(TOTAL_END, '').replace(/\*/g, '');
  const groups: number[] = [];
  // resolve os parênteses de dentro para fora; cada grupo vira §n§
  for (let guard = 0; guard < 20; guard++) {
    const m = work.match(/[([]([^()[\]]*)[)\]]/);
    if (!m) break;
    const inner = countFlat(m[1], previous, groups);
    groups.push(inner === undefined ? NaN : inner);
    work = work.slice(0, m.index) + ` §${groups.length - 1}§ ` + work.slice((m.index ?? 0) + m[0].length);
  }
  const result = countFlat(work, previous, groups);
  return result === undefined || Number.isNaN(result) || result <= 0 ? undefined : result;
};

/** Repetições da carreira para o contador: "(2 pb, 1 aum) x6" ou "6x (…)" = 6. */
export const repeatsIn = (text: string): number | undefined => {
  const m = text.match(/[)\]*]\s*(?:x|×)\s*(\d{1,3})|[)\]*]\s*(\d{1,3})\s*(?:x|×|vezes|times)(?![\p{L}])|(\d{1,3})\s*(?:x|×)\s*[([]|repita\s*(?:mais\s*)?(\d{1,3})\s*vezes|repeat\s*(\d{1,3})\s*times/iu);
  const n = m ? Number(m.slice(1).find(Boolean)) : NaN;
  return n > 1 ? n : undefined;
};

// ---------- Informações da receita ----------

const firstMatch = (text: string, patterns: RegExp[]): string | undefined => {
  for (const re of patterns) {
    const m = text.match(re);
    if (m) return m[1].trim();
  }
  return undefined;
};

const YARD_TO_M = 0.9144;

/** Agulha, fio, metragem e amostra: o que costuma vir no começo da receita ou na página do Ravelry. */
export const patternInfo = (text: string, materials: string[] = []): PatternInfo => {
  const hookRaw = firstMatch(text, [
    /hook[^\n]{0,30}?(\d{1,2}(?:[.,]\d{1,2})?)\s*mm/i,
    /agulha\s*(?:de\s*crochê\s*|de\s*croche\s*)?(?:n[ºo°.]?\s*)?(\d{1,2}(?:[.,]\d{1,2})?)\s*(?:mm)?(?!\s*(?:cm|m\b|g\b))/i,
    /(\d{1,2}(?:[.,]\d{1,2})?)\s*mm\s*(?:\(?[A-Z]-?\d*\)?\s*)?(?:hook|crochet hook|agulha)/i
  ]);
  const hook = hookRaw ? `${hookRaw.replace('.', ',')} mm` : undefined;
  const yarnWeight = firstMatch(text, [
    /yarn weight\s*:?\s*([A-Za-z0-9 \-/]+?)(?:\s*\(|\s*$|\n)/im,
    /\b(lace|fingering|sport|dk|worsted|aran|bulky|super bulky|jumbo|\d{1,2}\s*ply)\b/i
  ]);
  let yardage: string | undefined;
  const yd = text.match(/(\d{2,5})(?:\s*(?:-|–|to|a)\s*(\d{2,5}))?\s*(?:yards|yds|yd)\b/i);
  const mt = text.match(/(?:yardage|metragem)\s*:?[^\n]*?(\d{2,5})(?:\s*(?:-|–|to|a)\s*(\d{2,5}))?\s*(?:m|meters|metros)\b/i);
  if (mt) yardage = mt[2] ? `${mt[1]}–${mt[2]} m` : `${mt[1]} m`;
  else if (yd) {
    const a = Math.round(Number(yd[1]) * YARD_TO_M);
    yardage = yd[2] ? `${a}–${Math.round(Number(yd[2]) * YARD_TO_M)} m` : `${a} m`;
  }
  const gauge = firstMatch(text, [/(?:gauge|amostra|tensão)\s*:?\s*([^\n]{4,80})/i]);
  return { hook, yarnWeight: yarnWeight?.replace(/\s+/g, ' '), yardage, gauge, materials };
};

// ---------- Leitura ----------

interface RawLine {
  kind: 'row' | 'note';
  from?: number;
  to?: number;
  text: string;
  label: string;
}

const rowLabel = (raw: string, n: number): string => {
  const w = strip(raw.trim()).match(/^(rnds?|rounds?|rows?|r)\b/) ? 'R' : 'C';
  return `${w}${n}`;
};

/** Lê a receita inteira. Texto sem nenhuma carreira vira uma lista de passos (uma linha por passo). */
export const parsePattern = (source: string): ParsedPattern => {
  const lines = (source || '')
    .replace(/\r/g, '')
    .split('\n')
    .flatMap(l => l.replace(ROW_INLINE, '\n').split('\n'))
    .map(l => l.replace(/\s+/g, ' ').trim());

  const isRow = (l: string) => ROW_START.test(l);
  const hasRows = lines.some(isRow);
  const firstRow = lines.findIndex(isRow);

  // começo da receita: o que vem antes da primeira parte/carreira é apresentação e materiais
  let start = 0;
  const materials: string[] = [];
  if (hasRows) {
    let body = firstRow;
    for (let i = firstRow - 1; i >= 0; i--) {
      if (!lines[i]) continue;
      if (sectionName(lines[i], i + 1 === firstRow || !lines.slice(i + 1, firstRow).some(Boolean))) body = i;
      break;
    }
    start = body;
    let inMaterials = false;
    lines.slice(0, start).forEach(l => {
      if (!l) return void (inMaterials = false);
      if (MATERIAL_HEAD.test(l)) {
        inMaterials = true;
        const rest = l.replace(MATERIAL_HEAD, '').replace(/^\s*[:\-–]\s*/, '').trim();
        rest.split(/\s*[;]\s*|,\s+(?=\D)/).filter(s => s.length > 2).forEach(s => materials.push(s));
        return;
      }
      if ((inMaterials && (BULLET.test(l) || l.length < 80)) || (BULLET.test(l) && MATERIAL_WORD.test(l))) materials.push(l.replace(BULLET, '').trim());
    });
  }

  type Block = { name: string; copies: number; lines: RawLine[] };
  const blocks: Block[] = [{ name: '', copies: 1, lines: [] }];
  for (let i = start; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const m = line.match(ROW_START);
    if (m) {
      const from = Number(m[1] ?? m[2]);
      let to = m[3] ? Number(m[3]) : from;
      if (to < from || to - from >= MAX_RANGE) to = from;
      const body = line.slice(m[0].length).trim();
      blocks[blocks.length - 1].lines.push({ kind: 'row', from, to, text: body, label: m[0] });
      continue;
    }
    const next = lines.slice(i + 1).find(Boolean);
    const section = hasRows ? sectionName(line, !!next && isRow(next)) : null;
    if (section) {
      blocks.push({ name: section.name, copies: section.copies, lines: [] });
      continue;
    }
    if (hasRows || !BULLET.test(line) || line.replace(BULLET, '').trim()) {
      blocks[blocks.length - 1].lines.push({ kind: 'note', text: hasRows ? line : line.replace(BULLET, '').trim(), label: '' });
    }
  }

  const steps: PatternStep[] = [];
  const sections: PatternSection[] = [];
  const warnings: string[] = [];
  blocks.forEach(block => {
    if (!block.lines.length) return;
    const first = steps.length;
    for (let c = 1; c <= block.copies; c++) {
      let previous: number | undefined;
      block.lines.forEach(raw => {
        if (raw.kind === 'note') {
          steps.push({ index: steps.length, kind: 'note', section: block.name, copy: block.copies > 1 ? { n: c, of: block.copies } : undefined, label: '', text: raw.text, totalFromText: false });
          return;
        }
        const totalMatch = raw.text.match(TOTAL_END);
        const written = totalMatch ? Number(totalMatch[1] ?? totalMatch[2]) : undefined;
        const text = (totalMatch ? raw.text.slice(0, totalMatch.index) : raw.text).replace(/[\s:;,.-]+$/, '').trim();
        const from = raw.from as number;
        const to = raw.to as number;
        const computed = countStitches(text, previous);
        if (c === 1 && written !== undefined && computed !== undefined && computed !== written) {
          warnings.push(`${block.name ? `${block.name}, ` : ''}${rowLabel(raw.label, from)}: a conta dá ${computed} pontos e a receita diz ${written}.`);
        }
        const total = written ?? computed;
        const repeats = repeatsIn(text);
        for (let r = from; r <= to; r++) {
          steps.push({
            index: steps.length,
            kind: 'row',
            section: block.name,
            copy: block.copies > 1 ? { n: c, of: block.copies } : undefined,
            label: rowLabel(raw.label, r),
            row: r,
            span: to > from ? { n: r - from + 1, of: to - from + 1, from, to } : undefined,
            text,
            total,
            totalFromText: written !== undefined,
            computed,
            repeats
          });
        }
        if (total !== undefined) previous = total;
      });
    }
    sections.push({ name: block.name, copies: block.copies, first, count: steps.length - first });
  });

  return {
    steps,
    sections,
    info: patternInfo(lines.slice(0, Math.max(start, 0)).join('\n') || source, materials),
    rows: steps.filter(s => s.kind === 'row').length,
    warnings
  };
};

/** Nome do passo para mostrar: "Cabeça · C5 (1 de 5)", "Braços 2/2 · C3". */
export const stepTitle = (s: PatternStep): string => {
  const part = s.section ? `${s.section}${s.copy ? ` ${s.copy.n}/${s.copy.of}` : ''}` : '';
  const row = s.kind === 'row' ? s.label : 'Instrução';
  return part ? `${part} · ${row}` : row;
};

// ---------- Tradução das siglas em inglês ----------

const US_TO_PT: [RegExp, string][] = [
  [/\bsl\s*st\b/gi, 'pbx'],
  [/\bslst\b/gi, 'pbx'],
  [/\binv\s*dec\b/gi, 'dim'],
  [/\bhdc\b/gi, 'mpa'],
  [/\bsc\b/gi, 'pb'],
  [/\bdc\b/gi, 'pa'],
  [/\btr\b/gi, 'pad'],
  [/\binc\b/gi, 'aum'],
  [/\bdec\b/gi, 'dim'],
  [/\bch\b/gi, 'corr'],
  [/\bmr\b/gi, 'AM'],
  [/\bmagic ring\b/gi, 'anel mágico'],
  [/\bflo\b/gi, 'alça da frente'],
  [/\bblo\b/gi, 'alça de trás'],
  [/\bsts?\b/gi, 'pontos']
];
// termos britânicos (UK) são um ponto "acima": dc do Reino Unido = sc dos EUA
const UK_TO_US: [RegExp, string][] = [
  [/\bdtr\b/gi, 'tr'],
  [/\btr\b/gi, 'dc'],
  [/\bhtr\b/gi, 'hdc'],
  [/\bdc\b/gi, 'sc']
];
const PHRASES: [RegExp, string][] = [
  [/\bin each st(?:itch)? around\b/gi, 'em cada ponto'],
  [/\bin each st(?:itch)?\b/gi, 'em cada ponto'],
  [/\bin next (\d+) st(?:itche)?s\b/gi, 'nos próximos $1 pontos'],
  [/\bin the same st(?:itch)?\b/gi, 'no mesmo ponto'],
  [/\baround\b/gi, 'em volta'],
  [/\bacross\b/gi, 'até o fim'],
  [/\bfrom hook\b/gi, 'a partir da agulha'],
  [/\bturn\b/gi, 'vire'],
  [/\bfasten off\b/gi, 'arremate'],
  [/\bstuff(?: firmly)?\b/gi, 'encha'],
  [/\brepeat\b/gi, 'repita'],
  [/\btimes\b/gi, 'vezes'],
  [/\bskip\b/gi, 'pule'],
  [/\bjoin\b/gi, 'una'],
  [/\bleave a long tail\b/gi, 'deixe uma ponta longa'],
  [/\bsew\b/gi, 'costure'],
  [/\bbetween\b/gi, 'entre'],
  [/\brnds?\s*(\d)/gi, 'C$1'],
  [/\brounds?\s*(\d)/gi, 'C$1'],
  [/\brows?\s*(\d)/gi, 'C$1'],
  [/^R(\d)/gm, 'C$1'],
  [/\bin\b/gi, 'em'],
  [/\band\b/gi, 'e'],
  [/\bwith\b/gi, 'com'],
  [/\bcolor\b/gi, 'cor']
];

/** Troca as siglas e as frases mais comuns em inglês pelas brasileiras. `uk`: receita em termos britânicos. */
export const translatePattern = (text: string, opts: { uk?: boolean } = {}): string => {
  let out = text;
  if (opts.uk) UK_TO_US.forEach(([re, to]) => (out = out.replace(re, to)));
  PHRASES.forEach(([re, to]) => (out = out.replace(re, to)));
  US_TO_PT.forEach(([re, to]) => (out = out.replace(re, to)));
  return out;
};

/** A receita parece estar em inglês (siglas americanas)? */
export const looksEnglish = (text: string): boolean => {
  const words = strip(text).match(/\b(sc|hdc|dc|inc|dec|rnd|row|ch|sl st|mr|around|stitch)\b/g) ?? [];
  const pt = strip(text).match(/\b(pb|mpa|pa|aum|dim|corr|pbx|am|carreira)\b/g) ?? [];
  return words.length >= 3 && words.length > pt.length * 2;
};

export const GLOSSARY_IDS = GLOSSARY.map(t => t.id);
