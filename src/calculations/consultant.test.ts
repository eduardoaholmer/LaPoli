import { describe, it, expect } from 'vitest';
import { ask, findHelp, normalize, parsePeriod, type ConsultData } from './consultant';
import { formatCurrency } from './index';
import { HELP } from './consultantHelp';
import type { Order, Product, Purchase, Settings } from '../types';
import type { Transaction } from '../types/financial';

const NOW = new Date(2026, 11, 10, 14, 0); // 10/12/2026, quinta à tarde
const d = (month: number, day: number) => new Date(2026, month, day, 12);

const settings = { hourlyRate: 20, desiredProfitMargin: 40, defaultSignalPercent: 50, hoursPerDay: 3, openingCash: 100 } as Settings;

const purchase = (p: Partial<Purchase> & Pick<Purchase, 'id' | 'material' | 'quantityRemaining' | 'unitCost'>): Purchase =>
  ({
    date: d(10, 1),
    type: 'fio',
    unit: 'gramas',
    quantityPurchased: 500,
    percentUsed: 0,
    totalPaid: 50,
    minStock: 0,
    status: 'disponível',
    paymentStatus: 'quitado',
    createdAt: d(10, 1),
    updatedAt: d(10, 1),
    ...p
  }) as Purchase;

const purchases: Purchase[] = [
  purchase({ id: 'rosa', material: 'Barbante nº 4', color: 'Rosa', quantityRemaining: 300, unitCost: 0.1, minStock: 100, packageName: 'novelo', packageSize: 100 }),
  purchase({ id: 'azul', material: 'Barbante nº 4', color: 'Azul', quantityRemaining: 80, unitCost: 0.1, minStock: 100, packageName: 'novelo', packageSize: 100 }),
  purchase({ id: 'ench', material: 'Enchimento', type: 'enchimento', quantityRemaining: 50, unitCost: 0.05, minStock: 100 })
];

const product = (p: Partial<Product> & Pick<Product, 'id' | 'name' | 'usualPrice'>): Product =>
  ({
    category: 'Amigurumi',
    description: '',
    size: '',
    suggestedPrice: 0,
    active: true,
    materials: [],
    createdAt: d(0, 1),
    updatedAt: d(0, 1),
    ...p
  }) as Product;

const mat = (material: string, quantityUsed: number) => ({ id: material, materialId: material, material, type: 'fio' as const, unit: 'gramas', quantityUsed, unitCost: 0, totalCost: 0 });

const products: Product[] = [
  // custo: 10 + 1,5 + 4 h × 20 + 2 = 93,50 → margem 22% (abaixo da meta de 40%)
  product({ id: 'coelho', name: 'Coelho Amigurumi', usualPrice: 120, estimatedTime: 4, otherCosts: 2, materials: [mat('Barbante nº 4', 100), mat('Enchimento', 30)], pattern: 'C1: 6 pb no AM (6)\nC2: 6 aum (12)\nC3: (1 pb, 1 aum) x6 (18)\nC4: 18 pb (18)' }),
  // custo: 15 + 2 + 6 h × 20 = 137 → prejuízo
  product({ id: 'urso', name: 'Urso Amigurumi', usualPrice: 100, estimatedTime: 6, materials: [mat('Barbante nº 4', 150), mat('Enchimento', 40)] }),
  // custo: 2 + 0,5 h × 20 = 12 → margem 60%
  product({ id: 'chaveiro', name: 'Chaveiro Coração', category: 'Chaveiro', usualPrice: 30, estimatedTime: 0.5, materials: [mat('Barbante nº 4', 20)] })
];

const order = (o: Partial<Order> & Pick<Order, 'id' | 'clientName' | 'product' | 'status' | 'agreedPrice'>): Order =>
  ({
    clientPhone: '',
    quantity: 1,
    deadline: d(11, 20),
    signalAmount: o.agreedPrice / 2,
    remainingBalance: o.agreedPrice / 2,
    paymentStatus: 'pendente',
    needsMaterialPurchase: false,
    materialsPurchased: true,
    date: d(10, 25),
    createdAt: d(10, 25),
    updatedAt: d(10, 25),
    ...o
  }) as Order;

