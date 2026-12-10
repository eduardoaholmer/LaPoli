import type { ColorVariant, MaterialGroup, Reservation } from './materials';
import type { Order, Product, Purchase, Settings } from '../types';
import type { Transaction } from '../types/financial';
import type { GlossaryTerm } from './glossary';
import { calculateProductCost, calculateSuggestedPrice, formatCurrency, formatDate } from './index';
import { calculateCashFlow, calculatePeriodResult, forecastEntries } from './finance';
import { greetingFor, inRange, periodRange, type PeriodRange } from './period';
import { ORDER_PHASES, daysUntilDeadline, isOpenOrder, orderPending, paymentParts, phaseOf, relDays } from './orders';
import {
  buildShoppingList,
  formatQuantity,
  formatUnitCost,
  groupMaterials,
  lowVariants,
  needsRestock,
  piecesPossible,
  pluralize,
  reservedByOrders,
  unitShort
} from './materials';
import { marginState } from './pricing';
import { GLOSSARY } from './glossary';
import { parsePattern, stepTitle } from './pattern';
import { YARN_COLORS } from './colors';
import { HELP, type AnswerLink, type HelpEntry } from './consultantHelp';

/**
 * Consultor do LaPoli: responde perguntas em português sobre os dados (pedidos, dinheiro, estoque,
 * produtos) e sobre como usar o app. Roda no aparelho, sem internet e sem inteligência artificial:
 * reconhece o assunto pelas palavras da pergunta e responde com os mesmos cálculos das telas.
 */

export type { AnswerLink } from './consultantHelp';

export interface ConsultData {
  products: Product[];
  purchases: Purchase[];
  orders: Order[];
  transactions: Transaction[];
  settings: Settings;
}

export interface Answer {
  topic: string; // assunto reconhecido (para testes e para saber o que foi entendido)
  text: string;
  items?: string[];
  note?: string;
  links?: AnswerLink[];
  followUps?: string[]; // perguntas que fazem sentido em seguida
}

/** Perguntas para começar (os botões da tela). */
export const SUGGESTIONS = [
  'Como estão as coisas?',
  'Quais pedidos estão atrasados?',
  'O que tenho para entregar esta semana?',
  'Quanto tenho a receber?',
  'Qual foi meu lucro este mês?',
  'O que preciso comprar?',
  'Quais produtos estão no prejuízo?',
  'Onde parei no crochê?',
  'Como faço backup?',
  'Como cancelo um pedido?'
];

// ---------- Texto ----------

/** Minúsculas, sem acento e sem pontuação: "Quanto é o lucro?" → "quanto e o lucro". */
export const normalize = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const brl = (n: number): string => formatCurrency(n);
const pct = (n: number): string => `${Math.round(n)}%`;
const cap = (s: string): string => (s ? s[0].toUpperCase() + s.slice(1) : s);
const count = (n: number, one: string, many: string): string => `${n.toLocaleString('pt-BR')} ${n === 1 ? one : many}`;
const hoursText = (h: number): string => `${h.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h`;
const cut = (list: string[], max = 8): string[] => (list.length > max ? [...list.slice(0, max), `e mais ${list.length - max}`] : list);
const stem = (w: string): string => (w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w);
const phraseIn = (q: string, phrase: string): boolean => !!phrase && ` ${q} `.includes(` ${phrase} `);

// ---------- Período ----------

interface Period {
  range: PeriodRange;
  phrase: string; // "neste mês", "em novembro", "hoje"
}

const MONTHS = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MONTH_NAMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const custom = (now: Date, start: Date, end: Date, label: string): PeriodRange => ({ ...periodRange('custom', now, { start, end }), label });

const allTime = (now: Date): Period => ({ range: custom(now, new Date(2000, 0, 1), now, 'Desde o começo'), phrase: 'desde o começo' });

/** O período citado na pergunta ("este mês", "em novembro", "ontem"). Null quando não cita nenhum. */
export const parsePeriod = (q: string, now: Date = new Date()): Period | null => {
  const year = now.getFullYear();
  if (/\bhoje\b/.test(q)) return { range: periodRange('today', now), phrase: 'hoje' };
  if (/\bontem\b/.test(q)) {
    const d = new Date(year, now.getMonth(), now.getDate() - 1);
    return { range: custom(now, d, d, 'Ontem'), phrase: 'ontem' };
  }
  if (/\b(mes passado|ultimo mes|mes anterior)\b/.test(q)) {
    const range = periodRange('lastMonth', now);
    return { range, phrase: `em ${MONTH_NAMES[range.start.getMonth()]}` };
  }
  if (/\b(ano passado|ano anterior)\b/.test(q)) {
    return { range: custom(now, new Date(year - 1, 0, 1), new Date(year - 1, 11, 31), String(year - 1)), phrase: `em ${year - 1}` };
  }
  const month = q.match(new RegExp(`\\b(${MONTHS.join('|')})\\b(?:\\s+(?:de\\s+)?(\\d{4}))?`));
  if (month) {
    const m = MONTHS.indexOf(month[1]);
    let y = month[2] ? Number(month[2]) : year;
    if (!month[2] && m > now.getMonth()) y -= 1; // "em novembro" em março: o novembro que passou
    const label = `${MONTH_NAMES[m]}${y !== year ? ` de ${y}` : ''}`;
    return { range: custom(now, new Date(y, m, 1), new Date(y, m + 1, 0), cap(label)), phrase: `em ${label}` };
  }
  if (/\b(semana|7 dias|sete dias)\b/.test(q)) return { range: periodRange('week', now), phrase: 'nos últimos 7 dias' };
  const y = q.match(/\b(20\d\d)\b/);
  if (y) {
    const n = Number(y[1]);
    return { range: custom(now, new Date(n, 0, 1), new Date(n, 11, 31), y[1]), phrase: `em ${n}` };
  }
  if (/\b(ano|anual)\b/.test(q)) return { range: periodRange('year', now), phrase: `em ${year}` };
  if (/\b(mes|mensal)\b/.test(q)) return { range: periodRange('month', now), phrase: 'neste mês' };
  if (/\b(sempre|desde o (inicio|comeco)|todos os tempos|no total|ate hoje)\b/.test(q)) return allTime(now);
  return null;
};

const thisMonth = (now: Date): Period => ({ range: periodRange('month', now), phrase: 'neste mês' });

/** Para o que vem pela frente (prazos e contas): até quando olhar. */
interface Horizon {
  days: number;
  phrase: string;
}

const horizon = (q: string, now: Date): Horizon | null => {
  const until = (d: Date) => Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000);
  if (/\bhoje\b/.test(q)) return { days: 0, phrase: 'para hoje' };
  if (/\bamanha\b/.test(q)) return { days: 1, phrase: 'até amanhã' };
  if (/\bproximo mes\b/.test(q)) return { days: until(new Date(now.getFullYear(), now.getMonth() + 2, 0)), phrase: 'até o fim do mês que vem' };
  if (/\b(semana|7 dias|sete dias)\b/.test(q)) return { days: 7, phrase: 'nos próximos 7 dias' };
  if (/\b(15|quinze) dias\b/.test(q)) return { days: 15, phrase: 'nos próximos 15 dias' };
  if (/\bmes\b/.test(q)) return { days: until(new Date(now.getFullYear(), now.getMonth() + 1, 0)), phrase: 'até o fim do mês' };
  return null;
};

// ---------- Quem e o quê a pergunta cita (cliente, produto, material) ----------

const STOP = new Set(
  ('a o as os um uma uns umas de da do das dos e em no na nos nas num numa com sem por para pra pro pras pros que qual quais quem como onde quando ' +
    'quanto quanta quantos quantas eu me mim meu minha meus minhas voce seu sua tenho tem temos ter ja ainda mais menos muito pouco esse essa este esta ' +
    'isso isto aquele aquela ate ao aos se nao sim ou mas tambem so sobre entre hoje ontem amanha dia dias semana mes ano anos agora vez ela ele elas eles ' +
    'foi vai vou estou esta estao tava ta ser sera seria fazer faco feito posso consigo pode da dar dei deu tudo todo toda todos todas cada algum alguma')
    .split(' ')
);
const DOMAIN = new Set(
  ('pedido encomenda produto peca material estoque fio linha compra comprar comprei lista cliente lucro margem preco custo custa vale valor receita ' +
    'venda vendi vendeu vende vendido faturamento caixa saldo dinheiro conta despesa gasto gastei entrada saida prazo entrega entregar atrasado atrasada ' +
    'pagar receber pago paga pagou deve devo falta faltando sobra sobrou resta cor total resumo melhor vendido tempo hora quanto unidade quantidade cobrar ' +
    'cobro deixa deixar sai ficou fica fiz modo croche carreira parei')
    .split(' ')
);

const tokens = (s: string): string[] =>
  normalize(s)
    .split(' ')
    .filter(w => (w.length >= 3 || /^\d+$/.test(w)) && !STOP.has(w))
    .map(stem)
    .filter(w => !DOMAIN.has(w));

