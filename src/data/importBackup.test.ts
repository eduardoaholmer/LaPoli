import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from './db';
import { SETTINGS_ID, backupService } from './services';
import type { Order, Product, Settings } from '../types';
import type { Transaction } from '../types/financial';

const product = (id: string, name: string): Product =>
  ({ id, name, category: 'Amigurumi', materials: [], active: true, suggestedPrice: 10, usualPrice: 10, createdAt: new Date(), updatedAt: new Date() }) as unknown as Product;

const order = (over: Partial<Order> = {}): Order =>
  ({
    id: 'o1', clientName: 'Maria', status: 'Em produção', agreedPrice: 100, signalAmount: 30, paymentStatus: 'pendente',
    date: new Date(2026, 9, 1), deadline: new Date(2026, 9, 20), createdAt: new Date(), updatedAt: new Date(), ...over
  }) as Order;

const manual = (id: string, amount: number): Transaction => ({
  id, type: 'despesa', description: 'Agulhas', amount, category: 'Ferramentas', date: new Date(2026, 9, 3), paymentDate: new Date(2026, 9, 3),
  account: 'Pix', origin: 'manual', createdAt: new Date(), updatedAt: new Date()
});

const backup = (over: Record<string, unknown> = {}) => ({
  version: '1.1',
  exportDate: new Date().toISOString(),
  products: [product('novo', 'Coelho')],
  purchases: [],
  orders: [order({ id: 'o-novo', clientName: 'Ana' })],
  settings: { id: SETTINGS_ID, hourlyRate: 50 },
  transactions: [manual('t-novo', 15)],
  ...over
});

const snapshot = async () => ({
  products: (await db.products.toArray()).map(p => p.id),
  orders: (await db.orders.toArray()).map(o => o.id),
  transactions: (await db.transactions.toArray()).map(t => t.id),
  hourlyRate: (await db.settings.get(SETTINGS_ID))?.hourlyRate
});

beforeEach(async () => {
  await Promise.all([
    db.products.clear(), db.purchases.clear(), db.orders.clear(), db.settings.clear(), db.transactions.clear(),
    db.inspirations.clear(), db.inspirationFiles.clear()
  ]);
  await db.products.add(product('antigo', 'Leão'));
  await db.orders.add(order());
  await db.settings.add({ id: SETTINGS_ID, hourlyRate: 30 } as Settings);
  await db.transactions.add(manual('t-antigo', 20));
  vi.spyOn(backupService, 'createBackupBeforeImport').mockResolvedValue('backup.json');
});

afterEach(() => {
  vi.restoreAllMocks();
});

const before = { products: ['antigo'], orders: ['o1'], transactions: ['t-antigo'], hourlyRate: 30 };