const orders: Order[] = [
  order({
    id: 'o1',
    clientName: 'Ana Souza',
    product: 'Coelho Amigurumi',
    productId: 'coelho',
    status: 'Em produção',
    agreedPrice: 120,
    deadline: d(11, 8), // 2 dias atrasado
    paymentStatus: 'sinal pago',
    signalPaymentDate: d(11, 1),
    progress: { step: 2, piece: 1, count: 3, stepSeconds: 0, done: [], updatedAt: d(11, 9) }
  }),
  order({ id: 'o2', clientName: 'Beatriz Lima', product: 'Urso Amigurumi', productId: 'urso', status: 'Sinal recebido', agreedPrice: 100, deadline: d(11, 14), paymentStatus: 'sinal pago', signalPaymentDate: d(11, 2) }),
  order({
    id: 'o3',
    clientName: 'Ana Souza',
    product: 'Chaveiro Coração',
    productId: 'chaveiro',
    quantity: 2,
    status: 'Entregue',
    agreedPrice: 60,
    deadline: d(11, 5),
    deliveryDate: d(11, 5),
    paymentStatus: 'pago',
    signalPaymentDate: d(11, 5),
    finalPaymentDate: d(11, 5),
    settlement: { date: d(11, 5), materialCost: 4, hours: 1, laborCost: 20, extraCosts: 0, totalCost: 24, profit: 36 }
  }),
  order({ id: 'o4', clientName: 'Carla Dias', product: 'Coelho Amigurumi', productId: 'coelho', status: 'Entregue', agreedPrice: 120, deadline: d(10, 20), deliveryDate: d(10, 20), paymentStatus: 'sinal pago', signalPaymentDate: d(10, 10) }),
  order({ id: 'o5', clientName: 'Daniela', product: 'Chaveiro Coração', productId: 'chaveiro', status: 'Cancelado', agreedPrice: 30, paymentStatus: 'cancelado' })
];

const tx = (t: Partial<Transaction> & Pick<Transaction, 'id' | 'type' | 'amount' | 'date' | 'origin'>): Transaction => ({
  description: '',
  category: 'Outros',
  account: 'Pix',
  createdAt: t.date,
  updatedAt: t.date,
  ...t
});

const transactions: Transaction[] = [
  tx({ id: 't1', type: 'receita', amount: 60, date: d(11, 1), paymentDate: d(11, 1), origin: 'pedido_sinal', originId: 'o1' }),
  tx({ id: 't2', type: 'receita', amount: 60, date: d(11, 5), paymentDate: d(11, 5), origin: 'pedido_saldo', originId: 'o3' }),
  tx({ id: 't3', type: 'despesa', amount: 50, date: d(10, 15), paymentDate: d(10, 15), origin: 'compra', description: 'Barbante (1/3)', installmentNumber: 1, totalInstallments: 3 }),
  tx({ id: 't4', type: 'despesa', amount: 20, date: d(11, 3), paymentDate: d(11, 3), origin: 'manual', description: 'Embalagens', category: 'Embalagem' }),
  tx({ id: 't5', type: 'despesa', amount: 25, date: d(11, 20), origin: 'compra', description: 'Barbante', installmentNumber: 2, totalInstallments: 3 }),
  tx({ id: 't6', type: 'despesa', amount: 40, date: d(11, 5), origin: 'manual', description: 'Aluguel da feira', category: 'Feira' })
];

const data: ConsultData = { products, purchases, orders, transactions, settings };
const q = (text: string, extra: Partial<ConsultData> = {}) => ask(text, { ...data, ...extra }, NOW);
const all = (a: ReturnType<typeof ask>) => [a.text, ...(a.items ?? []), a.note ?? ''].join('\n');

