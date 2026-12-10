import { describe, it, expect } from 'vitest';
import { calculateCashFlow, calculatePeriodResult, cashByDay, forecastEntries, groupByDue } from './finance';
import { periodRange } from './period';
import type { Order, Product, Purchase, Settings } from '../types';
import type { Transaction } from '../types/financial';

const settings = { hourlyRate: 20, openingCash: 0 } as Settings;

const tx = (t: Partial<Transaction> & Pick<Transaction, 'id' | 'amount' | 'date' | 'origin' | 'category'>): Transaction => ({
  type: 'despesa',
  description: '',
  account: 'Pix',
  createdAt: new Date(),
  updatedAt: new Date(),
  ...t
});

const purchaseFio = { id: 'fio', material: 'Fio', unitCost: 0.05 } as Purchase;
const purchaseEnchimento = { id: 'ench', material: 'Enchimento', unitCost: 0.15 } as Purchase;
const purchaseOlhos = { id: 'olhos', material: 'Olhos', unitCost: 1.4 } as Purchase;

const product: Product = {
  id: 'leao',
  name: 'Leão Amigurumi',
  category: 'Amigurumi',
  description: '',
  size: '20cm',
  active: true,
  estimatedTime: 5,
  otherCosts: 3,
  suggestedPrice: 150,
  usualPrice: 180,
  materials: [
    { id: 'm1', materialId: 'fio', material: 'Fio', type: 'fio', unit: 'gramas', quantityUsed: 120, purchaseId: 'fio', unitCost: 0.05, totalCost: 6 },
    { id: 'm2', materialId: 'ench', material: 'Enchimento', type: 'enchimento', unit: 'gramas', quantityUsed: 40, purchaseId: 'ench', unitCost: 0.15, totalCost: 6 },
    { id: 'm3', materialId: 'olhos', material: 'Olhos', type: 'olhos', unit: 'unidades', quantityUsed: 2, purchaseId: 'olhos', unitCost: 1.4, totalCost: 2.8 }
  ],
  createdAt: new Date(),
  updatedAt: new Date()
} as Product;

const order: Order = {
  id: 'pedido1',
  clientName: 'Maria',
  clientPhone: '',
  product: 'Leão Amigurumi',
  productId: 'leao',
  quantity: 1,
  deadline: new Date(2026, 10, 1),
  agreedPrice: 180,
  signalAmount: 90,
  remainingBalance: 90,
  status: 'Em produção',
  paymentStatus: 'sinal pago',
  needsMaterialPurchase: false,
  materialsPurchased: true,
  date: new Date(2026, 9, 1),
  createdAt: new Date(),
  updatedAt: new Date()
} as Order;

const range = periodRange('custom', new Date(2026, 10, 22), { start: new Date(2026, 8, 1), end: new Date(2026, 11, 30) });

// Situação A: sinal recebido, 1ª parcela do fio paga, demais compras e as agulhas pagas.
const situationA: Transaction[] = [
  tx({ id: 'sinal', type: 'receita', amount: 90, date: new Date(2026, 9, 1), paymentDate: new Date(2026, 9, 1), origin: 'pedido_sinal', originId: 'pedido1', category: 'Pedidos de clientes' }),
  tx({ id: 'saldo', type: 'receita', amount: 90, date: new Date(2026, 10, 1), origin: 'pedido_saldo', originId: 'pedido1', category: 'Pedidos de clientes' }),
  tx({ id: 'fio1', amount: 25, date: new Date(2026, 9, 1), paymentDate: new Date(2026, 9, 1), origin: 'compra', originId: 'fio', installmentNumber: 1, totalInstallments: 2, category: 'Materiais' }),
  tx({ id: 'fio2', amount: 25, date: new Date(2026, 10, 1), origin: 'compra', originId: 'fio', installmentNumber: 2, totalInstallments: 2, category: 'Materiais' }),
  tx({ id: 'ench', amount: 30, date: new Date(2026, 9, 1), paymentDate: new Date(2026, 9, 1), origin: 'compra', originId: 'ench', category: 'Materiais' }),
  tx({ id: 'olhos', amount: 8, date: new Date(2026, 9, 1), paymentDate: new Date(2026, 9, 1), origin: 'compra', originId: 'olhos', category: 'Materiais' }),
  tx({ id: 'agulhas', amount: 20, date: new Date(2026, 9, 1), paymentDate: new Date(2026, 9, 1), origin: 'manual', category: 'Ferramentas' })
];