/**
 * Pontua cada item pelas palavras do nome que aparecem na pergunta; palavra rara vale mais
 * ("coelho" acha um produto; "amigurumi" está em vários). Número só conta junto com um nome
 * ("barbante 6"). Devolve os empatados no topo.
 */
const bestMatches = <T>(q: string, items: T[], nameOf: (t: T) => string): { items: T[]; score: number } => {
  const words = new Set(q.split(' ').map(stem));
  const lists = items.map(i => [...new Set(tokens(nameOf(i)))]);
  const df = new Map<string, number>();
  lists.forEach(l => l.forEach(w => df.set(w, (df.get(w) ?? 0) + 1)));
  const scored = items
    .map((item, i) => {
      const named = lists[i].filter(w => !/^\d+$/.test(w) && words.has(w));
      let score = named.reduce((s, w) => s + 1 + 1 / (df.get(w) ?? 1), 0);
      if (named.length) score += lists[i].filter(w => /^\d+$/.test(w) && words.has(w)).length;
      if (phraseIn(q, normalize(nameOf(item)))) score += 3;
      return { item, score };
    })
    .filter(s => s.score >= 1);
  if (!scored.length) return { items: [], score: 0 };
  const best = Math.max(...scored.map(s => s.score));
  return { items: scored.filter(s => s.score >= best - 1e-9).map(s => s.item), score: best };
};

interface ClientRef {
  key: string;
  name: string;
}

const clientKey = (name: string): string => normalize(name);

interface MaterialMatch {
  groups: MaterialGroup[];
  colors: Map<string, ColorVariant[]>; // cor pedida, por material
  score: number;
  askedColors: string[]; // cores da paleta citadas na pergunta
}

const COLOR_WORDS = YARN_COLORS.map(c => normalize(c.name));
const TYPE_WORDS: Record<string, string> = { fio: 'fio', fios: 'fio', linha: 'linha', linhas: 'linha', enchimento: 'enchimento', olhos: 'olhos', olho: 'olhos', botao: 'botão', botoes: 'botão', argola: 'argola', argolas: 'argola', embalagem: 'embalagem', embalagens: 'embalagem' };

const matchMaterials = (q: string, groups: MaterialGroup[]): MaterialMatch => {
  const words = q.split(' ');
  const askedColors = COLOR_WORDS.filter(c => phraseIn(q, c));
  const types = new Set(words.map(w => TYPE_WORDS[w]).filter(Boolean));
  const byName = bestMatches(q, groups, g => `${g.baseName} ${g.brand ?? ''}`);
  const colorsOf = (g: MaterialGroup): ColorVariant[] =>
    g.variants.filter(v => {
      const n = normalize(v.name);
      return v.key && (phraseIn(q, n) || (n.split(' ')[0].length >= 4 && phraseIn(q, n.split(' ')[0])));
    });
  // pelo nome; senão pela cor (com o tipo, se citado: "fio amarelo"); senão só o tipo ("quanto tenho de fio")
  let found = byName.items;
  let score = byName.score;
  if (!found.length) {
    const withColor = groups.filter(g => colorsOf(g).length && (!types.size || types.has(g.type)));
    if (withColor.length) {
      found = withColor;
      score = 1;
    } else if (types.size) {
      found = groups.filter(g => types.has(g.type));
      score = 0.5;
    }
  }
  const colors = new Map<string, ColorVariant[]>();
  found.forEach(g => {
    const c = colorsOf(g);
    if (c.length) colors.set(g.key, c);
  });
  // pediu uma cor: fica só com os materiais que têm essa cor, se algum tiver
  if (colors.size && found.some(g => !colors.has(g.key)) && found.length > 1) found = found.filter(g => colors.has(g.key));
  return { groups: found, colors, score: found.length ? score : 0, askedColors };
};

// ---------- Contexto da pergunta ----------

interface Ctx {
  q: string;
  data: ConsultData;
  now: Date;
  period: Period | null;
  groups: () => MaterialGroup[];
  reserved: () => Map<string, Reservation>;
  clients: () => ClientRef[];
  products: () => { items: Product[]; score: number };
  materials: () => MaterialMatch;
}

const lazy = <T>(fn: () => T): (() => T) => {
  let done = false;
  let value: T;
  return () => {
    if (!done) {
      value = fn();
      done = true;
    }
    return value;
  };
};

const context = (q: string, data: ConsultData, now: Date): Ctx => {
  const groups = lazy(() => groupMaterials(data.purchases));
  return {
    q,
    data,
    now,
    period: parsePeriod(q, now),
    groups,
    reserved: lazy(() => reservedByOrders(data.products, data.orders)),
    clients: lazy(() => {
      const byKey = new Map<string, string>();
      data.orders.forEach(o => {
        const name = o.clientName?.trim();
        if (name && !byKey.has(clientKey(name))) byKey.set(clientKey(name), name);
      });
      const refs = [...byKey].map(([key, name]) => ({ key, name }));
      return bestMatches(q, refs, r => r.name).items;
    }),
    products: lazy(() => {
      const m = bestMatches(q, data.products, p => p.name);
      // empate entre um ativo e um inativo: fica o ativo
      const active = m.items.filter(p => p.active);
      return { items: active.length ? active : m.items, score: m.score };
    }),
    materials: lazy(() => matchMaterials(q, groups()))
  };
};

type Intent = (c: Ctx) => Answer | null;

// ---------- Pedaços de resposta ----------

const orderLine = (o: Order): string => `${o.clientName} · ${o.product}${o.quantity > 1 ? ` (${o.quantity} peças)` : ''}`;

const dueText = (o: Order, now: Date): string => {
  const d = daysUntilDeadline(o, now);
  if (d < 0) return `atrasado ${count(-d, 'dia', 'dias')}`;
  if (d === 0) return 'entrega hoje';
  if (d === 1) return 'entrega amanhã';
  return `entrega em ${d} dias (${formatDate(o.deadline)})`;
};

const pendingPart = (o: Order): string => {
  const p = paymentParts(o);
  if (!p.signalPaid && !p.balancePaid) return 'sinal e saldo';
  return !p.signalPaid ? 'sinal' : 'saldo';
};

const byDeadline = (a: Order, b: Order): number => new Date(a.deadline).getTime() - new Date(b.deadline).getTime();

const openOrders = (c: Ctx): Order[] => c.data.orders.filter(isOpenOrder);

const PHASE_TEXT: Record<string, string> = { orcamento: 'em orçamento', producao: 'em produção', entrega: 'prontos para entregar' };

const phaseSummary = (open: Order[]): string =>
  ORDER_PHASES.map(p => `${open.filter(o => p.statuses.includes(o.status)).length} ${PHASE_TEXT[p.id]}`).join(', ');

const crochetSpot = (product: Product | undefined, p: NonNullable<Order['progress']>): string => {
  const steps = parsePattern(product?.pattern ?? '').steps;
  if (!steps.length) return 'sem receita no produto';
  if (p.step >= steps.length) return 'receita terminada';
  return `${stepTitle(steps[p.step])}, passo ${p.step + 1} de ${steps.length}`;
};

const qtyOf = (n: number, g: Pick<MaterialGroup, 'unit' | 'packageName' | 'packageSize'>): string => formatQuantity(n, g.unit, g.packageName, g.packageSize);

// ---------- Assuntos sobre os dados ----------

const greeting: Intent = c => {
  if (!/^(oi|ola|opa|e ai|eai|bom dia|boa tarde|boa noite|hey)\b/.test(c.q) || c.q.split(' ').length > 4) return null;
  const o = overview(c, true) as Answer;
  return { ...o, topic: 'greeting', text: `${greetingFor(c.now)}! ${o.text}` };
};

const overview = (c: Ctx, force = false): Answer | null => {
  if (!force && !/\b(resumo|resumir|visao geral|panorama|situacao|novidade|novidades|como (estou|esta|estao|vai|vao|anda|andam|ta|tao|estamos)|o que tenho|meu dia|tudo bem|status geral|geral)\b/.test(c.q)) return null;
  const open = openOrders(c);
  const late = open.filter(o => daysUntilDeadline(o, c.now) < 0);
  const soon = open.filter(o => {
    const d = daysUntilDeadline(o, c.now);
    return d >= 0 && d <= 7;
  });
  const receivable = c.data.orders.reduce((s, o) => s + orderPending(o), 0);
  const month = periodRange('month', c.now);
  const result = calculatePeriodResult(c.data.orders, c.data.products, c.data.purchases, c.data.transactions, c.data.settings, month);
  const cash = calculateCashFlow(c.data.transactions, c.data.settings, month);
  const low = c.groups().filter(needsRestock);
  const items = [
    open.length ? `Por etapa: ${phaseSummary(open)}` : '',
    late.length ? `${count(late.length, 'pedido atrasado', 'pedidos atrasados')}: ${late.map(o => o.clientName).join(', ')}` : '',
    soon.length ? `${count(soon.length, 'entrega', 'entregas')} nos próximos 7 dias` : 'Nenhuma entrega nos próximos 7 dias',
    receivable > 0.005 ? `A receber de clientes: ${brl(receivable)}` : '',
    `Lucro do mês até agora: ${brl(result.profit)} (${count(result.deliveredCount, 'pedido entregue', 'pedidos entregues')})`,
    `Saldo em caixa: ${brl(cash.balance)}`,
    low.length ? `${count(low.length, 'material abaixo', 'materiais abaixo')} do mínimo` : 'Estoque acima do mínimo'
  ].filter(Boolean);
  return {
    topic: 'overview',
    text: open.length ? `Você tem ${count(open.length, 'pedido', 'pedidos')} em andamento.` : 'Nenhum pedido em andamento.',
    items,
    links: [{ label: 'Pedidos', to: '/orders' }, { label: 'Financeiro', to: '/financeiro' }, ...(low.length ? [{ label: 'Lista de compras', to: '/stock?tab=compras' }] : [])],
    followUps: late.length ? ['Quais pedidos estão atrasados?', 'Quanto tenho a receber?'] : ['O que tenho para entregar esta semana?', 'Quanto tenho a receber?']
  };
};