describe('texto e período da pergunta', () => {
  it('normaliza acentos, maiúsculas e pontuação', () => {
    expect(normalize('  Quanto é o LUCRO de Março?! ')).toBe('quanto e o lucro de marco');
  });

  it('entende mês pelo nome, mês passado, este mês e ano', () => {
    const nov = parsePeriod('lucro de novembro', NOW);
    expect(nov?.phrase).toBe('em novembro');
    expect(nov?.range.start).toEqual(new Date(2026, 10, 1));
    expect(nov?.range.end.getDate()).toBe(30);
    expect(parsePeriod('mes passado', NOW)?.range.start).toEqual(new Date(2026, 10, 1));
    expect(parsePeriod('este mes', NOW)?.phrase).toBe('neste mês');
    expect(parsePeriod('dezembro de 2025', NOW)?.range.start).toEqual(new Date(2025, 11, 1));
    expect(parsePeriod('esse ano', NOW)?.phrase).toBe('em 2026');
    expect(parsePeriod('quanto tenho', NOW)).toBeNull();
  });
});

describe('pedidos', () => {
  it('lista os atrasados', () => {
    const a = q('Quais pedidos estão atrasados?');
    expect(a.topic).toBe('late');
    expect(a.text).toBe('1 pedido atrasado:');
    expect(a.items?.[0]).toContain('Ana Souza · Coelho Amigurumi');
    expect(a.items?.[0]).toContain('há 2 dias');
    expect(a.links?.[0].to).toBe('/orders/o1');
  });

  it('lista as entregas da semana e lembra dos atrasados', () => {
    const a = q('O que tenho para entregar esta semana?');
    expect(a.topic).toBe('due');
    expect(a.items).toHaveLength(1);
    expect(a.items?.[0]).toContain('Beatriz Lima');
    expect(a.note).toContain('1 pedido está atrasado');
  });

  it('conta os pedidos em produção', () => {
    const a = q('Quantos pedidos estão em produção?');
    expect(a.topic).toBe('orders');
    expect(a.text).toBe('2 pedidos em produção.');
  });

  it('mostra a situação de uma cliente pelo primeiro nome', () => {
    const a = q('Como estão os pedidos da Ana?');
    expect(a.topic).toBe('client');
    expect(a.text).toBe('Ana Souza: 2 pedidos, 1 em andamento.');
    expect(a.items?.[0]).toContain('Coelho Amigurumi · Em produção · atrasado 2 dias');
    expect(a.items?.[0]).toContain('modo crochê: C3, passo 3 de 4');
    expect(a.links?.map(l => l.to)).toEqual(['/orders/o1', '/croche/pedido/o1']);
  });

  it('a cor no estoque não é confundida com uma cliente de mesmo nome', () => {
    const withRosa = [...orders, order({ id: 'o6', clientName: 'Rosa Lima', product: 'Chaveiro Coração', status: 'Orçamento enviado', agreedPrice: 30 })];
    expect(q('Tenho barbante rosa?', { orders: withRosa }).topic).toBe('stock');
    expect(q('Qual o prazo do pedido da Rosa?', { orders: withRosa }).topic).toBe('client');
  });

  it('diz onde parei no modo crochê', () => {
    const a = q('Onde parei?');
    expect(a.topic).toBe('progress');
    expect(a.text).toContain('Coelho Amigurumi (pedido de Ana Souza)');
    expect(a.text).toContain('C3, passo 3 de 4, contador em 3');
    expect(a.links?.[0].to).toBe('/croche/pedido/o1');
  });

  it('ranqueia as clientes pelo que já compraram', () => {
    const a = q('Quem são minhas melhores clientes?');
    expect(a.topic).toBe('clients');
    expect(a.text).toContain('3 clientes'); // quem só cancelou não conta
    expect(a.items?.[0]).toContain('Carla Dias');
  });
});

