/**
 * Glossário de pontos e siglas de crochê (português do Brasil, com os nomes em inglês dos padrões
 * americanos e do Ravelry). Serve para três coisas: deixar as siglas da receita clicáveis, ler a
 * instrução em voz alta por extenso e contar quantos pontos uma carreira produz.
 */

export interface GlossaryTerm {
  id: string;
  name: string; // nome por extenso
  abbr: string; // sigla mais usada no Brasil
  aliases: string[]; // outras grafias reconhecidas na receita (minúsculas, sem acento não importa)
  en: string[]; // siglas em inglês (EUA)
  description: string;
  /** Quantos pontos o ponto deixa na carreira (aumento = 2). Ausente: não dá para contar (ex.: leque). */
  produces?: number;
  /** Não entra na contagem de pontos (anel mágico, ponto baixíssimo de fechar a volta). */
  ignoreInCount?: boolean;
  videoQuery: string; // busca no YouTube quando não há vídeo escolhido
}

export const GLOSSARY: GlossaryTerm[] = [
  { id: 'am', name: 'Anel mágico', abbr: 'AM', aliases: ['am', 'anel mágico', 'anel magico'], en: ['mr', 'magic ring', 'magic circle'], description: 'Começo das peças em espiral: uma volta de fio no dedo, os pontos da 1ª carreira são feitos dentro dela e depois o anel é puxado e fechado.', ignoreInCount: true, videoQuery: 'anel mágico crochê' },
  { id: 'corr', name: 'Correntinha', abbr: 'corr', aliases: ['corr', 'correntinha', 'correntinhas', 'corrente', 'correntes', 'ch'], en: ['ch', 'chain'], description: 'Laçada puxada pela laçada que está na agulha. Base das peças retas e das voltas de subida.', produces: 0, videoQuery: 'correntinha crochê' },
  { id: 'pbx', name: 'Ponto baixíssimo', abbr: 'pbx', aliases: ['pbx', 'ponto baixíssimo', 'ponto baixissimo'], en: ['sl st', 'slst', 'slip stitch'], description: 'Entre no ponto, faça uma laçada e puxe direto por todas as laçadas da agulha. Usado para unir e fechar voltas.', produces: 0, ignoreInCount: true, videoQuery: 'ponto baixíssimo crochê' },
  { id: 'pb', name: 'Ponto baixo', abbr: 'pb', aliases: ['pb', 'pbs', 'ponto baixo', 'pontos baixos'], en: ['sc', 'single crochet'], description: 'Entre no ponto, puxe uma laçada (2 laçadas na agulha), faça outra laçada e passe pelas duas. O ponto mais usado em amigurumi.', produces: 1, videoQuery: 'ponto baixo crochê' },
  { id: 'mpa', name: 'Meio ponto alto', abbr: 'mpa', aliases: ['mpa', 'meio ponto alto', 'meios pontos altos'], en: ['hdc', 'half double crochet'], description: 'Laçada antes de entrar no ponto, puxe uma laçada (3 na agulha) e passe por todas de uma vez.', produces: 1, videoQuery: 'meio ponto alto crochê' },
  { id: 'pa', name: 'Ponto alto', abbr: 'pa', aliases: ['pa', 'ponto alto', 'pontos altos'], en: ['dc', 'double crochet'], description: 'Laçada, entre no ponto e puxe uma laçada (3 na agulha); feche de duas em duas.', produces: 1, videoQuery: 'ponto alto crochê' },
  { id: 'pad', name: 'Ponto alto duplo', abbr: 'pad', aliases: ['pad', 'ponto alto duplo'], en: ['tr', 'treble', 'treble crochet'], description: 'Como o ponto alto, mas com duas laçadas antes de entrar no ponto; feche de duas em duas.', produces: 1, videoQuery: 'ponto alto duplo crochê' },
  { id: 'aum', name: 'Aumento', abbr: 'aum', aliases: ['aum', 'aumento', 'aumentos'], en: ['inc', 'increase'], description: 'Dois pontos no mesmo ponto da carreira anterior: a carreira ganha um ponto.', produces: 2, videoQuery: 'aumento crochê amigurumi' },
  { id: 'dim', name: 'Diminuição', abbr: 'dim', aliases: ['dim', 'diminuição', 'diminuicao', 'diminuições', 'dim inv', 'diminuição invisível', 'diminuicao invisivel'], en: ['dec', 'decrease', 'inv dec', 'invdec'], description: 'Dois pontos fechados juntos: a carreira perde um ponto. A invisível pega só a alça da frente dos dois pontos.', produces: 1, videoQuery: 'diminuição invisível crochê amigurumi' },
  { id: 'ppipoca', name: 'Ponto pipoca', abbr: 'ppipoca', aliases: ['ppipoca', 'ponto pipoca', 'pipoca'], en: ['popcorn', 'pc'], description: 'Vários pontos altos no mesmo ponto, unidos no topo para formar uma bolinha em relevo.', produces: 1, videoQuery: 'ponto pipoca crochê' },
  { id: 'puff', name: 'Ponto puff', abbr: 'puff', aliases: ['ponto puff', 'puff'], en: ['puff', 'puff st'], description: 'Várias laçadas puxadas do mesmo ponto e fechadas juntas: um ponto fofo e arredondado.', produces: 1, videoQuery: 'ponto puff crochê' },
  { id: 'bobble', name: 'Ponto bobble (bolinha)', abbr: 'bobble', aliases: ['bobble', 'ponto bolinha', 'ponto bobble'], en: ['bobble', 'bo'], description: 'Pontos altos incompletos no mesmo ponto, fechados juntos. Parecido com o pipoca, com relevo do avesso.', produces: 1, videoQuery: 'ponto bobble crochê' },
  { id: 'leque', name: 'Ponto leque', abbr: 'leque', aliases: ['leque', 'ponto leque', 'leques'], en: ['shell', 'shell st'], description: 'Grupo de pontos altos no mesmo ponto, abertos como um leque.', videoQuery: 'ponto leque crochê' },
  { id: 'pv', name: 'Ponto V', abbr: 'pV', aliases: ['ponto v', 'pv'], en: ['v-st', 'v st', 'v stitch'], description: '1 ponto alto, 1 correntinha e 1 ponto alto no mesmo ponto, formando um V.', videoQuery: 'ponto v crochê' },
  { id: 'caranguejo', name: 'Ponto caranguejo', abbr: 'caranguejo', aliases: ['ponto caranguejo', 'caranguejo'], en: ['crab st', 'reverse sc', 'rsc'], description: 'Ponto baixo trabalhado da esquerda para a direita. Faz um acabamento em cordão na borda.', videoQuery: 'ponto caranguejo crochê' },
  { id: 'rf', name: 'Ponto relevo pela frente', abbr: 'prf', aliases: ['prf', 'relevo frente', 'ponto relevo frente', 'ponto relevo pela frente'], en: ['fpdc', 'front post dc', 'fp'], description: 'Ponto alto feito em volta da haste do ponto de baixo, entrando pela frente. Cria relevo, como em canelados.', produces: 1, videoQuery: 'ponto relevo crochê frente' },
  { id: 'rt', name: 'Ponto relevo por trás', abbr: 'prt', aliases: ['prt', 'relevo trás', 'relevo tras', 'ponto relevo por trás'], en: ['bpdc', 'back post dc', 'bp'], description: 'Ponto alto em volta da haste do ponto de baixo, entrando por trás.', produces: 1, videoQuery: 'ponto relevo crochê trás' },
  { id: 'af', name: 'Alça da frente', abbr: 'AF', aliases: ['alça da frente', 'alca da frente', 'só na alça da frente', 'laçada da frente'], en: ['flo', 'front loop only'], description: 'Faça o ponto pegando só a alça da frente do ponto de baixo. A alça de trás fica livre, formando uma linha.', videoQuery: 'crochê alça da frente' },
  { id: 'at', name: 'Alça de trás', abbr: 'AT', aliases: ['alça de trás', 'alca de tras', 'só na alça de trás', 'laçada de trás', 'laçada de tras'], en: ['blo', 'back loop only'], description: 'Faça o ponto pegando só a alça de trás. Usado para marcar uma dobra, como a base de um pé.', videoQuery: 'crochê alça de trás' },
  { id: 'arremate', name: 'Arrematar', abbr: 'arrematar', aliases: ['arremate', 'arrematar', 'arremata'], en: ['fasten off', 'fo'], description: 'Corte o fio deixando uma ponta, puxe pela última laçada e esconda a ponta dentro da peça.', videoQuery: 'como arrematar crochê amigurumi' },
  { id: 'marcador', name: 'Marcador de ponto', abbr: 'marcador', aliases: ['marcador', 'marcador de ponto', 'mp'], en: ['sm', 'stitch marker', 'pm'], description: 'Clipe ou fio de outra cor no primeiro ponto da carreira, para saber onde ela começa.', videoQuery: 'marcador de ponto crochê amigurumi' }
];