const thanks: Intent = c =>
  /^(obrigad|valeu|brigad|obg|vlw|muito obrigad)/.test(c.q) ? { topic: 'thanks', text: 'De nada! Se precisar, é só perguntar.' } : null;

const progress: Intent = c => {
  if (!/\b(parei|paramos|onde estou na receita|em que carreira|qual carreira|que carreira|ultima carreira)\b/.test(c.q)) return null;
  type Spot = { kind: 'pedido' | 'produto'; id: string; name: string; p: NonNullable<Order['progress']>; product?: Product; pieces: number; client?: string };
  const spots: Spot[] = [
    ...c.data.orders
      .filter(o => isOpenOrder(o) && o.progress)
      .map(o => ({ kind: 'pedido' as const, id: o.id, name: `${o.product} (pedido de ${o.clientName})`, p: o.progress!, product: c.data.products.find(p => p.id === o.productId), pieces: o.quantity, client: clientKey(o.clientName) })),
    ...c.data.products.filter(p => p.progress).map(p => ({ kind: 'produto' as const, id: p.id, name: p.name, p: p.progress!, product: p, pieces: 1 }))
  ].sort((a, b) => new Date(b.p.updatedAt).getTime() - new Date(a.p.updatedAt).getTime());
  const clients = c.clients().map(r => r.key);
  const prods = c.products().items.map(p => p.id);
  const filtered = spots.filter(s => (s.client && clients.includes(s.client)) || (s.product && prods.includes(s.product.id)));
  const list = filtered.length ? filtered : spots;
  if (!list.length) {
    return {
      topic: 'progress',
      text: 'Nenhuma peça em andamento no modo crochê.',
      note: 'Abra um produto com receita › Modo crochê: o app guarda onde você parou.',
      links: [{ label: 'Crochê', to: '/croche' }]
    };
  }
  const where = (s: Spot) =>
    `${crochetSpot(s.product, s.p)}${s.pieces > 1 ? `, peça ${s.p.piece ?? 1} de ${s.pieces}` : ''}${s.p.count ? `, contador em ${s.p.count}` : ''}`;
  const [first, ...rest] = list;
  return {
    topic: 'progress',
    text: `Em ${first.name}, você parou em ${where(first)}.`,
    items: rest.slice(0, 4).map(s => `${s.name}: ${where(s)}`),
    links: [{ label: 'Continuar de onde parei', to: `/croche/${first.kind}/${first.id}` }]
  };
};

const settingsValues: Intent = c => {
  if (!/\b(valor da (minha )?hora|minha hora|quanto (vale|cobro|e) (a )?minha hora|meta de (margem|lucro)|minha meta|sinal padrao|percentual (padrao )?do sinal|horas (de croche )?por dia|saldo inicial)\b/.test(c.q)) return null;
  const s = c.data.settings;
  return {
    topic: 'settings',
    text: `O valor da sua hora de trabalho é ${brl(s.hourlyRate)} e a meta de margem é ${pct(s.desiredProfitMargin)}.`,
    items: [
      `Sinal padrão: ${pct(s.defaultSignalPercent)} do pedido`,
      `Horas de crochê por dia: ${hoursText(s.hoursPerDay ?? 3)}`,
      `Saldo inicial em caixa: ${brl(s.openingCash ?? 0)}`
    ],
    note: 'Para mudar: Configurações › Valores padrão.',
    links: [{ label: 'Configurações', to: '/settings' }]
  };
};

const RECEIVABLE = /\b(a receber|pra receber|para receber|me deve|me devem|devendo|deve pra mim|falta receber|faltam receber|saldo pendente|valores pendentes|quem deve|quem nao pagou|nao me pagou|nao pagaram|ainda nao pagou|(preciso|tenho que|devo) cobrar|quem cobrar)\b/;

const receivable: Intent = c => {
  if (!RECEIVABLE.test(c.q)) return null;
  const clients = c.clients();
  if (!clients.length && c.products().items.length && /\bcobr/.test(c.q)) return null; // "quanto devo cobrar pelo urso": é preço
  const keys = clients.map(r => r.key);
  let rows = c.data.orders.map(o => ({ o, pending: orderPending(o) })).filter(r => r.pending > 0.005);
  if (clients.length) rows = rows.filter(r => keys.includes(clientKey(r.o.clientName)));
  rows.sort((a, b) => byDeadline(a.o, b.o));
  const manual = clients.length ? [] : forecastEntries(c.data.transactions, 'receita', c.now).filter(e => e.transaction.origin === 'manual');
  const total = rows.reduce((s, r) => s + r.pending, 0) + manual.reduce((s, e) => s + e.transaction.amount, 0);
  const who = clients.map(r => r.name).join(' e ');
  const links: AnswerLink[] = rows.length === 1 ? [{ label: 'Abrir pedido', to: `/orders/${rows[0].o.id}` }] : [];
  links.push({ label: 'A pagar e a receber', to: '/financeiro/contas' });
  if (total < 0.005) {
    return { topic: 'receivable', text: clients.length ? `${who} não tem nada em aberto.` : 'Nada a receber: todos os pedidos estão pagos.', links };
  }
  const delivered = rows.filter(r => r.o.status === 'Entregue').length;
  return {
    topic: 'receivable',
    text: clients.length === 1 ? `${who} deve ${brl(total)}.` : `Você tem ${brl(total)} a receber${rows.length ? ` de ${count(rows.length, 'pedido', 'pedidos')}` : ''}.`,
    items: cut([
      ...rows.map(r => `${orderLine(r.o)}: ${brl(r.pending)} (${pendingPart(r.o)}) · ${r.o.status === 'Entregue' ? 'já entregue' : dueText(r.o, c.now)}`),
      ...manual.map(e => `${e.transaction.description}: ${brl(e.transaction.amount)} · ${e.late ? 'venceu' : 'vence'} ${formatDate(e.transaction.date)}`)
    ]),
    note: delivered ? `${count(delivered, 'pedido já foi entregue e ainda não foi pago', 'pedidos já foram entregues e ainda não foram pagos')}.` : undefined,
    links,
    followUps: ['Quanto tenho para pagar?', 'Qual o saldo do caixa?']
  };
};

const payable: Intent = c => {
  const vence = /\bvenc/.test(c.q) && !/\b(pedido|encomenda|entreg|cliente)/.test(c.q);
  if (!vence && !/\b(a pagar|pra pagar|para pagar|tenho que pagar|preciso pagar|devo(?! cobrar)|contas|boletos?|faturas?|parcelas?)\b/.test(c.q)) return null;
  const h = horizon(c.q, c.now);
  const today = new Date(c.now.getFullYear(), c.now.getMonth(), c.now.getDate()).getTime();
  let list = forecastEntries(c.data.transactions, 'despesa', c.now);
  if (h) list = list.filter(e => e.late || (new Date(e.transaction.date).getTime() - today) / 86400000 <= h.days + 0.5);
  const total = list.reduce((s, e) => s + e.transaction.amount, 0);
  const late = list.filter(e => e.late);
  const lateTotal = late.reduce((s, e) => s + e.transaction.amount, 0);
  const links = [{ label: 'A pagar e a receber', to: '/financeiro/contas' }];
  if (!list.length) return { topic: 'payable', text: `Nada a pagar${h ? ` ${h.phrase}` : ''}.`, links };
  return {
    topic: 'payable',
    text: `Você tem ${brl(total)} a pagar${h ? ` ${h.phrase}` : ''}${late.length ? `; ${brl(lateTotal)} já ${late.length === 1 ? 'venceu' : 'venceram'}` : ''}.`,
    items: cut(
      list.map(e => {
        const t = e.transaction;
        const parcel = t.totalInstallments && t.totalInstallments > 1 ? ` (${t.installmentNumber}/${t.totalInstallments})` : '';
        return `${t.description}${parcel}: ${brl(t.amount)} · ${e.late ? 'venceu' : 'vence'} ${formatDate(t.date)}`;
      })
    ),
    links,
    followUps: ['Quanto tenho a receber?', 'Qual o saldo do caixa?']
  };
};