describe('Cenário obrigatório (FINANCEIRO_PLAN.md secão 9)', () => {
  it('Situação A: sinal recebido, 1ª parcela do fio paga, demais pagas', () => {
    const cash = calculateCashFlow(situationA, settings, range);
    expect(cash.inflow).toBe(90);
    expect(cash.outflow).toBe(83); // 25 + 30 + 8 + 20
    expect(cash.balance).toBe(7);

    const receivable = forecastEntries(situationA, 'receita').reduce((s, f) => s + f.transaction.amount, 0);
    const payable = forecastEntries(situationA, 'despesa').reduce((s, f) => s + f.transaction.amount, 0);
    expect(receivable).toBe(90);
    expect(payable).toBe(25);
    expect(cash.balance + receivable - payable).toBe(72);
  });

  it('Situação B: 2ª parcela paga e saldo do pedido recebido', () => {
    const situationB = situationA.map(t =>
      t.id === 'saldo' ? { ...t, paymentDate: new Date(2026, 10, 5) } : t.id === 'fio2' ? { ...t, paymentDate: new Date(2026, 10, 1) } : t
    );
    const cash = calculateCashFlow(situationB, settings, range);
    expect(cash.inflow).toBe(180);
    expect(cash.outflow).toBe(108);
    expect(cash.balance).toBe(72);
    expect(forecastEntries(situationB, 'receita')).toHaveLength(0);
    expect(forecastEntries(situationB, 'despesa')).toHaveLength(0);
  });

  it('Resultado do período: pedido entregue', () => {
    const delivered = { ...order, status: 'Entregue', deliveryDate: new Date(2026, 9, 20) } as Order;
    const result = calculatePeriodResult(
      [delivered],
      [product],
      [purchaseFio, purchaseEnchimento, purchaseOlhos],
      situationA,
      settings,
      range
    );
    expect(result.revenue).toBe(180);
    expect(result.materialCost).toBeCloseTo(14.8, 6);
    expect(result.otherCosts).toBe(3);
    expect(result.laborCost).toBe(100); // 5h × R$20
    expect(result.grossProfit).toBeCloseTo(62.2, 6);
    expect(result.opEx).toBe(20); // agulhas (despesa manual)
    expect(result.profit).toBeCloseTo(42.2, 6);
    expect(result.margin).toBeCloseTo((42.2 / 180) * 100, 6);
    expect(result.deliveredCount).toBe(1);
  });
});

describe('Regressão: comportamentos herdados de period.test.ts', () => {
  it('cashByDay agrupa entradas e saídas realizadas por dia', () => {
    const now = new Date(2026, 9, 22, 15, 0);
    const txs: Transaction[] = [
      tx({ id: 'avulsa', type: 'receita', amount: 94.95, date: new Date(2026, 9, 21), paymentDate: new Date(2026, 9, 21), origin: 'manual', category: 'Vendas avulsas' })
    ];
    const days = cashByDay(txs, 14, now);
    expect(days).toHaveLength(14);
    expect(days[days.length - 2].in).toBe(94.95);
  });

  it('pedidos em andamento ou cancelados não entram no faturamento', () => {
    const inProgress = { ...order, status: 'Em produção' } as Order;
    const cancelled = { ...order, status: 'Cancelado' } as Order;
    const result = calculatePeriodResult(
      [inProgress, cancelled],
      [product],
      [purchaseFio, purchaseEnchimento, purchaseOlhos],
      [],
      settings,
      range
    );
    expect(result.revenue).toBe(0);
    expect(result.deliveredCount).toBe(0);
  });

  it('reconhece a venda na entrega, não no dia do pedido', () => {
    const delivered = { ...order, status: 'Entregue', date: new Date(2026, 8, 20), deliveryDate: new Date(2026, 9, 10) } as Order;
    const now = new Date(2026, 9, 22, 15, 0);
    const currentMonth = periodRange('month', now);
    const lastMonth = periodRange('lastMonth', now);
    const r1 = calculatePeriodResult([delivered], [product], [purchaseFio, purchaseEnchimento, purchaseOlhos], [], settings, currentMonth);
    expect(r1.revenue).toBe(180);
    const r2 = calculatePeriodResult([delivered], [product], [purchaseFio, purchaseEnchimento, purchaseOlhos], [], settings, lastMonth);
    expect(r2.revenue).toBe(0);
  });
});

