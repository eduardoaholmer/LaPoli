import type { Product, Purchase } from '../types';
import { materialKey, planMovement, unitShort, type ColorVariant, type LotMovement, type MaterialGroup, type Reservation } from './materials';

/**
 * Fios: espessura (TEX), lote de tingimento, troca de um fio por outro e o que dá para fazer com sobras.
 * TEX = gramas por 1.000 metros. Fio mais grosso tem TEX maior. Dois fios com TEX parecido rendem a
 * mesma peça com a mesma agulha.
 */

export const FIBERS = ['algodão', 'algodão mercerizado', 'acrílico', 'lã', 'poliéster', 'viscose', 'bambu', 'linho', 'misto', 'outro'];

export const isYarn = (p: Pick<Purchase, 'type'>): boolean => p.type === 'fio' || p.type === 'linha';

export interface YarnSpec {
  grams: number; // peso do novelo
  meters: number; // metragem do novelo
  tex: number;
  metersPerGram: number;
  fiber?: string;
  hook?: string;
}

/** A etiqueta do fio: peso e metragem do novelo (sem peso digitado, usa o tamanho da embalagem em gramas). */
export const yarnSpec = (p: Pick<Purchase, 'skeinGrams' | 'skeinMeters' | 'packageSize' | 'unit' | 'fiber' | 'hookSize'>): YarnSpec | null => {
  const grams = p.skeinGrams && p.skeinGrams > 0 ? p.skeinGrams : unitShort(p.unit) === 'g' && p.packageSize && p.packageSize > 0 ? p.packageSize : 0;
  const meters = p.skeinMeters && p.skeinMeters > 0 ? p.skeinMeters : 0;
  if (!grams || !meters) return null;
  return { grams, meters, tex: (grams / meters) * 1000, metersPerGram: meters / grams, fiber: p.fiber?.trim() || undefined, hook: p.hookSize?.trim() || undefined };
};

/** A etiqueta mais recente entre as compras do material. */
export const groupSpec = (g: Pick<MaterialGroup, 'purchases'>): YarnSpec | null => {
  for (const p of g.purchases) {
    const s = yarnSpec(p);
    if (s) return s;
  }
  return null;
};

const fmt = (n: number, d = 0) => n.toLocaleString('pt-BR', { maximumFractionDigits: d });

/** "1,7 m por grama · TEX 588". */
export const specText = (s: YarnSpec): string => `${fmt(s.metersPerGram, s.metersPerGram < 10 ? 1 : 0)} m por grama · TEX ${fmt(s.tex)}`;

/** Agulha em milímetros a partir do texto ("3,5 mm", "3.5"). */
export const hookMm = (text?: string): number | null => {
  const m = text?.match(/(\d{1,2}(?:[.,]\d{1,2})?)/);
  return m ? Number(m[1].replace(',', '.')) : null;
};

// ---------- Lotes (banho de tingimento) ----------

export interface Lot {
  key: string;
  code?: string; // o lote escrito na etiqueta
  purchases: Purchase[]; // do mais antigo para o mais novo
  remaining: number;
}

/** Compras com saldo, agrupadas por lote: o mesmo código de lote numa mesma cor é um banho só. */
export const lotsOf = (purchases: Purchase[]): Lot[] => {
  const map = new Map<string, Lot>();
  [...purchases]
    .filter(p => p.quantityRemaining > 0)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    .forEach(p => {
      const code = p.lot?.trim();
      const key = code ? `${materialKey(p.color ?? '')}|${materialKey(code)}` : `compra:${p.id}`;
      const lot = map.get(key) ?? { key, code, purchases: [], remaining: 0 };
      lot.purchases.push(p);
      lot.remaining += p.quantityRemaining;
      map.set(key, lot);
    });
  return [...map.values()];
};

/**
 * Saída de material para uma peça. Fio com lote anotado: tira de um lote só quando algum lote sozinho tem
 * o suficiente (o mais antigo que der), para a peça não ficar com dois tons. Sem lote anotado, ou outro
 * material, segue a regra de sempre: das compras mais antigas para as mais novas.
 */