const shopping: Intent = c => {
  if (!/\b(comprar|lista de compras?|preciso repor|repor|reposicao|falta material|faltando material|faltam materiais|material faltando|o que falta)\b/.test(c.q)) return null;
  const list = buildShoppingList(c.groups(), c.data.products, c.data.orders);
  const links = [{ label: 'Lista de compras', to: '/stock?tab=compras' }];
  if (!list.length) return { topic: 'shopping', text: 'Nada para comprar agora: o estoque cobre os pedidos confirmados e está acima do mínimo.', links };
  const total = list.reduce((s, i) => s + i.estimatedCost, 0);
  return {
    topic: 'shopping',
    text: `${count(list.length, 'item', 'itens')} na lista de compras, cerca de ${brl(total)}.`,
    items: cut(
      list.map(i => {
        const name = `${i.group.name}${i.variant ? ` ${i.variant.name}` : ''}`;
        const amount = i.packages
          ? `${i.packages} ${pluralize(i.group.packageName ?? 'embalagem', i.packages)} (${formatQuantity(i.buyQuantity, i.group.unit)})`
          : formatQuantity(i.buyQuantity, i.group.unit);
        const why = i.reason === 'orders' ? `para ${count(i.orderIds.length, 'pedido', 'pedidos')}` : 'abaixo do mínimo';
        return `${name}: ${amount} · cerca de ${brl(i.estimatedCost)} · ${why}`;
      }),
      10
    ),
    note: 'Para fios, a lista prefere o mesmo lote.',
    links
  };
};

const productCosts = (c: Ctx) =>
  c.data.products
    .filter(p => p.active && p.usualPrice > 0)
    .map(p => ({ p, cost: calculateProductCost(p, c.data.settings, c.data.purchases), hours: p.actualTime || p.estimatedTime || 0 }));

const lossProducts: Intent = c => {
  if (!/\b(prejuizo|abaixo da meta|margem baixa|no vermelho|perdendo dinheiro|cobrando pouco|cobrando barato|barato demais|preco baixo|precos baixos|reajust|aumentar (o |os )?preco|subir (o |os )?preco|precos? errad)/.test(c.q)) return null;
  const goal = c.data.settings.desiredProfitMargin;
  const rows = productCosts(c).map(r => ({ ...r, state: marginState(r.cost, goal) }));
  const loss = rows.filter(r => r.state === 'loss').sort((a, b) => a.cost.profit - b.cost.profit);
  const low = rows.filter(r => r.state === 'low').sort((a, b) => a.cost.profitMargin - b.cost.profitMargin);
  const links = [{ label: 'Produtos', to: '/products' }];
  if (!loss.length && !low.length) {
    return { topic: 'loss', text: `Todos os ${count(rows.length, 'produto', 'produtos')} com preço estão dentro da meta de ${pct(goal)} de margem.`, links };
  }
  const parts = [loss.length ? `${count(loss.length, 'produto', 'produtos')} no prejuízo` : 'Nenhum produto no prejuízo', low.length ? `${low.length} abaixo da meta de ${pct(goal)} de margem` : ''];
  return {
    topic: 'loss',
    text: `${parts.filter(Boolean).join(' e ')}.`,
    items: cut(
      [...loss, ...low].map(
        r => `${r.p.name}: cobra ${brl(r.p.usualPrice)}, custa ${brl(r.cost.totalCost)} (margem ${pct(r.cost.profitMargin)}) · para a meta: ${brl(calculateSuggestedPrice(r.cost.totalCost, goal))}`
      )
    ),
    note: 'O custo já inclui as suas horas pelo valor da hora das Configurações.',
    links: [...loss, ...low].length === 1 ? [{ label: 'Abrir produto', to: `/products/${[...loss, ...low][0].p.id}` }, ...links] : links
  };
};

const deliveredIn = (c: Ctx, period: Period): Order[] =>
  c.data.orders.filter(o => o.status === 'Entregue' && inRange(o.deliveryDate ?? o.date, period.range));

const bestProducts: Intent = c => {
  if (!/\b(mais vendid|vende mais|vendeu mais|vendo mais|mais vendo|campea|campeo|melhor(es)? produto|produtos? (que )?mais|mais lucrativ|da mais lucro|dao mais lucro|rende mais|rendem mais|mais saida|mais procurad|mais pedid)/.test(c.q)) return null;
  const links = [{ label: 'Produtos', to: '/products' }];
  if (/lucr|rend/.test(c.q)) {
    const rows = productCosts(c)
      .sort((a, b) => b.cost.profit - a.cost.profit)
      .slice(0, 5);
    if (!rows.length) return { topic: 'best', text: 'Nenhum produto ativo com preço definido.', links };
    return {
      topic: 'best',
      text: 'Os produtos que dão mais lucro por peça:',
      items: rows.map(
        r => `${r.p.name}: lucro de ${brl(r.cost.profit)} (margem ${pct(r.cost.profitMargin)})${r.hours > 0 ? ` · ${brl((r.cost.profit + r.cost.laborCost) / r.hours)} por hora para você` : ''}`
      ),
      note: 'O lucro já desconta as suas horas. “Por hora para você” soma o lucro e o valor das horas.',
      links
    };
  }
  const period = c.period ?? allTime(c.now);
  const sold = new Map<string, { name: string; qty: number; revenue: number }>();
  deliveredIn(c, period).forEach(o => {
    const key = normalize(o.product);
    const cur = sold.get(key) ?? { name: o.product, qty: 0, revenue: 0 };
    sold.set(key, { ...cur, qty: cur.qty + (o.quantity || 1), revenue: cur.revenue + o.agreedPrice });
  });
  const ranked = [...sold.values()].sort((a, b) => b.qty - a.qty || b.revenue - a.revenue).slice(0, 5);
  if (!ranked.length) return { topic: 'best', text: `Nenhum pedido entregue ${period.phrase}.`, links };
  return {
    topic: 'best',
    text: `Os mais vendidos ${period.phrase}:`,
    items: ranked.map(r => `${r.name}: ${count(r.qty, 'peça', 'peças')} · ${brl(r.revenue)}`),
    links,
    followUps: ['Quais produtos dão mais lucro?']
  };
};

const topClients: Intent = c => {
  if (!/\b(melhor(es)? clientes?|clientes? que mais|quem mais compra|quem compra mais|quem mais comprou|maiores clientes|clientes fieis|cliente fiel|quant[oa]s clientes|minhas clientes|meus clientes)\b/.test(c.q)) return null;
  const period = c.period ?? allTime(c.now);
  const all = new Set(c.data.orders.filter(o => o.status !== 'Cancelado').map(o => clientKey(o.clientName)));
  const map = new Map<string, { name: string; orders: number; revenue: number }>();
  deliveredIn(c, period).forEach(o => {
    const key = clientKey(o.clientName);
    const cur = map.get(key) ?? { name: o.clientName.trim(), orders: 0, revenue: 0 };
    map.set(key, { ...cur, orders: cur.orders + 1, revenue: cur.revenue + o.agreedPrice });
  });
  const ranked = [...map.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5);
  return {
    topic: 'clients',
    text: `Você tem ${count(all.size, 'cliente', 'clientes')} com pedidos.${ranked.length ? ` Quem mais comprou ${period.phrase}:` : ''}`,
    items: ranked.map(r => `${r.name}: ${brl(r.revenue)} em ${count(r.orders, 'pedido entregue', 'pedidos entregues')}`),
    links: [{ label: 'Pedidos', to: '/orders' }],
    followUps: ranked[0] ? [`Como estão os pedidos de ${ranked[0].name.split(' ')[0]}?`] : undefined
  };
};

