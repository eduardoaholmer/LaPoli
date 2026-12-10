import type { ReferencePlatform } from '../types';
import { termsIn } from './glossary';
import { parsePattern, patternInfo } from './pattern';

/**
 * Resumo de uma referência (post ou vídeo) feito por regras, no aparelho, sem inteligência artificial:
 * lê a legenda (ou a transcrição colada) e separa agulha, materiais, pontos, carreiras, medidas e hashtags.
 */

export const platformOf = (url?: string): ReferencePlatform => {
  const u = (url ?? '').toLowerCase();
  if (/instagram\.com|instagr\.am/.test(u)) return 'instagram';
  if (/tiktok\.com/.test(u)) return 'tiktok';
  if (/youtube\.com|youtu\.be/.test(u)) return 'youtube';
  if (/pinterest\.|pin\.it/.test(u)) return 'pinterest';
  if (/ravelry\.com/.test(u)) return 'ravelry';
  return 'outro';
};

export const PLATFORM_LABEL: Record<ReferencePlatform, string> = {
  instagram: 'Instagram',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  pinterest: 'Pinterest',
  ravelry: 'Ravelry',
  outro: 'Link'
};

/** O primeiro link de um texto compartilhado ("Olha esse vídeo https://vm.tiktok.com/..."). */
export const firstUrl = (text?: string): string | undefined => text?.match(/https?:\/\/[^\s<>"']+/i)?.[0].replace(/[).,;]+$/, '');

const KINDS: [RegExp, string][] = [
  [/amigurumi|bichinho|boneca|boneco|ursinho|coelh|capivara|polvo/i, 'Amigurumi'],
  [/bolsa|bag|sacola|clutch|mochila/i, 'Bolsa'],
  [/tapete|rug/i, 'Tapete'],
  [/blusa|cropped|top\b|suéter|sueter|cardigan|colete|vestido/i, 'Roupa'],
  [/touca|gorro|beanie|boina|chapéu|chapeu|balaclava/i, 'Touca'],
  [/cachecol|gola|scarf/i, 'Cachecol'],
  [/sousplat|jogo americano|toalha|centro de mesa/i, 'Mesa posta'],
  [/chaveiro|keychain/i, 'Chaveiro'],
  [/manta|cobertor|blanket|granny/i, 'Manta'],
  [/flor|flower|buquê|buque/i, 'Flores']
];

export interface ReferenceSummary {
  title: string;
  kind?: string;
  hook?: string;
  materials: string[];
  stitches: string[]; // nomes dos pontos citados
  rows: number; // carreiras escritas na legenda
  hasPattern: boolean; // a legenda tem a receita (3 ou mais carreiras)
  sizes: string[]; // medidas citadas ("20 cm")
  hashtags: string[];
  mentions: string[];
  highlights: string[]; // frases com dica ("dica", "segredo", "não esqueça")
}

const uniq = <T,>(list: T[]) => [...new Set(list)];
// @perfil, com acento (@ateliê) e ponto (@ana.croche)
const MENTION = /@[\p{L}\d_.]+/gu;
const MATERIAL_WORD = /(?<![\p{L}])(fio|linha|barbante|agulha|olhos?|enchimento|yarn|hook)(?![\p{L}])/iu;

export const summarize = (text = '', fallbackTitle = ''): ReferenceSummary => {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const clean = (l: string) => l.replace(/#[\p{L}\d_]+/gu, '').replace(MENTION, '').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim();
  const titleLine = lines.map(clean).find(l => l.length >= 4) ?? fallbackTitle;
  const title = titleLine.length > 80 ? `${titleLine.slice(0, 77).trim()}…` : titleLine;
  const parsed = parsePattern(text);
  const info = patternInfo(text);
  // linha de material: inteira quando é curta (lista de materiais); na frase do título ou numa
  // linha longa, só o trecho a partir do primeiro material ("Polvinho 🐙 agulha 3mm fio 4/8" → "agulha 3mm fio 4/8")
  const materialLines = lines
    .map(clean)
    .filter(l => MATERIAL_WORD.test(l) && l.length < 120)
    .map(l => (l === titleLine || l.length > 60 ? l.slice(l.search(MATERIAL_WORD)) : l).replace(/^[-•*·]\s*/, ''));
  return {
    title: title || 'Referência sem título',
    kind: KINDS.find(([re]) => re.test(text))?.[1],
    hook: info.hook,
    materials: uniq([...parsed.info.materials, ...materialLines]).filter(Boolean).slice(0, 8),
    stitches: termsIn(text)
      .filter(t => !['marcador', 'arremate'].includes(t.id))
      .map(t => t.name),
    rows: parsed.rows,
    hasPattern: parsed.rows >= 3,
    sizes: uniq((text.match(/\b\d{1,3}(?:[.,]\d)?\s?cm\b/gi) ?? []).map(s => s.replace(/\s?cm/i, ' cm'))).slice(0, 5),
    hashtags: uniq((text.match(/#[\p{L}\d_]+/gu) ?? []).map(h => h.toLowerCase())).slice(0, 12),
    mentions: uniq(text.match(MENTION) ?? []).slice(0, 5),
    highlights: lines.filter(l => /\b(dica|segredo|truque|importante|não esqueça|nao esqueca|tip)\b/i.test(l)).map(clean).slice(0, 3)
  };
};

/** Resumo em frases curtas para a lista. */
export const summaryLines = (s: ReferenceSummary): string[] =>
  [
    s.kind && `Tipo: ${s.kind}`,
    s.hook && `Agulha ${s.hook}`,
    s.stitches.length > 0 && `Pontos: ${s.stitches.slice(0, 6).join(', ').toLowerCase()}`,
    s.hasPattern && `Receita na legenda: ${s.rows} carreiras`,
    s.sizes.length > 0 && `Medidas: ${s.sizes.join(', ')}`,
    s.materials.length > 0 && `Materiais: ${s.materials.slice(0, 4).join('; ')}`,
    ...s.highlights.map(h => `Dica: ${h}`)
  ].filter(Boolean) as string[];
