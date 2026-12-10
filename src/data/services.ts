import { db } from './db';
import type { Product, Purchase, Order, Settings, Reference } from '../types';
import type { Transaction } from '../types/financial';
import { generateId } from '../types';
import { formatDate } from '../calculations';
import { removeTransactionsFor, syncOrderTransactions, syncPurchaseTransactions } from './financeSync';
import { isLoginPending, withoutCloudFields } from './cloudStash';
import { findRecordProblem } from './backupValidation';

export const productService = {
  async getAll(): Promise<Product[]> {
    return await db.products.toArray();
  },

  async getById(id: string): Promise<Product | undefined> {
    return await db.products.get(id);
  },

  async create(product: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>): Promise<Product> {
    const now = new Date();
    const newProduct: Product = {
      ...product,
      id: generateId(),
      createdAt: now,
      updatedAt: now
    };
    await db.products.add(newProduct);
    return newProduct;
  },

  async update(id: string, updates: Partial<Product>): Promise<void> {
    await db.products.update(id, {
      ...updates,
      updatedAt: new Date()
    });
  },

  async delete(id: string): Promise<void> {
    // Verificar se há pedidos usando este produto
    const orders = await db.orders.where('productId').equals(id).toArray();
    if (orders.length > 0) {
      throw new Error(`Não é possível excluir este produto pois existem ${orders.length} pedido(s) vinculado(s).`);
    }
    await db.products.delete(id);
  },

  async deleteAllExamples(): Promise<void> {
    const examples = await db.products.filter(p => p.isExample === true).toArray();
    await db.products.bulkDelete(examples.map(p => p.id));
  }
};

export const purchaseService = {
  async getAll(): Promise<Purchase[]> {
    return await db.purchases.toArray();
  },

  async getById(id: string): Promise<Purchase | undefined> {
    return await db.purchases.get(id);
  },

  async create(purchase: Omit<Purchase, 'id' | 'createdAt' | 'updatedAt'>): Promise<Purchase> {
    const now = new Date();
    const newPurchase: Purchase = {
      ...purchase,
      id: generateId(),
      createdAt: now,
      updatedAt: now
    };
    await db.purchases.add(newPurchase);
    await syncPurchaseTransactions(newPurchase);
    return newPurchase;
  },

  async update(id: string, updates: Partial<Purchase>): Promise<void> {
    const before = await db.purchases.get(id);
    await db.purchases.update(id, {
      ...updates,
      updatedAt: new Date()
    });
    const updated = await db.purchases.get(id);
    if (updated) await syncPurchaseTransactions(updated, before?.paymentStatus);
  },

  async delete(id: string): Promise<void> {
    // Verificar se há produtos usando esta compra
    const products = await db.products.toArray();
    const productsUsingPurchase = products.filter(p =>
      p.materials.some(m => m.purchaseId === id)
    );

    if (productsUsingPurchase.length > 0) {
      throw new Error(`Não é possível excluir esta compra pois existem ${productsUsingPurchase.length} produto(s) usando este material.`);
    }

    await db.purchases.delete(id);
    await removeTransactionsFor(id);
  },

  async deleteAllExamples(): Promise<void> {
    const examples = await db.purchases.filter(p => p.isExample === true).toArray();
    await db.purchases.bulkDelete(examples.map(p => p.id));
    await Promise.all(examples.map(p => removeTransactionsFor(p.id)));
  }
};

export interface DeletedOrder {
  order: Order;
  transactions: Transaction[];
}

export const orderService = {
  async getAll(): Promise<Order[]> {
    return await db.orders.toArray();
  },

  async getById(id: string): Promise<Order | undefined> {
    return await db.orders.get(id);
  },

  async create(order: Omit<Order, 'id' | 'createdAt' | 'updatedAt'>): Promise<Order> {
    const now = new Date();
    const newOrder: Order = {
      ...order,
      id: generateId(),
      createdAt: now,
      updatedAt: now
    };
    await db.orders.add(newOrder);
    await syncOrderTransactions(newOrder);
    return newOrder;
  },

  async update(id: string, updates: Partial<Order>): Promise<void> {
    await db.orders.update(id, {
      ...updates,
      updatedAt: new Date()
    });
    const updated = await db.orders.get(id);
    if (updated) await syncOrderTransactions(updated);
  },

  /**
   * Exclui o pedido e os lançamentos dele. Devolve o necessário para "Desfazer": o pedido como estava,
   * com o mesmo id, para as saídas de material (que guardam o id do pedido) continuarem ligadas a ele.
   */
  async delete(id: string): Promise<DeletedOrder | undefined> {
    return db.transaction('rw', db.orders, db.transactions, async () => {
      const order = await db.orders.get(id);
      const transactions = await db.transactions.where('originId').equals(id).toArray();
      await db.orders.delete(id);
      await removeTransactionsFor(id);
      return order && { order, transactions };
    });
  },

  /** "Desfazer" da exclusão: o pedido volta com o mesmo id e a mesma data de criação, e os lançamentos também. */
  async restore(deleted: DeletedOrder): Promise<void> {
    await db.transaction('rw', db.orders, db.transactions, async () => {
      await db.orders.put(deleted.order);
      if (deleted.transactions.length) await db.transactions.bulkPut(deleted.transactions);
      await syncOrderTransactions(deleted.order);
    });
  },

  async deleteAllExamples(): Promise<void> {
    const examples = await db.orders.filter(o => o.isExample === true).toArray();
    await db.orders.bulkDelete(examples.map(o => o.id));
    await Promise.all(examples.map(o => removeTransactionsFor(o.id)));
  }
};