const pieces: Intent = c => {
  if (!/\b(quant[oa]s? (pecas?|unidades?)|da (pra|para) fazer|consigo fazer|posso fazer|da (pra|para) produzir|consigo produzir|rende quant[oa]s?|com o (que tenho|estoque))\b/.test(c.q)) return null;
  if (/\b(vend|entreg|fiz\b|fizemos|produzi\b)/.test(c.q)) return null; // "quantas peças vendi" é sobre vendas
  const groups = c.groups();
  const reserved = c.reserved();
  const note = 'Estoque livre = o que tem menos o reservado para pedidos confirmados.';
  const prods = c.products().items;
  if (prods.length) {
    const rows = prods.slice(0, 4).map(p => ({ p, r: piecesPossible(p, groups, reserved) }));
    if (rows.length === 1) {
      const { p, r } = rows[0];
      return {
        topic: 'pieces',
        text: r ? `Dá para fazer ${count(r.count, 'peça', 'peças')} de ${p.name} com o estoque livre.` : `${p.name} não tem materiais cadastrados.`,
        note: r?.limiting ? `O que limita: ${r.limiting}. ${note}` : note,
        links: [{ label: 'Abrir produto', to: `/products/${p.id}` }]
      };
    }
    return {
      topic: 'pieces',
      text: 'Com o estoque livre dá para fazer:',
      items: rows.map(({ p, r }) => (r ? `${p.name}: ${count(r.count, 'peça', 'peças')}${r.limiting ? ` · o que limita: ${r.limiting}` : ''}` : `${p.name}: sem materiais cadastrados`)),
      note
    };
  }
  const rows = c.data.products
    .filter(p => p.active)
    .map(p => ({ p, r: piecesPossible(p, groups, reserved) }))
    .filter(x => x.r && x.r.count > 0)
    .sort((a, b) => (b.r?.count ?? 0) - (a.r?.count ?? 0));
  return {
    topic: 'pieces',
    text: rows.length ? 'Com o estoque livre de hoje dá para fazer:' : 'Com o estoque livre de hoje não dá para fazer nenhum produto inteiro.',
    items: cut(rows.map(x => `${x.p.name}: ${count(x.r?.count ?? 0, 'peça', 'peças')}`)),
    note,
    links: [{ label: 'Sobras', to: '/stock?tab=sobras' }]
  };
};

const ORDER_WORDS = /\b(pedido|pedidos|encomenda|encomendas|cliente|entrega|entregar|prazo|comprou|compra|deve|pagou|pago|status|andamento|situacao|pronto|pronta|cade|quando|como (esta|vai|anda))\b/;

const orderSummary = (o: Order, c: Ctx): string => {
  const parts = [`${o.product}${o.quantity > 1 ? ` (${o.quantity} peças)` : ''}`, o.status];
  if (isOpenOrder(o)) parts.push(dueText(o, c.now));
  else if (o.status === 'Entregue') parts.push(`entregue em ${formatDate(o.deliveryDate ?? o.date)}`);
  parts.push(brl(o.agreedPrice));
  if (o.status !== 'Cancelado') {
    const pending = orderPending(o);
    parts.push(pending > 0.005 ? `falta receber ${brl(pending)}` : 'pago');
  }
  if (o.progress && isOpenOrder(o)) parts.push(`modo crochê: ${crochetSpot(c.data.products.find(p => p.id === o.productId), o.progress)}`);
  return parts.join(' · ');
};

const client: Intent = c => {
  const found = c.clients();
  if (!found.length) return null;
  if ((c.materials().score >= 1 || c.products().items.length) && !ORDER_WORDS.test(c.q)) return null; // "barbante rosa": Rosa é cor, não a cliente
  const ordersOf = (r: ClientRef) =>
    c.data.orders
      .filter(o => clientKey(o.clientName) === r.key)
      .sort((a, b) => Number(isOpenOrder(b)) - Number(isOpenOrder(a)) || (isOpenOrder(a) ? byDeadline(a, b) : new Date(b.date).getTime() - new Date(a.date).getTime()));
  if (found.length > 1) {
    return {
      topic: 'client',
      text: `Achei ${found.length} clientes com esse nome:`,
      items: found.slice(0, 6).map(r => {
        const list = ordersOf(r);
        return `${r.name}: ${count(list.filter(isOpenOrder).length, 'pedido em andamento', 'pedidos em andamento')} · último pedido em ${formatDate(list[0]?.date)}`;
      }),
      followUps: found.slice(0, 3).map(r => `Como estão os pedidos de ${r.name}?`)
    };
  }
  const r = found[0];
  const list = ordersOf(r);
  const open = list.filter(isOpenOrder);
  const delivered = list.filter(o => o.status === 'Entregue');
  const pending = list.reduce((s, o) => s + orderPending(o), 0);
  const links: AnswerLink[] = open.slice(0, 3).map(o => ({ label: open.length > 1 ? `Abrir pedido: ${o.product}` : 'Abrir pedido', to: `/orders/${o.id}` }));
  const doing = open.find(o => o.progress);
  if (doing) links.push({ label: 'Continuar no modo crochê', to: `/croche/pedido/${doing.id}` });
  if (!open.length && list[0]) links.push({ label: 'Abrir último pedido', to: `/orders/${list[0].id}` });
  const notes = [
    delivered.length ? `Já comprou ${brl(delivered.reduce((s, o) => s + o.agreedPrice, 0))} em ${count(delivered.length, 'pedido entregue', 'pedidos entregues')}.` : '',
    pending > 0.005 ? `Falta receber ${brl(pending)} no total.` : ''
  ].filter(Boolean);
  return {
    topic: 'client',
    text: `${r.name}: ${count(list.length, 'pedido', 'pedidos')}${open.length ? `, ${open.length} em andamento` : ''}.`,
    items: list.slice(0, 6).map(o => orderSummary(o, c)),
    note: notes.join(' ') || undefined,
    links
  };
};

const STOCK_VERBS = /\b(tenho|tem|temos|resta|restam|sobrou|sobraram|sobra|estoque|ainda)\b/;

const product: Intent = c => {
  const { items, score } = c.products();
  if (!items.length) return null;
  if (c.materials().score >= 1 && STOCK_VERBS.test(c.q)) return null; // "quanto tenho de barbante": é estoque
  const asks = /\b(custa|custo|preco|cobr|vale|valor|margem|lucro|receita|vend|fazer|faco|peca|produto|quanto|horas|tempo|material|materiais|leva|gasta|usa|vai)/.test(c.q);
  if (!asks && score < 3 && c.q.split(' ').length > 4) return null;
  const settings = c.data.settings;
  const goal = settings.desiredProfitMargin;
  if (items.length > 1) {
    return {
      topic: 'product',
      text: `Achei ${count(items.length, 'produto', 'produtos')}:`,
      items: items.slice(0, 6).map(p => {
        const cost = calculateProductCost(p, settings, c.data.purchases);
        return `${p.name}: custa ${brl(cost.totalCost)}${p.usualPrice > 0 ? `, você cobra ${brl(p.usualPrice)} (margem ${pct(cost.profitMargin)})` : ', sem preço definido'}`;
      }),
      links: items.slice(0, 3).map(p => ({ label: p.name, to: `/products/${p.id}` }))
    };
  }
  const p = items[0];
  const cost = calculateProductCost(p, settings, c.data.purchases);
  const hours = p.actualTime || p.estimatedTime || 0;
  const suggested = calculateSuggestedPrice(cost.totalCost, goal);
  const state = p.usualPrice > 0 ? marginState(cost, goal) : null;
  const sold = c.data.orders.filter(o => o.status === 'Entregue' && (o.productId === p.id || normalize(o.product) === normalize(p.name)));
  const possible = piecesPossible(p, c.groups(), c.reserved());
  const recipe = p.pattern ? parsePattern(p.pattern) : null;
  const items2 = [
    `Materiais: ${brl(cost.materialCost)}`,
    `Seu trabalho: ${hoursText(hours)} × ${brl(settings.hourlyRate)} = ${brl(cost.laborCost)}`,
    cost.otherCosts > 0 ? `Outros custos (embalagem, etiqueta): ${brl(cost.otherCosts)}` : '',
    `Preço para a meta de ${pct(goal)}: ${brl(suggested)}`,
    ...(/\b(material|materiais|fio|vai|leva|gasta|usa)\b/.test(c.q) ? p.materials.map(m => `${m.material}: ${formatQuantity(m.quantityUsed, m.unit)}`) : []),
    possible ? `Dá para fazer ${count(possible.count, 'peça', 'peças')} com o estoque livre` : '',
    sold.length ? `Vendido ${count(sold.reduce((s, o) => s + (o.quantity || 1), 0), 'vez', 'vezes')}` : 'Ainda sem vendas entregues',
    recipe?.steps.length ? `Receita com ${count(recipe.rows, 'carreira', 'carreiras')}` : ''
  ].filter(Boolean);
  const verdict = state === 'loss' ? 'Está no prejuízo: aumente o preço ou reduza os custos.' : state === 'low' ? `Abaixo da meta de ${pct(goal)} de margem.` : state === 'ok' ? 'Dentro da meta de margem.' : 'Sem preço definido.';
  const links: AnswerLink[] = [{ label: 'Abrir produto', to: `/products/${p.id}` }];
  if (recipe?.steps.length) links.push({ label: 'Modo crochê', to: `/croche/produto/${p.id}` });
  if (/\breceita\b/.test(c.q)) links.push({ label: recipe?.steps.length ? 'Ver a receita' : 'Adicionar receita', to: `/products/${p.id}/receita` });
  if (/\breceita\b/.test(c.q) && !/\b(custa|custo|preco|cobr|lucro|margem)/.test(c.q)) {
    return {
      topic: 'product',
      text: recipe?.steps.length
        ? `${p.name} tem receita com ${count(recipe.rows, 'carreira', 'carreiras')}${p.patternSource ? ` (${p.patternSource})` : ''}.`
        : `${p.name} ainda não tem receita.`,
      items: recipe?.sections.length ? [`Partes: ${recipe.sections.map(s => s.name).join(', ')}`] : undefined,
      note: recipe?.steps.length ? 'No modo crochê ela aparece uma carreira por vez.' : 'Cole o texto, abra o PDF ou fotografe a página da receita.',
      links
    };
  }
  const result = cost.profit < 0 ? `prejuízo de ${brl(-cost.profit)}` : `lucro de ${brl(cost.profit)} (margem ${pct(cost.profitMargin)})`;
  const pricing = /\b(cobr|quanto (devo )?(pedir|vender)|preco (certo|ideal|justo|sugerido))/.test(c.q);
  return {
    topic: 'product',
    text: pricing
      ? `Para a meta de ${pct(goal)} de margem, cobre ${brl(suggested)} por ${p.name}.${p.usualPrice > 0 ? ` Hoje você cobra ${brl(p.usualPrice)}.` : ''}`
      : p.usualPrice > 0
        ? `${p.name} custa ${brl(cost.totalCost)} para fazer e você cobra ${brl(p.usualPrice)}: ${result}.`
        : `${p.name} custa ${brl(cost.totalCost)} para fazer.`,
    items: items2,
    note: verdict,
    links
  };
};