const strip = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// a sigla de exibição (AF, AT) só vale quando também está entre as grafias: "at" é palavra comum em inglês
const ALIASES: { alias: string; term: GlossaryTerm }[] = GLOSSARY.flatMap(term =>
  [...new Set([...term.aliases, ...term.en].map(strip))].map(alias => ({ alias, term }))
).sort((a, b) => b.alias.length - a.alias.length); // a mais longa primeiro: "dim inv" antes de "dim", "pbx" antes de "pb"

// Sem letra antes nem depois (número pode: "6pb", "pb6"). O texto é comparado sem acento.
const TERM_RE = new RegExp(`(?<![\\p{L}])(${ALIASES.map(a => escape(a.alias).replace(/ /g, '\\s+')).join('|')})(?![\\p{L}])`, 'giu');

export const termById = (id: string): GlossaryTerm | undefined => GLOSSARY.find(t => t.id === id);

export interface TextPiece {
  text: string;
  term?: GlossaryTerm;
}

/** Divide o texto em pedaços, marcando os que são pontos ou siglas do glossário. */
export const splitGlossary = (text: string): TextPiece[] => {
  const plain = strip(text);
  // tirar acento não muda o tamanho do texto só quando cada letra acentuada vira uma letra: confere
  const sameLength = plain.length === text.length;
  const source = sameLength ? plain : text.toLowerCase();
  const pieces: TextPiece[] = [];
  let last = 0;
  for (const m of source.matchAll(TERM_RE)) {
    const start = m.index ?? 0;
    const found = ALIASES.find(a => a.alias === strip(m[1]).replace(/\s+/g, ' '));
    if (!found) continue;
    if (start > last) pieces.push({ text: text.slice(last, start) });
    pieces.push({ text: text.slice(start, start + m[1].length), term: found.term });
    last = start + m[1].length;
  }
  if (last < text.length) pieces.push({ text: text.slice(last) });
  return pieces;
};

