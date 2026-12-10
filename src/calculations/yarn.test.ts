import { describe, expect, it } from 'vitest';
import type { Product, Purchase } from '../types';
import { groupMaterials } from './materials';
import { groupSpec, hookMm, leftovers, lotAdvice, lotsOf, planUsage, productsFromLeftovers, specText, swapOptions, yarnSpec } from './yarn';

let seq = 0;
const lot = (patch: Partial<Purchase> = {}): Purchase => {
  seq += 1;
  return {
    id: `p${seq}`,
    date: new Date(2026, 0, seq),
    material: 'Fio amigurumi',
    type: 'fio',
    unit: 'gramas',
    quantityPurchased: 100,
    quantityRemaining: 100,
    percentUsed: 0,
    totalPaid: 10,
    unitCost: 0.1,
    minStock: 0,
    status: 'disponível',
    paymentStatus: 'quitado',
    createdAt: new Date(),
    updatedAt: new Date(),
    ...patch
  };
};

const product = (name: string, materials: [string, number][], patch: Partial<Product> = {}): Product =>
  ({
    id: name,
    name,
    active: true,
    materials: materials.map(([material, quantityUsed]) => ({ id: material, materialId: '', material, type: 'fio', unit: 'gramas', quantityUsed, unitCost: 0, totalCost: 0 })),
    ...patch
  }) as unknown as Product;

describe('etiqueta do fio', () => {
  it('calcula TEX e metros por grama; sem peso, usa o novelo em gramas', () => {
    const s = yarnSpec({ skeinMeters: 170, packageSize: 100, unit: 'gramas' })!;
    expect(s.grams).toBe(100);
    expect(Math.round(s.tex)).toBe(588);
    expect(specText(s)).toBe('1,7 m por grama · TEX 588');
    expect(yarnSpec({ skeinGrams: 100, unit: 'gramas' })).toBeNull();
    expect(hookMm('3,5 mm')).toBe(3.5);
    expect(hookMm()).toBeNull();
  });
});

describe('lotes', () => {
  it('junta compras do mesmo lote e cor; compra sem lote é um lote só dela', () => {
    const lots = lotsOf([lot({ lot: 'A1', color: 'Rosa', quantityRemaining: 40 }), lot({ lot: 'a1', color: 'rosa', quantityRemaining: 60 }), lot({ quantityRemaining: 30 }), lot({ quantityRemaining: 0, lot: 'B' })]);
    expect(lots.map(l => [l.code, l.remaining])).toEqual([['A1', 100], [undefined, 30]]);
  });

  it('peça de fio sai de um lote só quando algum lote tem o suficiente', () => {
    const velha = lot({ id: 'velha', lot: 'L1', quantityRemaining: 40 });
    const nova = lot({ id: 'nova', lot: 'L2', quantityRemaining: 100 });
    const [g] = groupMaterials([velha, nova]);
    const { plan, mixed } = planUsage(g, 80);
    expect(plan.map(m => [m.lot.id, m.quantity])).toEqual([['nova', 80]]);
    expect(mixed).toBe(false);
    // nenhum lote cobre: mistura, do mais antigo para o mais novo, e avisa
    const both = planUsage(g, 120);
    expect(both.plan.map(m => [m.lot.id, m.quantity])).toEqual([['velha', 40], ['nova', 80]]);
    expect(both.mixed).toBe(true);
  });

  it('sem lote anotado, segue do mais antigo para o mais novo (como antes)', () => {
    const [g] = groupMaterials([lot({ id: 'a', quantityRemaining: 40 }), lot({ id: 'b', quantityRemaining: 100 })]);
    expect(planUsage(g, 80)).toEqual({ plan: [expect.objectContaining({ quantity: 40 }), expect.objectContaining({ quantity: 40 })], mixed: false });
  });

  it('outros materiais seguem do mais antigo para o mais novo', () => {
    const a = lot({ id: 'a', type: 'enchimento', material: 'Fibra', quantityRemaining: 40 });
    const b = lot({ id: 'b', type: 'enchimento', material: 'Fibra', quantityRemaining: 100 });
    const [g] = groupMaterials([a, b]);
    expect(planUsage(g, 80).plan.map(m => [m.lot.id, m.quantity])).toEqual([['a', 40], ['b', 40]]);
  });

  it('aconselha: um lote dá tudo, ou comprar novelos do mesmo lote', () => {
    const scope = { purchases: [lot({ lot: '4471', quantityRemaining: 180 }), lot({ lot: '5000', quantityRemaining: 60 })] };
    expect(lotAdvice(scope, 150, 'gramas').text).toBe('O lote 4471 tem 180 g: dá tudo sem misturar tons.');
    const advice = lotAdvice(scope, 220, 'gramas', 'novelo', 100);
    expect(advice.enough).toBe(false);
    expect(advice.buyPackages).toBe(3);
    expect(advice.text).toContain('nenhum sozinho tem 220 g');
    expect(advice.text).toContain('compre 3 novelos do mesmo lote');
    expect(lotAdvice(scope, 400, 'gramas', 'novelo', 100).text).toMatch(/^Faltam 160 g\./);
  });
});