const late: Intent = c => {
  if (!/\b(atras|venceu|vencid|passou do prazo|passaram do prazo|fora do prazo|estour)/.test(c.q)) return null;
  const list = openOrders(c)
    .filter(o => daysUntilDeadline(o, c.now) < 0)
    .sort(byDeadline);
  if (!list.length) {
    const soon = openOrders(c).filter(o => daysUntilDeadline(o, c.now) <= 3).length;
    return {
      topic: 'late',
      text: 'Nenhum pedido atrasado.',
      note: soon ? `${count(soon, 'pedido vence', 'pedidos vencem')} nos próximos 3 dias.` : undefined,
      links: [{ label: 'Pedidos', to: '/orders' }],
      followUps: ['O que tenho para entregar esta semana?']
    };
  }
  return {
    topic: 'late',
    text: `${count(list.length, 'pedido atrasado', 'pedidos atrasados')}:`,
    items: cut(list.map(o => `${orderLine(o)}: o prazo era ${formatDate(o.deadline)} (${relDays(daysUntilDeadline(o, c.now))}) · ${o.status}`)),
    links: list.length === 1 ? [{ label: 'Abrir pedido', to: `/orders/${list[0].id}` }] : [{ label: 'Pedidos', to: '/orders' }],
    followUps: ['Quanto tenho a receber?']
  };
};

const due: Intent = c => {
  if (!/\b(prazos?|entregar|entrega|entregas|vence|vencem|vencendo|agenda|pra fazer|para fazer|proxim[oa]s? (pedidos?|entregas?))\b/.test(c.q)) return null;
  if (/\b(entreguei|entregues|entregou|entregamos|prontos?|prontas?)\b/.test(c.q)) return null;
  const h = horizon(c.q, c.now) ?? { days: 7, phrase: 'nos próximos 7 dias' };
  const open = openOrders(c);
  const lateCount = open.filter(o => daysUntilDeadline(o, c.now) < 0).length;
  const list = open
    .filter(o => {
      const d = daysUntilDeadline(o, c.now);
      return d >= 0 && d <= h.days;
    })
    .sort(byDeadline);
  return {
    topic: 'due',
    text: list.length ? `${count(list.length, 'entrega', 'entregas')} ${h.phrase}:` : `Nenhuma entrega ${h.phrase}.`,
    items: cut(list.map(o => `${cap(relDays(daysUntilDeadline(o, c.now)))} (${formatDate(o.deadline)}) · ${orderLine(o)} · ${o.status}`)),
    note: lateCount ? `Além disso, ${count(lateCount, 'pedido está atrasado', 'pedidos estão atrasados')}.` : undefined,
    links: [{ label: 'Pedidos', to: '/orders' }],
    followUps: lateCount ? ['Quais pedidos estão atrasados?'] : undefined
  };
};

const stock: Intent = c => {
  const m = c.materials();
  const general = /\b(estoque|acaban|acabou|acabar|abaixo do minimo|em falta|no minimo)/.test(c.q);
  const asking = STOCK_VERBS.test(c.q) || /\b(quanto|quantos|quantas)\b/.test(c.q);
  const groups = c.groups();
  const reserved = c.reserved();
  if (m.groups.length && (m.score >= 1 || asking || general)) {
    const shown = m.groups.slice(0, 6);
    const lines = shown.map(g => {
      const picked = m.colors.get(g.key) ?? [];
      const res = reserved.get(g.key)?.quantity ?? 0;
      const low = (v: { remaining: number; minStock: number }) => (v.minStock > 0 && v.remaining < v.minStock ? ` (abaixo do mínimo de ${qtyOf(v.minStock, g)})` : '');
      const head = picked.length
        ? picked.map(v => `${g.name} ${v.name}: ${qtyOf(v.remaining, g)}${low(v)}`).join(' · ')
        : `${g.name}: ${qtyOf(g.remaining, g)}${g.variants.length > 1 ? '' : low(g)}`;
      const colors = !picked.length && g.variants.length > 1 ? ` (${g.variants.map(v => `${v.name} ${qtyOf(v.remaining, g)}${v.minStock > 0 && v.remaining < v.minStock ? ', baixo' : ''}`).join('; ')})` : '';
      return `${head}${colors}${res > 0 && !picked.length ? ` · ${qtyOf(res, g)} reservado para pedidos` : ''}`;
    });
    const missing = m.askedColors.filter(col => !shown.some(g => (m.colors.get(g.key) ?? []).some(v => normalize(v.name).includes(col))));
    const g0 = shown[0];
    const links: AnswerLink[] = shown.slice(0, 3).map(g => ({ label: shown.length > 1 ? g.name : `Abrir ${g.name}`, to: `/stock/${encodeURIComponent(g.key)}` }));
    if (shown.length === 1) {
      const res = reserved.get(g0.key)?.quantity ?? 0;
      const byColor = (m.colors.get(g0.key) ?? []).length > 0;
      return {
        topic: 'stock',
        text: `${lines[0]}.`,
        items: [
          byColor ? `${g0.name} no total: ${qtyOf(g0.remaining, g0)}` : '',
          res > 0 ? `Reservado para pedidos${byColor ? ' (o pedido não diz a cor)' : ''}: ${qtyOf(res, g0)}` : '',
          res > 0 ? `Livre para novos pedidos: ${qtyOf(Math.max(0, g0.remaining - res), g0)}` : '',
          g0.minStock > 0 ? `Mínimo: ${qtyOf(g0.minStock, g0)}` : '',
          g0.lastCost > 0 ? `Última compra: ${formatUnitCost(g0.lastCost)} por ${unitShort(g0.unit)}` : ''
        ].filter(Boolean),
        note: missing.length ? `Não achei ${missing.join(' nem ')} neste material.` : undefined,
        links
      };
    }
    return {
      topic: 'stock',
      text: `Achei ${count(m.groups.length, 'material', 'materiais')}:`,
      items: cut(lines, 6),
      note: missing.length ? `Não achei ${missing.join(' nem ')} no estoque.` : undefined,
      links
    };
  }
  if (!general && !(asking && m.askedColors.length)) return null;
  if (m.askedColors.length && !general) {
    return { topic: 'stock', text: `Não achei ${m.askedColors.join(' nem ')} no estoque.`, links: [{ label: 'Estoque', to: '/stock' }] };
  }
  const low = groups.filter(needsRestock);
  const value = groups.reduce((s, g) => s + g.stockValue, 0);
  return {
    topic: 'stock',
    text: low.length ? `${count(low.length, 'material está', 'materiais estão')} abaixo do mínimo:` : `Nenhum material abaixo do mínimo. Você tem ${count(groups.length, 'material', 'materiais')} no estoque.`,
    items: cut(
      low.map(g => {
        const lv = lowVariants(g);
        return lv.length ? `${g.name}: ${lv.map(v => `${v.name} ${qtyOf(v.remaining, g)}`).join(', ')}` : `${g.name}: ${qtyOf(g.remaining, g)} (mínimo ${qtyOf(g.minStock, g)})`;
      })
    ),
    note: `Valor parado em estoque: ${brl(value)}.`,
    links: [{ label: 'Estoque', to: '/stock' }, ...(low.length ? [{ label: 'Lista de compras', to: '/stock?tab=compras' }] : [])],
    followUps: ['O que preciso comprar?']
  };
};