describe('dinheiro', () => {
  it('soma o que falta receber, inclusive de pedido entregue', () => {
    const a = q('Quanto tenho a receber?');
    expect(a.topic).toBe('receivable');
    expect(a.text).toBe(`Você tem ${formatCurrency(170)} a receber de 3 pedidos.`);
    expect(a.note).toContain('1 pedido já foi entregue e ainda não foi pago');
  });

  it('o que uma cliente deve', () => {
    const a = q('Quanto a Ana me deve?');
    expect(a.topic).toBe('receivable');
    expect(a.text).toBe(`Ana Souza deve ${formatCurrency(60)}.`);
  });

  it('contas a pagar, com as vencidas', () => {
    const a = q('Quanto tenho para pagar?');
    expect(a.topic).toBe('payable');
    expect(a.text).toBe(`Você tem ${formatCurrency(65)} a pagar; ${formatCurrency(40)} já venceu.`);
    expect(a.items?.some(i => i.includes('Barbante (2/3)'))).toBe(true);
  });

  it('lucro do mês, com o que fica para você', () => {
    const a = q('Qual foi meu lucro este mês?');
    expect(a.topic).toBe('profit');
    expect(a.text.startsWith('Neste mês: lucro de')).toBe(true);
    expect(a.items?.[0]).toBe(`Faturamento: ${formatCurrency(60)} (1 pedido entregue)`);
  });

  it('faturamento de um mês pelo nome', () => {
    const a = q('Quanto faturei em novembro?');
    expect(a.topic).toBe('revenue');
    expect(a.text).toBe(`Em novembro você faturou ${formatCurrency(120)} com 1 pedido entregue.`);
  });

  it('saldo do caixa', () => {
    const a = q('Qual o saldo do caixa?');
    expect(a.topic).toBe('cash');
    expect(a.text).toBe(`Saldo em caixa hoje: ${formatCurrency(150)}.`);
  });

  it('gastos do mês', () => {
    const a = q('Quanto gastei este mês?');
    expect(a.topic).toBe('expenses');
    expect(a.items).toEqual([`Embalagem: ${formatCurrency(20)}`]);
  });

  it('ganho por hora dos pedidos fechados', () => {
    const a = q('Quantas horas trabalhei este mês?');
    expect(a.topic).toBe('hours');
    expect(a.items?.[1]).toBe(`Ganho por hora (lucro + seu trabalho): ${formatCurrency(56)}`);
  });

  it('valores das configurações', () => {
    const a = q('Qual o valor da minha hora?');
    expect(a.topic).toBe('settings');
    expect(a.text).toContain(formatCurrency(20));
  });
});

describe('estoque', () => {
  it('quanto tem de um material numa cor', () => {
    const a = q('Quanto tenho de barbante rosa?');
    expect(a.topic).toBe('stock');
    expect(a.text).toContain('Barbante nº 4 Rosa: 3 novelos · 300 g');
    expect(a.links?.[0].to).toBe('/stock/barbante%20n%C2%BA%204');
  });

  it('avisa quando a cor pedida não existe', () => {
    const a = q('Tenho barbante verde?');
    expect(a.topic).toBe('stock');
    expect(a.note).toBe('Não achei verde neste material.');
  });

  it('o que está acabando', () => {
    const a = q('O que está acabando no estoque?');
    expect(a.topic).toBe('stock');
    expect(all(a)).toContain('Enchimento');
    expect(all(a)).toContain('Azul');
  });

  it('lista de compras', () => {
    const a = q('O que preciso comprar?');
    expect(a.topic).toBe('shopping');
    expect(a.items?.length).toBeGreaterThan(0);
    expect(a.links?.[0].to).toBe('/stock?tab=compras');
  });

  it('quantas peças dá para fazer com o estoque livre', () => {
    // barbante: 380 g − 250 g reservados para os pedidos em produção = 130 g → 6 chaveiros de 20 g
    const a = q('Quantas peças de chaveiro dá pra fazer?');
    expect(a.topic).toBe('pieces');
    expect(a.text).toBe('Dá para fazer 6 peças de Chaveiro Coração com o estoque livre.');
  });
});