describe('trocar fio', () => {
  const alvo = lot({ material: 'Fio Anne', skeinMeters: 500, skeinGrams: 150, fiber: 'algodão', hookSize: '2,5 mm' }); // TEX 300
  const parecido = lot({ material: 'Fio Amigurumi', skeinMeters: 125, skeinGrams: 40, quantityRemaining: 200, packageSize: 40, fiber: 'algodão', hookSize: '2,5 mm' }); // TEX 320
  const grosso = lot({ material: 'Barbante 6', skeinMeters: 300, skeinGrams: 600, quantityRemaining: 600 }); // TEX 2000
  const fino = lot({ material: 'Linha fina', skeinMeters: 400, skeinGrams: 100, quantityRemaining: 40, fiber: 'acrílico', hookSize: '3,5 mm' }); // TEX 250
  const groups = groupMaterials([alvo, parecido, grosso, fino]);

  it('sugere fios de espessura parecida, com a quantidade para a mesma metragem e o efeito no tamanho', () => {
    const target = groupSpec(groups.find(g => g.name === 'Fio Anne')!)!;
    const options = swapOptions(target, 60, groups, groups.find(g => g.name === 'Fio Anne')!.key); // 60 g = 200 m
    expect(options.map(o => o.group.name)).toEqual(['Fio Amigurumi', 'Linha fina']);
    const [best, thin] = options;
    expect(best.grams).toBeCloseTo(64, 0);
    expect(best.packages).toBe(2);
    expect(best.enough).toBe(true);
    expect(best.sameFiber).toBe(true);
    expect(best.sizeChange).toBeCloseTo(Math.sqrt(320 / 300) - 1, 5);
    expect(thin.enough).toBe(false);
    expect(thin.hookNote).toBe('agulha indicada 3,5 mm (a receita usa 2,5 mm)');
  });
});

describe('sobras', () => {
  it('lista o que sobrou (menos de um novelo livre) e os produtos que cabem nelas', () => {
    const rosa = lot({ material: 'Fio rosa', quantityRemaining: 40, packageSize: 100, skeinMeters: 170 });
    const azul = lot({ material: 'Fio azul', quantityRemaining: 300, packageSize: 100, skeinMeters: 170 });
    const bege = lot({ material: 'Fio bege', quantityRemaining: 25, packageSize: 100, skeinMeters: 175 });
    const groups = groupMaterials([rosa, azul, bege]);
    const left = leftovers(groups, new Map());
    expect(left.map(l => [l.group.name, l.free, Math.round(l.meters ?? 0)])).toEqual([['Fio rosa', 40, 68], ['Fio bege', 25, 44]]);

    const chaveiro = product('Chaveiro', [['Fio rosa', 15]]);
    const coracao = product('Coração', [['Fio vermelho', 20]]);
    const capivara = product('Capivara', [['Fio azul', 60], ['Fio rosa', 30]]);
    const urso = product('Urso', [['Fio rosa', 30], ['Fio rosa ', 20]]);
    const fits = productsFromLeftovers([chaveiro, coracao, capivara, urso], groups, left);
    expect(fits.map(f => f.product.name)).toEqual(['Chaveiro', 'Urso']);
    // o azul tem 300 g: não é sobra, então a capivara não entra
    expect(fits[1].uses.map(u => [u.from, u.need, u.swap])).toEqual([
      ['Fio rosa', 30, false],
      ['Fio bege', expect.closeTo(20 * 1.7 / 1.75, 5), true]
    ]);
  });

  it('o que os pedidos reservam não é sobra', () => {
    const groups = groupMaterials([lot({ material: 'Fio rosa', quantityRemaining: 40, packageSize: 100 })]);
    expect(leftovers(groups, new Map([[groups[0].key, { quantity: 40, orderIds: ['o'] }]]))).toEqual([]);
  });
});