const hours: Intent = c => {
  if (!/\b(horas?\b.*\b(trabalh|croch|gastei|levei|dediquei|fiz)|trabalhei|crochetei|por hora)/.test(c.q)) return null;
  const period = c.period ?? thisMonth(c.now);
  const logged = c.data.orders
    .flatMap(o => o.log ?? [])
    .filter(e => e.type === 'horas' && inRange(e.date, period.range))
    .reduce((s, e) => s + (e.quantity ?? 0), 0);
  const settled = deliveredIn(c, period).filter(o => o.settlement);
  const settledHours = settled.reduce((s, o) => s + (o.settlement?.hours || 0), 0);
  const earned = settled.reduce((s, o) => s + (o.settlement?.profit ?? 0) + (o.settlement?.laborCost ?? 0), 0);
  const perHour = settledHours > 0 && /\b(por hora|ganho|ganhei|rende|rendeu)\b/.test(c.q);
  return {
    topic: 'hours',
    text: perHour
      ? `Nos pedidos entregues ${period.phrase}, você ganhou ${brl(earned / settledHours)} por hora de crochê (lucro + seu trabalho).`
      : logged > 0
        ? `${cap(period.phrase)} você anotou ${hoursText(logged)} de crochê nos pedidos.`
        : `Nenhuma hora anotada nos pedidos ${period.phrase}.`,
    items:
      settledHours > 0
        ? [
            `Pedidos entregues: ${hoursText(settledHours)} em ${count(settled.length, 'pedido', 'pedidos')}`,
            `Ganho por hora (lucro + seu trabalho): ${brl(earned / settledHours)}`,
            `Valor da hora nas Configurações: ${brl(c.data.settings.hourlyRate)}`
          ]
        : undefined,
    note: 'As horas vêm do cronômetro do pedido, das anotações da produção e do modo crochê.',
    links: [{ label: 'Financeiro', to: '/financeiro' }]
  };
};

const periodResult = (c: Ctx, period: Period) =>
  calculatePeriodResult(c.data.orders, c.data.products, c.data.purchases, c.data.transactions, c.data.settings, period.range);

const profit: Intent = c => {
  if (!/\b(lucro|lucros|lucrei|lucrando|lucramos|ganhei|ganhamos|ganho|ganhando|sobrou|resultado|rendeu|margem)\b/.test(c.q)) return null;
  const period = c.period ?? thisMonth(c.now);
  const r = periodResult(c, period);
  const links = [{ label: 'Financeiro', to: '/financeiro' }];
  if (!r.deliveredCount && !r.opEx) {
    return {
      topic: 'profit',
      text: `Nenhum pedido entregue ${period.phrase}, então ainda não há lucro.`,
      note: 'O lucro conta quando o pedido é entregue. O sinal recebido aparece no caixa.',
      links,
      followUps: ['Qual o saldo do caixa?']
    };
  }
  return {
    topic: 'profit',
    text:
      r.profit < 0
        ? `${cap(period.phrase)}: prejuízo de ${brl(-r.profit)}.`
        : `${cap(period.phrase)}: lucro de ${brl(r.profit)}${r.revenue > 0 ? ` (margem de ${pct(r.margin)})` : ''}.`,
    items: [
      `Faturamento: ${brl(r.revenue)} (${count(r.deliveredCount, 'pedido entregue', 'pedidos entregues')})`,
      `Materiais: −${brl(r.materialCost)}`,
      `Seu trabalho (horas × valor da hora): −${brl(r.laborCost)}`,
      r.otherCosts > 0 ? `Outros custos: −${brl(r.otherCosts)}` : '',
      r.opEx > 0 ? `Despesas: −${brl(r.opEx)}` : '',
      `Para você (lucro + seu trabalho): ${brl(r.profit + r.laborCost)}`
    ].filter(Boolean),
    note: r.estimatedCount ? `${count(r.estimatedCount, 'pedido sem fechamento teve', 'pedidos sem fechamento tiveram')} o custo estimado com os preços de hoje.` : undefined,
    links,
    followUps: ['Quais produtos dão mais lucro?', 'Quanto faturei no mês passado?']
  };
};

const revenue: Intent = c => {
  const recipeWord = /\breceita\b/.test(c.q) && c.period && !c.products().items.length;
  if (!recipeWord && !/\b(fatur|vendi\b|vendas?\b|vendeu\b|vendemos|entreguei|entregues|entregamos)/.test(c.q)) return null;
  const period = c.period ?? thisMonth(c.now);
  const r = periodResult(c, period);
  const delivered = deliveredIn(c, period);
  const open = openOrders(c);
  const top = new Map<string, number>();
  delivered.forEach(o => top.set(o.product, (top.get(o.product) ?? 0) + o.agreedPrice));
  const best = [...top].sort((a, b) => b[1] - a[1]).slice(0, 3);
  return {
    topic: 'revenue',
    text: r.deliveredCount ? `${cap(period.phrase)} você faturou ${brl(r.revenue)} com ${count(r.deliveredCount, 'pedido entregue', 'pedidos entregues')}.` : `Nenhum pedido entregue ${period.phrase}.`,
    items: [
      r.deliveredCount ? `Valor médio por pedido: ${brl(r.revenue / r.deliveredCount)}` : '',
      best.length ? `Mais vendidos: ${best.map(([name, v]) => `${name} (${brl(v)})`).join(', ')}` : '',
      open.length ? `Em andamento: ${brl(open.reduce((s, o) => s + o.agreedPrice, 0))} em ${count(open.length, 'pedido', 'pedidos')}` : ''
    ].filter(Boolean),
    note: 'Faturamento conta os pedidos entregues no período, pelo valor combinado.',
    links: [{ label: 'Financeiro', to: '/financeiro' }],
    followUps: ['Qual foi meu lucro este mês?']
  };
};

const expenses: Intent = c => {
  if (!/\b(gast|despesa)/.test(c.q)) return null;
  const period = c.period ?? thisMonth(c.now);
  const cf = calculateCashFlow(c.data.transactions, c.data.settings, period.range);
  const out = c.data.transactions.filter(t => t.type === 'despesa' && t.paymentDate && inRange(t.paymentDate, period.range));
  const byCategory = new Map<string, number>();
  out.forEach(t => byCategory.set(t.category || 'Sem categoria', (byCategory.get(t.category || 'Sem categoria') ?? 0) + t.amount));
  return {
    topic: 'expenses',
    text: cf.outflow > 0 ? `${cap(period.phrase)} saíram ${brl(cf.outflow)}: ${brl(cf.purchases)} em compras de material e ${brl(cf.expenses)} em outras despesas.` : `Nenhuma saída de dinheiro ${period.phrase}.`,
    items: [...byCategory].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([cat, v]) => `${cat}: ${brl(v)}`),
    note: 'Conta o que foi pago no período. Parcelas futuras aparecem em A pagar e a receber.',
    links: [{ label: 'Movimentações', to: '/financeiro/movimentacoes' }]
  };
};

const cash: Intent = c => {
  if (!/\b(caixa|saldo|dinheiro|entr(ou|ada|adas)|sai(u|da|das)|banco)\b/.test(c.q)) return null;
  const period = c.period ?? thisMonth(c.now);
  const cf = calculateCashFlow(c.data.transactions, c.data.settings, period.range);
  const toReceive = c.data.orders.reduce((s, o) => s + orderPending(o), 0);
  const toPay = forecastEntries(c.data.transactions, 'despesa', c.now).reduce((s, e) => s + e.transaction.amount, 0);
  const current = period.range.end.getTime() >= new Date(c.now.getFullYear(), c.now.getMonth(), c.now.getDate()).getTime();
  const flow = /\b(entr(ou|ada|adas)|sai(u|da|das))\b/.test(c.q);
  return {
    topic: 'cash',
    text: flow
      ? `${cap(period.phrase)} entrou ${brl(cf.inflow)} e saiu ${brl(cf.outflow)}.`
      : current
        ? `Saldo em caixa hoje: ${brl(cf.balance)}.`
        : `Saldo em caixa no fim do período: ${brl(cf.balance)}.`,
    items: [
      flow ? `Saldo em caixa ${current ? 'hoje' : 'no fim do período'}: ${brl(cf.balance)}` : `${cap(period.phrase)}: entrou ${brl(cf.inflow)} e saiu ${brl(cf.outflow)} (${cf.net >= 0 ? 'sobrou' : 'faltou'} ${brl(Math.abs(cf.net))})`,
      `Saldo no começo do período: ${brl(cf.opening)}`,
      toReceive > 0.005 ? `A receber de clientes: ${brl(toReceive)}` : '',
      toPay > 0.005 ? `A pagar: ${brl(toPay)}` : ''
    ].filter(Boolean),
    note: 'O caixa conta o dinheiro pela data em que entrou ou saiu de fato.',
    links: [{ label: 'Financeiro', to: '/financeiro' }]
  };
};

const counts: Intent = c => {
  if (!/\bquant[oa]s (produtos|materiais|compras|itens|receitas)\b/.test(c.q)) return null;
  const active = c.data.products.filter(p => p.active).length;
  const withRecipe = c.data.products.filter(p => p.pattern?.trim()).length;
  return {
    topic: 'counts',
    text: `Você tem ${count(active, 'produto ativo', 'produtos ativos')}${c.data.products.length > active ? ` (e ${c.data.products.length - active} inativos)` : ''}.`,
    items: [
      `${count(withRecipe, 'produto com receita', 'produtos com receita')}`,
      `${count(c.groups().length, 'material', 'materiais')} no estoque, de ${count(c.data.purchases.length, 'compra registrada', 'compras registradas')}`,
      `${count(c.data.orders.length, 'pedido', 'pedidos')} no total`
    ],
    links: [{ label: 'Produtos', to: '/products' }, { label: 'Estoque', to: '/stock' }]
  };
};