describe('restaurar backup', () => {
  it('troca as cinco tabelas pelos dados do arquivo', async () => {
    await backupService.importData(JSON.stringify(backup()));
    expect(await snapshot()).toEqual({ products: ['novo'], orders: ['o-novo'], transactions: ['t-novo'], hourlyRate: 50 });
  });

  it('falha no meio da troca (depois de apagar produtos e compras) deixa a base anterior inteira', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(db.orders, 'bulkAdd').mockRejectedValueOnce(new Error('interrompido'));

    await expect(backupService.importData(JSON.stringify(backup()))).rejects.toThrow(/Nada foi alterado/);
    expect(await snapshot()).toEqual(before);
  });

  it('a troca acontece numa única transação com todas as tabelas', async () => {
    const spy = vi.spyOn(db, 'transaction');
    await backupService.importData(JSON.stringify(backup()));
    const rw = spy.mock.calls.filter(c => c[0] === 'rw');
    expect(rw).toHaveLength(1);
    expect((rw[0][1] as unknown as { name: string }[]).map(t => t.name).sort()).toEqual(['inspirationFiles', 'inspirations', 'orders', 'products', 'purchases', 'settings', 'transactions']);
  });

  it('backup 1.2 traz as referências; o vídeo de quem saiu do backup é apagado, o de quem ficou não', async () => {
    const ref = (id: string) => ({ id, title: `Ref ${id}`, platform: 'tiktok', url: 'https://www.tiktok.com/@a/video/1', createdAt: new Date(), updatedAt: new Date() });
    await db.inspirations.bulkAdd([ref('fica') as never, ref('sai') as never]);
    await db.inspirationFiles.bulkAdd([
      { id: 'fica', blob: new Blob(['a']), name: 'a.mp4', type: 'video/mp4' },
      { id: 'sai', blob: new Blob(['b']), name: 'b.mp4', type: 'video/mp4' }
    ]);
    await backupService.importData(JSON.stringify({ ...backup(), version: '1.2', inspirations: [ref('fica'), ref('nova')] }));
    expect((await db.inspirations.toArray()).map(r => r.id).sort()).toEqual(['fica', 'nova']);
    expect((await db.inspirationFiles.toArray()).map(f => f.id)).toEqual(['fica']);
  });

  it('backup antigo (sem referências) não apaga as referências deste aparelho', async () => {
    await db.inspirations.add({ id: 'r1', title: 'Ref', platform: 'instagram', createdAt: new Date(), updatedAt: new Date() });
    await backupService.importData(JSON.stringify(backup()));
    expect(await db.inspirations.count()).toBe(1);
  });

  it('o backup exportado é 1.2 e leva as referências', async () => {
    await db.inspirations.add({ id: 'r1', title: 'Ref', platform: 'instagram', createdAt: new Date(), updatedAt: new Date() });
    const data = JSON.parse(await backupService.exportData());
    expect(data.version).toBe('1.2');
    expect(data.inspirations.map((r: { id: string }) => r.id)).toEqual(['r1']);
  });
});

describe('validação de cada registro', () => {
  const cases: [string, Record<string, unknown>, RegExp][] = [
    ['pedido sem valor combinado', { orders: [order({ agreedPrice: undefined as unknown as number })] }, /1º pedido.*valor combinado/],
    ['pedido com prazo inválido', { orders: [order({ deadline: 'ontem' as unknown as Date })] }, /1º pedido.*prazo/],
    ['compra sem data', { purchases: [{ id: 'c1', material: 'Fio', totalPaid: 10 }] }, /1ª compra.*data/],
    ['produto sem materiais', { products: [{ id: 'p1', name: 'Leão' }] }, /1º produto.*materiais/],
    ['lançamento com tipo desconhecido', { transactions: [{ ...manual('t1', 10), type: 'transferencia' }] }, /1º lançamento.*tipo/],
    ['lançamento com valor em texto', { transactions: [{ ...manual('t1', 10), amount: '10' }] }, /1º lançamento.*valor/],
    ['registro sem id', { orders: [order({ id: '' })] }, /1º pedido não tem identificação/],
    ['ids repetidos', { transactions: [manual('t1', 10), manual('t1', 20)] }, /2º lançamento repete/],
    ['registro que não é objeto', { products: ['Leão'] }, /1º produto está danificado/],
    ['referência de rede desconhecida', { version: '1.2', inspirations: [{ id: 'r1', title: 'x', platform: 'orkut', createdAt: new Date() }] }, /1ª referência.*rede/]
  ];

  it.each(cases)('rejeita %s antes de apagar qualquer coisa', async (_name, over, message) => {
    const data = backup(over);
    const validation = await backupService.validateBackup(data);
    expect(validation.valid).toBe(false);
    expect(validation.error).toMatch(message);

    await expect(backupService.importData(JSON.stringify(data))).rejects.toThrow(message);
    expect(backupService.createBackupBeforeImport).not.toHaveBeenCalled();
    expect(await snapshot()).toEqual(before);
  });

  it('aceita backup antigo sem campos opcionais (1.0, sem lançamentos)', async () => {
    const old = backup({ version: '1.0', transactions: undefined, purchases: [{ id: 'c1', material: 'Fio', totalPaid: 10, date: '2026-10-01T03:00:00.000Z' }] });
    expect(await backupService.validateBackup(old)).toEqual({ valid: true });
  });
});