export const transactionService = {
  async getAll(): Promise<Transaction[]> {
    return await db.transactions.toArray();
  },

  async create(t: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt' | 'origin' | 'originId'>): Promise<Transaction> {
    const now = new Date();
    const newTransaction: Transaction = {
      ...t,
      id: generateId(),
      origin: 'manual',
      createdAt: now,
      updatedAt: now
    };
    await db.transactions.add(newTransaction);
    return newTransaction;
  },

  /** Automáticos só aceitam marcar/desmarcar `paymentDate` (pago/recebido); o resto se edita na origem. */
  async update(id: string, updates: Partial<Transaction>): Promise<void> {
    const existing = await db.transactions.get(id);
    if (!existing) return;

    if (existing.origin !== 'manual') {
      const onlyPaymentDate = Object.keys(updates).length > 0 && Object.keys(updates).every(k => k === 'paymentDate');
      if (!onlyPaymentDate) {
        throw new Error('Este lançamento foi gerado automaticamente. Edite o pedido ou a compra de origem.');
      }
      await db.transactions.update(id, { paymentDate: updates.paymentDate, updatedAt: new Date() });
      return;
    }

    await db.transactions.update(id, { ...updates, updatedAt: new Date() });
  },

  async delete(id: string): Promise<void> {
    const existing = await db.transactions.get(id);
    if (existing && existing.origin !== 'manual') {
      throw new Error('Este lançamento foi gerado automaticamente. Exclua o pedido ou a compra de origem.');
    }
    await db.transactions.delete(id);
  }
};

/**
 * Id das configurações. Na nuvem (Dexie Cloud) um id comum vale para o banco inteiro, de todas as contas:
 * com "default", só a primeira conta que gravou podia mudar as configurações, e nas outras a alteração
 * era desfeita pela sincronização. Com "#" na frente o id é privado, uma cópia por conta.
 */
export const SETTINGS_ID = '#default';