const orders: Intent = c => {
  if (!/\b(pedidos?|encomendas?)\b/.test(c.q)) return null;
  const links = [{ label: 'Pedidos', to: '/orders' }];
  if (/\bcancel/.test(c.q)) {
    const period = c.period ?? allTime(c.now);
    const list = c.data.orders.filter(o => o.status === 'Cancelado' && inRange(o.updatedAt ?? o.date, period.range));
    return {
      topic: 'orders',
      text: list.length ? `${count(list.length, 'pedido cancelado', 'pedidos cancelados')} ${period.phrase}.` : `Nenhum pedido cancelado ${period.phrase}.`,
      items: cut(list.map(o => `${orderLine(o)} · ${brl(o.agreedPrice)}${o.refundAmount ? ` · devolvido ${brl(o.refundAmount)}` : ''}`)),
      links
    };
  }
  if (c.period && /\b(fiz|recebi|chegar|chegaram|entrar|entraram|novos|novas|fechei|peguei)/.test(c.q)) {
    const list = c.data.orders.filter(o => inRange(o.date, c.period!.range));
    return {
      topic: 'orders',
      text: `${cap(c.period.phrase)}: ${count(list.length, 'pedido novo', 'pedidos novos')}${list.length ? `, somando ${brl(list.reduce((s, o) => s + o.agreedPrice, 0))}` : ''}.`,
      items: cut(list.map(o => `${formatDate(o.date)} · ${orderLine(o)} · ${o.status}`)),
      links
    };
  }
  const prods = c.products().items;
  if (prods.length) {
    const ids = prods.map(p => p.id);
    const list = c.data.orders
      .filter(o => isOpenOrder(o) && (ids.includes(o.productId ?? '') || prods.some(p => normalize(p.name) === normalize(o.product))))
      .sort(byDeadline);
    const names = prods.map(p => p.name).join(' ou ');
    return {
      topic: 'orders',
      text: list.length ? `${count(list.length, 'pedido', 'pedidos')} de ${names} em andamento:` : `Nenhum pedido de ${names} em andamento.`,
      items: cut(list.map(o => `${o.clientName} · ${o.status} · ${dueText(o, c.now)}${o.progress ? ` · modo crochê: ${crochetSpot(c.data.products.find(p => p.id === o.productId), o.progress)}` : ''}`)),
      links: list.length === 1 ? [{ label: 'Abrir pedido', to: `/orders/${list[0].id}` }] : links
    };
  }
  const open = openOrders(c).sort(byDeadline);
  const phase = /\b(producao|produzindo|fazendo)\b/.test(c.q) ? 'producao' : /\b(orcamentos?|sinal)\b/.test(c.q) ? 'orcamento' : /\b(prontos?|prontas?|retirada|retirar)\b/.test(c.q) ? 'entrega' : null;
  const list = phase ? open.filter(o => phaseOf(o.status) === phase) : open;
  return {
    topic: 'orders',
    text: phase
      ? list.length
        ? `${count(list.length, 'pedido', 'pedidos')} ${PHASE_TEXT[phase]}.`
        : `Nenhum pedido ${PHASE_TEXT[phase].replace('prontos', 'pronto')}.`
      : open.length
        ? `Você tem ${count(open.length, 'pedido', 'pedidos')} em andamento: ${phaseSummary(open)}.`
        : 'Nenhum pedido em andamento.',
    items: cut(list.map(o => `${orderLine(o)} · ${o.status} · ${dueText(o, c.now)}`)),
    links
  };
};

/** Ordem importa: do assunto mais específico para o mais geral. */
const INTENTS: Intent[] = [
  greeting,
  progress,
  settingsValues,
  receivable,
  payable,
  shopping,
  lossProducts,
  bestProducts,
  topClients,
  pieces,
  client,
  product,
  late,
  due,
  stock,
  hours,
  profit,
  revenue,
  expenses,
  cash,
  counts,
  orders,
  c => overview(c)
];

/** Assuntos tão claros que valem mesmo numa pergunta "como...": "como vejo quem me deve" mostra quem deve. */
const STRONG: Intent[] = [progress, receivable, shopping, lossProducts, bestProducts, pieces];

// ---------- Como usar ----------

const keywordRe = new Map<string, RegExp>();
const hasKeyword = (q: string, kw: string): boolean => {
  let re = keywordRe.get(kw);
  if (!re) {
    // vale pelo começo (cancel → cancelar, cancelo); com ponto no fim, só a palavra inteira (ver. ≠ verde)
    const whole = kw.endsWith('.');
    const word = whole ? kw.slice(0, -1) : kw;
    re = new RegExp(`(?:^|\\s)${word.replace(/ /g, '\\s+')}${whole ? '(?=\\s|$)' : ''}`);
    keywordRe.set(kw, re);
  }
  return re.test(q);
};

/** O tópico de ajuda que mais combina com a pergunta (precisa citar o assunto de pelo menos um). */
export const findHelp = (q: string): HelpEntry | null => {
  let best: HelpEntry | null = null;
  let bestScore = 0;
  for (const h of HELP) {
    const must = h.must.filter(k => hasKeyword(q, k)).length;
    if (!must) continue;
    const score = must * 2 + (h.also ?? []).filter(k => hasKeyword(q, k)).length;
    if (score > bestScore) {
      best = h;
      bestScore = score;
    }
  }
  return best;
};

const fromHelp = (h: HelpEntry): Answer => ({ topic: `help:${h.id}`, text: h.text, items: h.steps, links: h.links });

const GLOSSARY_NAMES: { name: string; term: GlossaryTerm }[] = GLOSSARY.flatMap(term =>
  [...new Set([term.name, ...term.aliases, ...term.en].map(normalize))].filter(Boolean).map(name => ({ name, term }))
).sort((a, b) => b.name.length - a.name.length);

/** "O que é pb?", "como faz aumento?": a explicação do ponto, do glossário. */
const glossaryAnswer = (q: string): Answer | null => {
  if (!/\b(o que (e|sao|significa|quer dizer)|significa|como (faz|faco|fazer|se faz)|explica|sigla)\b/.test(q)) return null;
  const hit = GLOSSARY_NAMES.find(g => phraseIn(q, g.name));
  if (!hit) return null;
  const t = hit.term;
  return {
    topic: 'glossary',
    text: `${t.name} (${t.abbr}): ${t.description}`,
    items: [`Em inglês: ${t.en.join(', ')}`],
    note: 'Nas receitas, toque na sigla sublinhada para ver o vídeo.',
    links: [{ label: 'Glossário de pontos', to: '/croche/glossario' }]
  };
};

const HOW_TO =
  /^(e )?(como (?!(esta|estao|estou|estamos|vai|vao|anda|andam|ta|tao|foi|ficou|fica|ficaram)\b)|onde (?!parei)|tem como|da (pra|para) |consigo |posso |o que (e|sao|significa|quer dizer)\b|pra que\b|para que\b|qual a diferenca|explica|me ensina|ensina|quero (saber como|aprender)|preciso (saber como|aprender))/;

const fallback = (): Answer => ({
  topic: 'unknown',
  text: 'Não entendi essa pergunta.',
  note: 'Eu respondo sobre seus pedidos, dinheiro, estoque e produtos, e explico como usar o app. Tente uma destas:',
  followUps: ['Como estão as coisas?', 'Quanto tenho a receber?', 'O que preciso comprar?', 'Como faço backup?']
});

/** Responde a pergunta. `now` só existe para os testes. */
export const ask = (question: string, data: ConsultData, now: Date = new Date()): Answer => {
  const q = normalize(question);
  if (!q) return fallback();
  const c = context(q, data, now);
  const thanked = thanks(c);
  if (thanked) return thanked;
  const term = glossaryAnswer(q);
  if (term) return term;
  const howTo = HOW_TO.test(q) || /\b(como (faco|faz|fazer|uso|usar|funciona|eu)|onde (fica|vejo|acho|encontro))\b/.test(q);
  const explain = /\b(funciona|funcionam|serve|servem|significa|calcula|calculad|diferenca)\b/.test(q);
  const wantsData = /\b(ver|vejo|mostra|mostrar|saber|sei|consultar|olhar|confiro|conferir)\b/.test(q) && !explain;
  if (howTo && !wantsData) {
    const h = findHelp(q);
    if (h) {
      if (!explain) {
        for (const intent of STRONG) {
          const a = intent(c);
          if (a) return a;
        }
      }
      return fromHelp(h);
    }
  }
  for (const intent of INTENTS) {
    const a = intent(c);
    if (a) return a;
  }
  const h = findHelp(q);
  return h ? fromHelp(h) : fallback();
};