describe('produtos', () => {
  it('custo, preço e margem de um produto', () => {
    const a = q('Quanto custa o coelho?');
    expect(a.topic).toBe('product');
    expect(a.text).toBe(`Coelho Amigurumi custa ${formatCurrency(93.5)} para fazer e você cobra ${formatCurrency(120)}: lucro de ${formatCurrency(26.5)} (margem 22%).`);
    expect(a.note).toBe('Abaixo da meta de 40% de margem.');
  });

  it('produtos no prejuízo e abaixo da meta', () => {
    const a = q('Quais produtos estão no prejuízo?');
    expect(a.topic).toBe('loss');
    expect(a.text).toBe('1 produto no prejuízo e 1 abaixo da meta de 40% de margem.');
    expect(a.items?.[0]).toContain('Urso Amigurumi');
  });

  it('mais vendidos', () => {
    const a = q('Qual o produto mais vendido?');
    expect(a.topic).toBe('best');
    expect(a.items?.[0]).toContain('Chaveiro Coração: 2 peças');
  });
});

describe('como usar', () => {
  it.each([
    ['Como faço backup?', 'help:backup'],
    ['Como cancelo um pedido?', 'help:cancelar-pedido'],
    ['Como uso o pedal?', 'help:pedal'],
    ['como coloco senha no app', 'help:senha'],
    ['Como importo uma receita em PDF?', 'help:receita'],
    ['Como salvo um vídeo do Instagram?', 'help:referencias'],
    ['Como uso no relógio?', 'help:relogio'],
    ['Como faço a etiqueta com QR?', 'help:etiqueta'],
    ['Como registro uma perda de material?', 'help:perda'],
    ['Como lanço uma despesa?', 'help:despesa'],
    ['Como instalo no iPhone?', 'help:instalar'],
    ['Como apagar os dados de exemplo?', 'help:exemplos'],
    ['Como mudo o valor da minha hora?', 'help:valor-hora'],
    ['Como funciona a lista de compras?', 'help:lista-compras'],
    ['Como registro que a cliente pagou o sinal?', 'help:pagamento'],
    ['Como faço um pedido novo?', 'help:novo-pedido'],
    ['Qual a diferença entre caixa e lucro?', 'help:caixa-lucro'],
    ['Como restauro o backup no celular novo?', 'help:restaurar']
  ])('%s', (question, topic) => {
    expect(q(question).topic).toBe(topic);
  });

  it('uma pergunta "como vejo" com dado claro mostra o dado', () => {
    expect(q('Onde vejo quem me deve?').topic).toBe('receivable');
  });

  it('cada tópico de ajuda tem resposta e link para uma tela que existe', () => {
    const routes = /^\/(orders|products|stock|financeiro|settings|croche)/;
    HELP.forEach(h => {
      expect(h.text.length).toBeGreaterThan(10);
      (h.links ?? []).forEach(l => expect(l.to).toMatch(routes));
    });
    expect(findHelp('qualquer coisa sem assunto')).toBeNull();
  });

  it('explica um ponto do glossário', () => {
    const a = q('O que é pb?');
    expect(a.topic).toBe('glossary');
    expect(a.text.startsWith('Ponto baixo (pb):')).toBe(true);
  });
});

describe('conversa', () => {
  it('resumo geral', () => {
    const a = q('Como estão as coisas?');
    expect(a.topic).toBe('overview');
    expect(a.text).toBe('Você tem 2 pedidos em andamento.');
    expect(all(a)).toContain('1 pedido atrasado: Ana Souza');
  });

  it('cumprimento responde com o resumo', () => {
    const a = q('Bom dia');
    expect(a.topic).toBe('greeting');
    expect(a.text.startsWith('Boa tarde!')).toBe(true);
  });

  it('pergunta fora do assunto sugere o que perguntar', () => {
    const a = q('asdf qwerty');
    expect(a.topic).toBe('unknown');
    expect(a.followUps?.length).toBeGreaterThan(0);
  });

  it('sem dados não quebra', () => {
    const empty: ConsultData = { products: [], purchases: [], orders: [], transactions: [], settings };
    ['Como estão as coisas?', 'Quanto tenho a receber?', 'O que preciso comprar?', 'Onde parei?', 'Qual foi meu lucro?', 'Quanto tenho de barbante?', 'Quais produtos estão no prejuízo?'].forEach(text => {
      expect(() => ask(text, empty, NOW)).not.toThrow();
    });
  });
});
