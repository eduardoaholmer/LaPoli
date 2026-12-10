import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DashboardScreen } from './Dashboard';
import { db } from '../data/db';
import { SETTINGS_ID } from '../data/services';
import { registerPayment } from '../data/orderActions';
import { syncOrderTransactions } from '../data/financeSync';
import type { Order, Settings } from '../types';

const order = (): Order =>
  ({
    id: 'o1', clientName: 'Maria', clientPhone: '', product: 'Leão', quantity: 1, status: 'Em produção', agreedPrice: 100, signalAmount: 30,
    remainingBalance: 70, paymentStatus: 'pendente', needsMaterialPurchase: false, materialsPurchased: true,
    date: new Date(), deadline: new Date(Date.now() + 20 * 86400000), createdAt: new Date(), updatedAt: new Date()
  }) as Order;

const cashValue = () => {
  const strip = screen.getByRole('region', { name: /Resumo financeiro/ });
  return within(strip).getByText(/Dinheiro que/).previousElementSibling?.textContent;
};

beforeEach(async () => {
  await Promise.all([db.products.clear(), db.purchases.clear(), db.orders.clear(), db.settings.clear(), db.transactions.clear()]);
  await db.settings.add({ id: SETTINGS_ID, hourlyRate: 30, openingCash: 0, backupEveryDays: 0, paymentMethods: ['Pix'], createdAt: new Date(), updatedAt: new Date() } as unknown as Settings);
  const o = order();
  await db.orders.add(o);
  await syncOrderTransactions(o);
});

describe('painel aberto', () => {
  it('pagamento gravado depois de abrir (ex.: sincronizado do celular) atualiza o caixa sem sair da tela', async () => {
    render(
      <MemoryRouter>
        <DashboardScreen />
      </MemoryRouter>
    );
    await waitFor(() => expect(cashValue()).toMatch(/R\$\s?0,00/));

    // o celular registra o sinal; a sincronização grava no banco deste aparelho
    await registerPayment((await db.orders.get('o1')) as Order, 'sinal');

    await waitFor(() => expect(cashValue()).toMatch(/R\$\s?30,00/));
  });
});