describe('lucro de mês encerrado não muda depois', () => {
  const delivered = { ...order, status: 'Entregue', deliveryDate: new Date(2026, 9, 20) } as Order;
  const settled = {
    ...delivered,
    settlement: { date: new Date(2026, 9, 18), materialCost: 12, hours: 4, laborCost: 80, extraCosts: 5, totalCost: 97, profit: 83 }
  } as Order;
  const lots = [purchaseFio, purchaseEnchimento, purchaseOlhos];

  it('pedido com fechamento usa os custos gravados nele, iguais ao detalhe do pedido', () => {
    const result = calculatePeriodResult([settled], [product], lots, [], settings, range);
    expect(result.materialCost).toBe(12);
    expect(result.otherCosts).toBe(5);
    expect(result.laborCost).toBe(80);
    expect(result.grossProfit).toBe(settled.settlement!.profit);
    expect(result.estimatedCount).toBe(0);
  });

  it('aumentar o valor da hora, mudar a receita ou os preços de compra hoje não mexe no lucro já fechado', () => {
    const before = calculatePeriodResult([settled], [product], lots, [], settings, range);
    const pricier = lots.map(p => ({ ...p, unitCost: p.unitCost * 3 }));
    const biggerRecipe = { ...product, estimatedTime: 20, materials: product.materials.map(m => ({ ...m, quantityUsed: m.quantityUsed * 2 })) } as Product;
    const after = calculatePeriodResult([settled], [biggerRecipe], pricier, [], { ...settings, hourlyRate: 90 }, range);
    expect(after.profit).toBe(before.profit);
  });

  it('pedido antigo sem fechamento usa a estimativa de hoje e é contado como estimado', () => {
    const result = calculatePeriodResult([settled, { ...delivered, id: 'antigo' }], [product], lots, [], settings, range);
    expect(result.deliveredCount).toBe(2);
    expect(result.estimatedCount).toBe(1);
    expect(result.laborCost).toBe(80 + 100); // fechado: 80; estimado: 5h × R$20
  });
});

describe('groupByDue', () => {
  const today = new Date(2026, 9, 23, 15, 30);
  const open = (id: string, date: Date, over: Partial<Transaction> = {}) =>
    tx({ id, amount: 10, date, origin: 'manual', category: 'Outras', ...over });

  it('separa por faixa de vencimento, ignora pagos e outro tipo, e soma cada faixa', () => {
    const list = [
      open('atrasado', new Date(2026, 9, 22, 23, 59)),
      open('hoje', new Date(2026, 9, 23, 0, 0), { amount: 25 }),
      open('amanha', new Date(2026, 9, 24)),
      open('sete', new Date(2026, 9, 30)),
      open('oito', new Date(2026, 9, 31)),
      open('trinta', new Date(2026, 10, 22)),
      open('trinta-e-um', new Date(2026, 10, 23)),
      open('pago', new Date(2026, 9, 1), { paymentDate: new Date(2026, 9, 2) }),
      open('receita', new Date(2026, 9, 1), { type: 'receita' })
    ];
    const buckets = groupByDue(list, 'despesa', today);
    expect(buckets.map(b => [b.key, b.items.map(i => i.id)])).toEqual([
      ['late', ['atrasado']],
      ['today', ['hoje']],
      ['week', ['amanha', 'sete']],
      ['month', ['oito', 'trinta']],
      ['later', ['trinta-e-um']]
    ]);
    expect(buckets.find(b => b.key === 'today')?.total).toBe(25);
    expect(buckets.find(b => b.key === 'week')?.total).toBe(20);
  });

  it('retorna lista vazia quando não há nada em aberto', () => {
    expect(groupByDue([], 'receita', today)).toEqual([]);
  });

  it('não depende da hora do dia em "hoje"', () => {
    const lateNight = new Date(2026, 9, 23, 23, 59);
    expect(groupByDue([open('x', new Date(2026, 9, 23, 0, 1))], 'despesa', lateNight)[0].key).toBe('today');
  });
});