export const planUsage = (group: Pick<MaterialGroup, 'purchases' | 'type'>, quantity: number): { plan: LotMovement[]; mixed: boolean } => {
  const knowsLots = isYarn(group) && group.purchases.some(p => p.quantityRemaining > 0 && p.lot?.trim());
  if (knowsLots) {
    const lot = lotsOf(group.purchases).find(l => l.remaining + 1e-9 >= quantity);
    if (lot) return { plan: planMovement({ purchases: [...lot.purchases].reverse() }, quantity), mixed: false };
  }
  const plan = planMovement(group, quantity);
  const lots = new Set(plan.map(m => (m.lot.lot?.trim() ? `${materialKey(m.lot.color ?? '')}|${materialKey(m.lot.lot)}` : `compra:${m.lot.id}`)));
  return { plan, mixed: knowsLots && lots.size > 1 };
};

export interface LotAdvice {
  enough: boolean; // um lote sozinho cobre a quantidade
  lot?: Lot; // o lote que cobre (ou o maior, quando nenhum cobre)
  buyPackages: number; // embalagens a comprar, todas do mesmo lote, se nenhum lote cobre
  text: string;
}

/** Para fazer N peças sem misturar banho: algum lote dá conta? Se não, quanto comprar de um lote só. */
export const lotAdvice = (scope: { purchases: Purchase[] }, need: number, unit: string, packageName = 'novelo', packageSize?: number): LotAdvice => {
  const lots = lotsOf(scope.purchases);
  const u = unitShort(unit);
  const covering = lots.find(l => l.remaining + 1e-9 >= need);
  if (covering) {
    return { enough: true, lot: covering, buyPackages: 0, text: covering.code ? `O lote ${covering.code} tem ${fmt(covering.remaining)} ${u}: dá tudo sem misturar tons.` : `Uma compra só tem ${fmt(covering.remaining)} ${u}: dá tudo sem misturar tons.` };
  }
  const biggest = [...lots].sort((a, b) => b.remaining - a.remaining)[0];
  const size = packageSize && packageSize > 0 ? packageSize : 0;
  const buy = size ? Math.ceil(need / size) : 0;
  const plural = (n: number) => (n === 1 ? packageName : `${packageName}s`);
  const total = lots.reduce((s, l) => s + l.remaining, 0);
  const base = total + 1e-9 >= need
    ? `Somando os lotes dá (${fmt(total)} ${u}), mas nenhum sozinho tem ${fmt(need)} ${u}.`
    : `Faltam ${fmt(need - total)} ${u}.`;
  const buyText = buy
    ? ` Para a peça não ficar com dois tons, compre ${buy} ${plural(buy)} do mesmo lote (confira o número do lote na etiqueta).`
    : ' Para a peça não ficar com dois tons, compre tudo de um mesmo lote (confira o número na etiqueta).';
  const useText = biggest && biggest.remaining > 0 && total + 1e-9 >= need ? ` Ou use o ${biggest.code ? `lote ${biggest.code}` : 'maior lote'} (${fmt(biggest.remaining)} ${u}) em partes inteiras da peça.` : '';
  return { enough: false, lot: biggest, buyPackages: buy, text: base + buyText + useText };
};

// ---------- Trocar um fio por outro ----------

export interface SwapOption {
  group: MaterialGroup;
  spec: YarnSpec;
  texDiff: number; // diferença de espessura (0,1 = 10% mais grosso)
  grams: number; // quanto do fio novo para a mesma metragem
  packages: number | null;
  sizeChange: number; // a peça fica ~x% maior (positivo) ou menor
  enough: boolean; // o estoque desse fio cobre
  sameFiber: boolean;
  hookNote?: string;
}

/**
 * Outros fios do estoque que substituem o da receita: espessura parecida (até `tolerance`), mesma
 * metragem. Mostra quanto pesa a troca e o efeito no tamanho (a peça cresce na raiz da razão dos TEX).
 */
export const swapOptions = (target: YarnSpec, gramsNeeded: number, groups: MaterialGroup[], exceptKey?: string, tolerance = 0.25): SwapOption[] => {
  const meters = gramsNeeded * target.metersPerGram;
  const targetHook = hookMm(target.hook);
  return groups
    .filter(g => g.key !== exceptKey && isYarn(g) && unitShort(g.unit) === 'g')
    .map(g => {
      const spec = groupSpec(g);
      if (!spec) return null;
      const texDiff = spec.tex / target.tex - 1;
      if (Math.abs(texDiff) > tolerance) return null;
      const grams = meters / spec.metersPerGram;
      const size = g.packageSize && g.packageSize > 0 ? g.packageSize : spec.grams;
      const hook = hookMm(spec.hook);
      return {
        group: g,
        spec,
        texDiff,
        grams,
        packages: size ? Math.ceil((grams - 1e-9) / size) : null,
        sizeChange: Math.sqrt(spec.tex / target.tex) - 1,
        enough: g.remaining + 1e-9 >= grams,
        sameFiber: !!spec.fiber && !!target.fiber && materialKey(spec.fiber) === materialKey(target.fiber),
        hookNote: hook && targetHook && Math.abs(hook - targetHook) >= 0.5 ? `agulha indicada ${spec.hook} (a receita usa ${target.hook})` : undefined
      } as SwapOption;
    })
    .filter((o): o is SwapOption => !!o)
    .sort((a, b) => Number(b.enough) - Number(a.enough) || Number(b.sameFiber) - Number(a.sameFiber) || Math.abs(a.texDiff) - Math.abs(b.texDiff));
};