/** Pontos e siglas diferentes que aparecem no texto, na ordem em que aparecem. */
export const termsIn = (text: string): GlossaryTerm[] => {
  const seen = new Map<string, GlossaryTerm>();
  splitGlossary(text).forEach(p => p.term && !seen.has(p.term.id) && seen.set(p.term.id, p.term));
  return [...seen.values()];
};

/** Texto para ler em voz alta: siglas por extenso, "(…) x6" como "repetir 6 vezes", "(18)" como "total de 18 pontos". */
export const speakable = (text: string): string =>
  splitGlossary(text)
    .map(p => (p.term ? p.term.name.toLowerCase() : p.text))
    .join('')
    .replace(/[([]\s*(\d+)\s*(?:pts?|pontos?)?\s*[)\]]\s*\.?\s*$/i, '. Total de $1 pontos')
    .replace(/[)\]]\s*(?:x|×)\s*(\d+)/gi, ', repetir $1 vezes')
    .replace(/(?<![\p{L}\d])(?:x|×)\s*(\d+)/giu, ' $1 vezes')
    .replace(/(\d+)\s*(?:x|×)(?![\p{L}\d])/giu, '$1 vezes')
    .replace(/[([*\]]/g, ' ')
    .replace(/\s+([,.])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

/** Link do vídeo: o que você escolheu para o ponto, ou uma busca no YouTube. */
export const videoUrl = (term: GlossaryTerm, custom?: Record<string, string>): string =>
  custom?.[term.id]?.trim() || `https://www.youtube.com/results?search_query=${encodeURIComponent(term.videoQuery)}`;

/** Id do vídeo quando o link é do YouTube (para mostrar o vídeo dentro do app). */
export const youtubeId = (url?: string): string | null => {
  if (!url) return null;
  const m = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})/);
  return m ? m[1] : null;
};
