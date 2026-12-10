import type { ReferencePlatform } from '../types';
import { termsIn, youtubeId } from './glossary';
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

/**
 * Player oficial da rede para tocar o vídeo do link dentro do app. O arquivo não é baixado (as redes não
 * deixam): precisa de internet. O endereço é montado só com o id do vídeo, nunca com o link colado.
 */
export const embedUrl = (url?: string): string | null => {
  if (!url) return null;
  const tiktok = url.match(/tiktok\.com\/(?:@[^/?#\s]+\/)?(?:video|photo)\/(\d{8,25})/i) ?? url.match(/tiktok\.com\/(?:embed(?:\/v2)?|player\/v1)\/(\d{8,25})/i);
  if (tiktok) return `https://www.tiktok.com/player/v1/${tiktok[1]}?description=1&music_info=1`;
  const insta = url.match(/(?:instagram\.com|instagr\.am)\/(?:[\w.]+\/)?(p|reels?|tv)\/([\w-]{5,40})/i);
  if (insta) {
    const kind = insta[1].toLowerCase() === 'reels' ? 'reel' : insta[1].toLowerCase();
    return `https://www.instagram.com/${kind}/${insta[2]}/embed/captioned/`;
  }
  const yt = youtubeId(url);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt}`;
  return null;
};

/** Vídeo em pé (reels, TikTok, shorts) ou deitado (YouTube comum), para o tamanho do player. */
export const isVertical = (url?: string): boolean => !/youtube\.com\/(?:watch|embed|live)|youtu\.be\//i.test(url ?? '') || /\/shorts\//i.test(url ?? '');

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
  gist: string[]; // as frases mais importantes do texto (resumo por extração, sem IA)
}

const uniq = <T,>(list: T[]) => [...new Set(list)];
const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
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
    // "agulha 2,5 mm" sozinha já aparece como Agulha: não repete nos materiais
    materials: uniq([...parsed.info.materials, ...materialLines])
      .filter(m => m && !(info.hook && /^agulha\b/i.test(m) && norm(m).replace(/[^a-z0-9]/g, '') === norm(`agulha ${info.hook}`).replace(/[^a-z0-9]/g, '')))
      .slice(0, 8),
    stitches: termsIn(text)
      .filter(t => !['marcador', 'arremate'].includes(t.id))
      .map(t => t.name),
    rows: parsed.rows,
    hasPattern: parsed.rows >= 3,
    sizes: uniq((text.match(/\b\d{1,3}(?:[.,]\d)?\s?cm\b/gi) ?? []).map(s => s.replace(/\s?cm/i, ' cm'))).slice(0, 5),
    hashtags: uniq((text.match(/#[\p{L}\d_]+/gu) ?? []).map(h => h.toLowerCase())).slice(0, 12),
    mentions: uniq(text.match(MENTION) ?? []).slice(0, 5),
    highlights: lines.filter(l => /\b(dica|segredo|truque|importante|não esqueça|nao esqueca|tip)\b/i.test(l)).map(clean).slice(0, 3),
    gist: keySentences(text, 2).filter(g => g !== titleLine)
  };
};

// palavras que não dizem nada sozinhas (não contam para escolher as frases do resumo)
const STOPWORDS = new Set(
  ('a o as os um uma uns umas de da do das dos e em no na nos nas para pra pro por com sem que se eu voce ele ela eles elas ' +
    'meu minha meus minhas seu sua seus suas nosso nossa isso esse essa este esta isto aqui ali ja mais muito muita muitos bem tao ' +
    'foi vai vou ser ter tem tinha como mas ou ao aos pelo pela pelos pelas sobre tambem ate quando onde porque pq hoje entao so ' +
    'gente galera pessoal amei amo lindo linda video post link bio segue sigam siga perfil the and of to in is it this that for with on my your you')
    .split(' ')
);
const contentWords = (s: string) => (norm(s).match(/[a-z0-9]+/g) ?? []).filter(w => w.length > 2 && !STOPWORDS.has(w));
const ROW_LINE = /^\s*(?:c|r|v|rnd|row|carreira|volta)\s*\d/i;

/**
 * Resumo por extração (sem IA): escolhe as frases que mais repetem as palavras importantes do texto,
 * com peso extra para as que citam pontos ou medidas. Linhas de receita (C1: ...) ficam de fora: elas
 * já aparecem como carreiras. Só resume texto com 3 frases ou mais.
 */
export const keySentences = (text: string, max = 2): string[] => {
  const sentences = text
    .replace(/#[\p{L}\d_]+/gu, ' ')
    .replace(MENTION, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .split(/(?<=[.!?…])\s+|\n+/)
    .map(s => s.replace(/\s+/g, ' ').trim())
    .filter(s => !ROW_LINE.test(s) && contentWords(s).length >= 3 && s.length <= 260);
  if (sentences.length < 3) return [];
  const freq = new Map<string, number>();
  sentences.forEach(s => new Set(contentWords(s)).forEach(w => freq.set(w, (freq.get(w) ?? 0) + 1)));
  const score = (s: string) => {
    const ws = contentWords(s);
    let v = ws.reduce((n, w) => n + (freq.get(w) ?? 0), 0) / Math.sqrt(ws.length);
    if (termsIn(s).length) v *= 1.5;
    if (/\d\s?(mm|cm|g|m|gramas|metros)\b/i.test(s)) v *= 1.3;
    return v;
  };
  return sentences
    .map((s, i) => ({ s, i, v: score(s) }))
    .sort((a, b) => b.v - a.v)
    .slice(0, max)
    .sort((a, b) => a.i - b.i)
    .map(r => r.s);
};

/** Distância de edição limitada (quantas letras mudam de uma linha para a outra). */
const editDistance = (a: string, b: string): number => {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
};

/**
 * Texto lido nos quadros do vídeo: tira o ruído do OCR (riscos, símbolos soltos) e as repetições
 * (o mesmo letreiro aparece em vários quadros, às vezes com uma letra lida diferente).
 */
export const screenTextLines = (text: string): string[] => {
  const seen: string[] = [];
  const out: string[] = [];
  text.split('\n').forEach(raw => {
    const line = raw.replace(/[|_~=<>{}[\]\\]+/g, ' ').replace(/\s+/g, ' ').trim();
    const solid = line.replace(/\s/g, '');
    const letters = (line.match(/\p{L}/gu) ?? []).length;
    const digits = (line.match(/\d/g) ?? []).length;
    if (letters < 3 || (letters + digits) / solid.length < 0.6) return;
    const key = norm(line).replace(/[^a-z0-9]/g, '');
    if (key.length < 3) return;
    if (seen.some(k => k === key || (Math.abs(k.length - key.length) <= 3 && editDistance(k, key) <= Math.max(1, Math.floor(Math.max(k.length, key.length) * 0.15))))) return;
    seen.push(key);
    out.push(line);
  });
  return out;
};

/** Resumo em frases curtas para a lista. */
export const summaryLines = (s: ReferenceSummary): string[] =>
  [
    s.kind && `Tipo: ${s.kind}`,
    s.hook && `Agulha ${s.hook}`,
    s.stitches.length > 0 && `Pontos: ${s.stitches.slice(0, 6).join(', ').toLowerCase()}`,
    s.hasPattern && `Receita escrita: ${s.rows} carreiras`,
    s.sizes.length > 0 && `Medidas: ${s.sizes.join(', ')}`,
    s.materials.length > 0 && `Materiais: ${s.materials.slice(0, 4).join('; ')}`,
    ...s.highlights.map(h => `Dica: ${h}`),
    s.gist.length > 0 && `Em resumo: ${s.gist.filter(g => !s.highlights.includes(g)).join(' ')}`
  ].filter(l => typeof l === 'string' && l !== 'Em resumo: ') as string[];