export const settingsService = {
  async get(): Promise<Settings | undefined> {
    const current = await db.settings.get(SETTINGS_ID);
    if (current) return current;
    // configurações gravadas com o id antigo ("default"): passam para o id privado
    return db.transaction('rw', db.settings, async () => {
      const rows = await db.settings.toArray();
      const found = rows.find(r => r.id === SETTINGS_ID) ?? rows[0];
      if (!found || found.id === SETTINGS_ID) return found;
      const migrated: Settings = { ...withoutCloudFields(found), id: SETTINGS_ID };
      await db.settings.put(migrated);
      await db.settings.delete(found.id!);
      return migrated;
    });
  },

  async create(settings: Omit<Settings, 'id'>): Promise<Settings> {
    const now = new Date();
    const newSettings: Settings = {
      ...settings,
      id: SETTINGS_ID,
      createdAt: now,
      updatedAt: now
    };
    // put (e não add): várias telas pedem as configurações padrão ao mesmo tempo na primeira abertura
    await db.settings.put(newSettings);
    return newSettings;
  },

  async update(updates: Partial<Settings>): Promise<void> {
    const existing = await this.get();
    if (existing) {
      // a tela manda o registro inteiro: o id e os campos da sincronização não mudam
      const { id: _id, ...changes } = withoutCloudFields(updates);
      await db.settings.update(SETTINGS_ID, {
        ...changes,
        updatedAt: new Date()
      });
    } else {
      await this.create(updates as Omit<Settings, 'id'>);
    }
  },

  _initializing: undefined as Promise<Settings> | undefined,

  async initializeDefault(): Promise<Settings> {
    // uma única criação por vez, mesmo que várias telas chamem juntas
    if (!this._initializing) {
      this._initializing = this._initializeDefault().finally(() => {
        this._initializing = undefined;
      });
    }
    return this._initializing;
  },

  async _initializeDefault(): Promise<Settings> {
    const existing = await this.get();
    if (existing) return existing;
    // entrando na nuvem com o banco vazio: as padrão não são gravadas, senão subiriam por cima das da conta
    const pending = await isLoginPending();

    const defaultSettings: Omit<Settings, 'id'> = {
      hourlyRate: 30,
      defaultSignalPercent: 50,
      desiredProfitMargin: 30,
      productCategories: ['Amigurumi', 'Chaveiro', 'Bolsa', 'Acessório', 'Outro'],
      materialTypes: ['fio', 'linha', 'enchimento', 'olhos', 'botão', 'argola', 'embalagem', 'acessório', 'outro'],
      units: ['gramas', 'metros', 'unidades', 'centímetros'],
      paymentMethods: ['Pix', 'Cartão de crédito', 'Cartão de débito', 'Dinheiro', 'Transferência'],
      orderStatuses: [
        'Cliente escolhendo o produto',
        'Orçamento enviado',
        'Aguardando pagamento do sinal',
        'Sinal recebido',
        'Aguardando compra de materiais',
        'Materiais comprados',
        'Em produção',
        'Produção concluída',
        'Aguardando entrega',
        'Entregue',
        'Cancelado'
      ],
      purchaseStatuses: ['disponível', 'parcialmente usado', 'esgotado', 'reservado'],
      suppliers: [],
      openingCash: 0,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    if (pending) return { ...defaultSettings, id: SETTINGS_ID };
    return await this.create(defaultSettings);
  }
};

export const backupService = {
  async exportData(): Promise<string> {
    const [products, purchases, orders, settings, transactions, inspirations] = await Promise.all([
      productService.getAll(),
      purchaseService.getAll(),
      orderService.getAll(),
      settingsService.get(),
      transactionService.getAll(),
      db.inspirations.toArray()
    ]);

    // sem os campos da sincronização: o backup vale para qualquer conta (ou para nenhuma)
    const clean = <T extends object>(rows: T[]) => rows.map(withoutCloudFields);
    const data = {
      version: '1.2',
      exportDate: new Date().toISOString(),
      products: clean(products),
      purchases: clean(purchases),
      orders: clean(orders),
      settings: settings && withoutCloudFields(settings),
      transactions: clean(transactions),
      // referências sem o vídeo (o arquivo fica no aparelho)
      inspirations: clean(inspirations)
    };

    return JSON.stringify(data, null, 2);
  },

  async validateBackup(data: any): Promise<{ valid: boolean; error?: string }> {
    if (!data || typeof data !== 'object') {
      return { valid: false, error: 'Arquivo inválido: não é um objeto JSON válido' };
    }

    if (!data.version) {
      return { valid: false, error: 'Arquivo inválido: versão não especificada' };
    }

    if (!['1.0', '1.1', '1.2'].includes(data.version)) {
      return { valid: false, error: `Versão incompatível: esperado 1.0, 1.1 ou 1.2, recebido ${data.version}` };
    }

    if (!Array.isArray(data.products)) {
      return { valid: false, error: 'Arquivo inválido: produtos não é um array' };
    }

    if (!Array.isArray(data.purchases)) {
      return { valid: false, error: 'Arquivo inválido: compras não é um array' };
    }

    if (!Array.isArray(data.orders)) {
      return { valid: false, error: 'Arquivo inválido: pedidos não é um array' };
    }

    if (data.transactions !== undefined && !Array.isArray(data.transactions)) {
      return { valid: false, error: 'Arquivo inválido: lançamentos não é um array' };
    }

    if (data.inspirations !== undefined && !Array.isArray(data.inspirations)) {
      return { valid: false, error: 'Arquivo inválido: referências não é um array' };
    }

    if (!data.settings || typeof data.settings !== 'object' || Array.isArray(data.settings)) {
      return { valid: false, error: 'Arquivo inválido: configurações não encontradas' };
    }

    // cada registro, antes de qualquer coisa ser apagada
    const problem = findRecordProblem(data);
    if (problem) return { valid: false, error: problem };

    return { valid: true };
  },

  async createBackupBeforeImport(): Promise<string> {
    const backup = await this.exportData();
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `lapoli-backup-before-import-${timestamp}.json`;
    
    const blob = new Blob([backup], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    
    return filename;
  },

  /**
   * Troca todos os dados pelos do backup. Tudo é conferido antes, e a troca das cinco tabelas acontece numa
   * única transação: se algo falhar, ou o app for fechado no meio, o banco continua exatamente como estava.
   */
  async importData(jsonString: string): Promise<void> {
    let data: any;
    try {
      data = JSON.parse(jsonString);
    } catch {
      throw new Error('Arquivo JSON inválido ou corrompido');
    }

    const validation = await this.validateBackup(data);
    if (!validation.valid) {
      throw new Error(validation.error);
    }

    // registros de outra conta (ou de antes do login) passam a ser da conta atual
    const clean = <T extends object>(rows: T[]): T[] => rows.map(withoutCloudFields);
    const products: Product[] = clean(data.products);
    const purchases: Purchase[] = clean(data.purchases);
    const orders: Order[] = clean(data.orders);
    const transactions: Transaction[] | undefined = Array.isArray(data.transactions) ? clean(data.transactions) : undefined;
    // backup antigo, sem referências: as referências deste aparelho ficam como estão
    const inspirations: Reference[] | undefined = Array.isArray(data.inspirations) ? clean(data.inspirations) : undefined;
    const settings: Settings = { ...withoutCloudFields(data.settings as Settings), id: SETTINGS_ID };

    // Criar backup automático antes de importar
    await this.createBackupBeforeImport();

    try {
      await db.transaction('rw', [db.products, db.purchases, db.orders, db.settings, db.transactions, db.inspirations, db.inspirationFiles], async () => {
        await db.products.clear();
        await db.purchases.clear();
        await db.orders.clear();
        await db.settings.clear();
        await db.transactions.clear();

        await db.products.bulkAdd(products);
        await db.purchases.bulkAdd(purchases);
        await db.orders.bulkAdd(orders);
        await db.settings.add(settings);

        if (transactions) {
          await db.transactions.bulkAdd(transactions);
        } else {
          // Backup anterior ao módulo financeiro (1.0): regenera os lançamentos a partir dos pedidos e compras importados
          for (const order of orders) await syncOrderTransactions(order);
          for (const purchase of purchases) await syncPurchaseTransactions(purchase);
        }

        if (inspirations) {
          await db.inspirations.clear();
          await db.inspirations.bulkAdd(inspirations);
          // vídeos de referências que não existem mais
          const keep = new Set(inspirations.map(r => r.id));
          await db.inspirationFiles.filter(f => !keep.has(f.id)).delete();
        }
      });
    } catch (error) {
      console.error('Erro ao importar; nada foi alterado.', error);
      throw new Error('Erro ao importar dados. Nada foi alterado: seus dados continuam como estavam.');
    }
  },

  async deleteAllExamples(): Promise<void> {
    await Promise.all([
      productService.deleteAllExamples(),
      purchaseService.deleteAllExamples(),
      orderService.deleteAllExamples()
    ]);
  },

  async getShoppingList(): Promise<Purchase[]> {
    const purchases = await purchaseService.getAll();
    return purchases.filter((p: Purchase) => p.quantityRemaining < p.minStock);
  },

  async exportToCSV(): Promise<void> {
    const [products, purchases, orders] = await Promise.all([
      productService.getAll(),
      purchaseService.getAll(),
      orderService.getAll()
    ]);

    // Exportar produtos
    const productsCSV = [
      ['Nome', 'Categoria', 'Preço Sugerido', 'Preço Cobrado', 'Tempo Estimado (h)', 'Ativo'].join(','),
      ...products.map(p => [
        `"${p.name}"`,
        `"${p.category}"`,
        p.suggestedPrice.toFixed(2),
        p.usualPrice.toFixed(2),
        p.estimatedTime || 0,
        p.active ? 'Sim' : 'Não'
      ].join(','))
    ].join('\n');

    // Exportar compras
    const purchasesCSV = [
      ['Material', 'Tipo', 'Quantidade Comprada', 'Quantidade Restante', 'Valor Total', 'Custo Unitário', 'Status', 'Data'].join(','),
      ...purchases.map(p => [
        `"${p.material}"`,
        `"${p.type}"`,
        p.quantityPurchased,
        p.quantityRemaining,
        p.totalPaid.toFixed(2),
        p.unitCost.toFixed(2),
        `"${p.status}"`,
        formatDate(p.date)
      ].join(','))
    ].join('\n');

    // Exportar pedidos
    const ordersCSV = [
      ['Cliente', 'Telefone', 'Produto', 'Quantidade', 'Preço Combinado', 'Sinal', 'Saldo', 'Status', 'Data Pedido', 'Prazo'].join(','),
      ...orders.map(o => [
        `"${o.clientName}"`,
        `"${o.clientPhone}"`,
        `"${o.product}"`,
        o.quantity,
        o.agreedPrice.toFixed(2),
        o.signalAmount.toFixed(2),
        o.remainingBalance.toFixed(2),
        `"${o.status}"`,
        formatDate(o.date),
        formatDate(o.deadline)
      ].join(','))
    ].join('\n');

    // Criar arquivo único com todas as abas
    const allData = `PRODUTOS\n${productsCSV}\n\nCOMPRAS\n${purchasesCSV}\n\nPEDIDOS\n${ordersCSV}`;
    const blob = new Blob([allData], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lapoli-export-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
};
