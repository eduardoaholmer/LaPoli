import type { Product, ProductLevel } from '../types';
import { unitShort } from './materials';

/**
 * Busca por frase nos produtos: "amigurumi iniciante com menos de 100 g", "até 3 h", "até R$ 50 rosa".
 * Regras simples, no aparelho: números com unidade viram filtros, palavras conhecidas viram categoria e
 * nível, e o resto procura no nome, na descrição e nos materiais.
 */

export type SearchFilter =
  | { kind: 'maxGrams' | 'minGrams' | 'maxHours' | 'minHours' | 'maxPrice' | 'minPrice'; value: number; label: string }
  | { kind: 'level'; value: ProductLevel; label: string }
  | { kind: 'category'; value: string; label: string }
  | { kind: 'pattern'; label: string };

export interface ParsedSearch {
  filters: SearchFilter[];
  terms: string[];
}

const strip = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const num = (s: string): number => Number(s.replace(/\./g, '').replace(',', '.'));
const fmt = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const money = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const STOP = new Set(['de', 'da', 'do', 'das', 'dos', 'com', 'para', 'pra', 'um', 'uma', 'que', 'e', 'em', 'a', 'o', 'os', 'as', 'no', 'na', 'peca', 'pecas', 'produto', 'produtos', 'feito', 'feita', 'quero', 'algo', 'coisa', 'gasta', 'gaste', 'usa', 'use', 'leva', 'custa', 'custe', 'por', 'ate', 'menos', 'mais', 'max', 'maximo', 'minimo']);

const LEVELS: [RegExp, ProductLevel][] = [
  [/\b(iniciantes?|facil|faceis|simples|basico)\b/, 'iniciante'],
  [/\b(intermediari[oa]s?|medio)\b/, 'intermediário'],
  [/\b(avancad[oa]s?|dificil|dificeis|complex[oa])\b/, 'avançado']
];

const LESS = String.raw`(?:ate|menos de|abaixo de|no maximo|max\.?|<|<=)`;
const MORE = String.raw`(?:mais de|acima de|pelo menos|no minimo|>|>=)`;
const N = String.raw`(\d+(?:[.,]\d+)?)`;

export const parseSearch = (query: string, categories: string[] = []): ParsedSearch => {
  let q = ` ${strip(query)} `;
  const filters: SearchFilter[] = [];
  const take = (re: RegExp, fn: (m: RegExpMatchArray) => void) => {
    const m = q.match(re);
    if (m) {
      fn(m);
      q = q.replace(m[0], ' ');
    }
  };

  take(new RegExp(`${LESS}\\s*(?:r\\$\\s*)?${N}\\s*(?:reais|r\\$)|${LESS}\\s*r\\$\\s*${N}`), m => {
    const v = num(m[1] ?? m[2]);
    filters.push({ kind: 'maxPrice', value: v, label: `até ${money(v)}` });
  });
  take(new RegExp(`${MORE}\\s*(?:r\\$\\s*)?${N}\\s*(?:reais|r\\$)|${MORE}\\s*r\\$\\s*${N}`), m => {
    const v = num(m[1] ?? m[2]);
    filters.push({ kind: 'minPrice', value: v, label: `a partir de ${money(v)}` });
  });
  take(new RegExp(`${LESS}\\s*${N}\\s*(?:g|gr|gramas?)\\b`), m => filters.push({ kind: 'maxGrams', value: num(m[1]), label: `até ${fmt(num(m[1]))} g de material` }));
  take(new RegExp(`${MORE}\\s*${N}\\s*(?:g|gr|gramas?)\\b`), m => filters.push({ kind: 'minGrams', value: num(m[1]), label: `mais de ${fmt(num(m[1]))} g` }));
  take(new RegExp(`(?:em\\s*)?${LESS}\\s*${N}\\s*(?:h|hs|hrs?|horas?)\\b`), m => filters.push({ kind: 'maxHours', value: num(m[1]), label: `até ${fmt(num(m[1]))} h de trabalho` }));
  take(new RegExp(`${MORE}\\s*${N}\\s*(?:h|hs|hrs?|horas?)\\b`), m => filters.push({ kind: 'minHours', value: num(m[1]), label: `mais de ${fmt(num(m[1]))} h` }));
  take(/\b(rapid[oa]s?|rapidinh[oa]s?)\b/, () => filters.push({ kind: 'maxHours', value: 2, label: 'rápido (até 2 h)' }));
  take(/\b(com receita|tem receita|receita)\b/, () => filters.push({ kind: 'pattern', label: 'com receita' }));

  LEVELS.forEach(([re, level]) => take(re, () => filters.push({ kind: 'level', value: level, label: level.replace(/^./, c => c.toUpperCase()) })));

  // categoria: o nome (ou o plural) de uma categoria cadastrada
  [...categories].sort((a, b) => b.length - a.length).forEach(cat => {
    const key = strip(cat);
    if (!key || filters.some(f => f.kind === 'category')) return;
    take(new RegExp(`\\b${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?\\b`), () => filters.push({ kind: 'category', value: cat, label: cat }));
  });

  const terms = q
    .split(/[^\p{L}\d]+/u)
    .filter(w => w.length > 1 && !STOP.has(w));
  return { filters, terms };
};

/** Gramas da receita (só os materiais medidos em gramas). */
export const productGrams = (p: Pick<Product, 'materials'>): number => p.materials.filter(m => unitShort(m.unit) === 'g').reduce((s, m) => s + (m.quantityUsed || 0), 0);

export const productHours = (p: Pick<Product, 'estimatedTime' | 'actualTime'>): number | undefined => p.actualTime || p.estimatedTime || undefined;

export const productPrice = (p: Pick<Product, 'usualPrice' | 'suggestedPrice'>): number => p.usualPrice || p.suggestedPrice || 0;

export const matchesSearch = (p: Product, s: ParsedSearch): boolean => {
  for (const f of s.filters) {
    const hours = productHours(p);
    switch (f.kind) {
      case 'maxGrams':
        if (!(productGrams(p) > 0 && productGrams(p) <= f.value)) return false;
        break;
      case 'minGrams':
        if (!(productGrams(p) > f.value)) return false;
        break;
      case 'maxHours':
        if (!(hours !== undefined && hours <= f.value)) return false;
        break;
      case 'minHours':
        if (!(hours !== undefined && hours > f.value)) return false;
        break;
      case 'maxPrice':
        if (!(productPrice(p) > 0 && productPrice(p) <= f.value)) return false;
        break;
      case 'minPrice':
        if (!(productPrice(p) >= f.value)) return false;
        break;
      case 'level':
        if (p.level !== f.value) return false;
        break;
      case 'category':
        if (strip(p.category) !== strip(f.value)) return false;
        break;
      case 'pattern':
        if (!p.pattern?.trim()) return false;
        break;
    }
  }
  if (!s.terms.length) return true;
  const hay = strip([p.name, p.description, p.category, p.size, p.observations ?? '', p.level ?? '', ...p.materials.map(m => m.material)].join(' '));
  // plural simples: "rosas" acha "rosa", "chaveiros" acha "chaveiro"
  return s.terms.every(t => hay.includes(t) || (t.length > 3 && t.endsWith('s') && hay.includes(t.slice(0, -1))));
};