export const percentText = (x: number): string => `${x >= 0 ? '+' : '−'}${fmt(Math.abs(x) * 100)}%`;

// ---------- Sobras ----------

export interface LeftoverFit {
  product: Product;
  uses: { material: string; need: number; unit: string; from: string; swap: boolean }[];
}

export interface Leftover {
  group: MaterialGroup;
  variant?: ColorVariant;
  free: number; // sem o que os pedidos reservam
  meters?: number;
}

/** O que sobrou de fio: menos de uma embalagem (ou menos de 100 g) livre, por cor. */
export const leftovers = (groups: MaterialGroup[], reserved: Map<string, Reservation>): Leftover[] => {
  const out: Leftover[] = [];
  groups.filter(isYarn).forEach(g => {
    const spec = groupSpec(g);
    const limit = g.packageSize && g.packageSize > 0 ? g.packageSize : unitShort(g.unit) === 'g' ? 100 : 50;
    const reservedQty = reserved.get(g.key)?.quantity ?? 0;
    const parts = g.variants.length > 1 ? g.variants.map(v => ({ variant: v as ColorVariant | undefined, remaining: v.remaining })) : [{ variant: undefined, remaining: g.remaining }];
    parts.forEach(({ variant, remaining }) => {
      const free = g.variants.length > 1 ? remaining : remaining - reservedQty;
      if (free <= 0 || free >= limit) return;
      out.push({ group: g, variant, free, meters: spec && unitShort(g.unit) === 'g' ? free * spec.metersPerGram : undefined });
    });
  });
  return out.sort((a, b) => b.free - a.free);
};

/**
 * Produtos que dá para fazer só com sobras: cada fio da receita tem de sobra o mesmo fio, ou um fio de
 * espessura parecida com metragem suficiente. Os outros materiais (enchimento, olhos) não entram na conta.
 */
export const productsFromLeftovers = (products: Product[], groups: MaterialGroup[], left: Leftover[]): LeftoverFit[] => {
  const fits: LeftoverFit[] = [];
  products
    .filter(p => p.active)
    .forEach(product => {
      const yarnLines = product.materials.filter(m => (m.type === 'fio' || m.type === 'linha') && m.quantityUsed > 0);
      if (!yarnLines.length) return;
      const used = new Map<string, number>(); // sobra usada (chave: grupo|cor)
      const uses: LeftoverFit['uses'] = [];
      for (const line of yarnLines) {
        const key = materialKey(line.material);
        const own = groups.find(g => g.key === key);
        const ownSpec = own ? groupSpec(own) : null;
        const candidates = left
          .map(l => {
            const id = `${l.group.key}|${l.variant?.key ?? ''}`;
            const free = l.free - (used.get(id) ?? 0);
            if (l.group.key === key) return { l, id, need: line.quantityUsed, free, swap: false };
            if (!ownSpec || unitShort(line.unit) !== 'g') return null;
            const spec = groupSpec(l.group);
            if (!spec || Math.abs(spec.tex / ownSpec.tex - 1) > 0.2) return null;
            return { l, id, need: (line.quantityUsed * ownSpec.metersPerGram) / spec.metersPerGram, free, swap: true };
          })
          .filter((c): c is NonNullable<typeof c> => !!c && c.free + 1e-9 >= c.need)
          .sort((a, b) => Number(a.swap) - Number(b.swap) || a.free - b.free);
        const pick = candidates[0];
        if (!pick) return;
        used.set(pick.id, (used.get(pick.id) ?? 0) + pick.need);
        uses.push({ material: line.material, need: pick.need, unit: pick.l.group.unit, from: `${pick.l.group.name}${pick.l.variant ? ` (${pick.l.variant.name})` : ''}`, swap: pick.swap });
      }
      fits.push({ product, uses });
    });
  return fits;
};
