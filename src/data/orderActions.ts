import { orderService } from './services';
import type { HistoryEntry, Order, OrderStatus } from '../types';
import { generateId } from '../types';
import { formatCurrency } from '../calculations';
import { orderReceived, paymentParts } from '../calculations/orders';
import { isDoneStatus, returnOrderMaterials } from './stockUsage';

/**
 * Ações de pedido que mexem em vários campos de uma vez (datas, pagamento, histórico).
 * Usam o mesmo orderService e os mesmos campos que o pedido já tinha.
 */

const entry = (text: string): HistoryEntry => ({ id: generateId(), date: new Date(), text });

const at = (date: Date | string, text: string): HistoryEntry => ({ id: generateId(), date: new Date(date), text });

/** Pedidos antigos não têm histórico: monta um a partir das datas que o pedido já guarda. */
export const baselineHistory = (order: Order): HistoryEntry[] => {
  const list: HistoryEntry[] = [at(order.date, 'Pedido criado')];
  if (order.signalPaymentDate) list.push(at(order.signalPaymentDate, 'Sinal recebido'));
  if (order.productionStartDate) list.push(at(order.productionStartDate, 'Produção iniciada'));
  if (order.completionDate) list.push(at(order.completionDate, 'Produção concluída'));
  if (order.finalPaymentDate) list.push(at(order.finalPaymentDate, 'Saldo recebido'));
  if (order.deliveryDate) list.push(at(order.deliveryDate, 'Pedido entregue'));
  return list.sort((a, b) => a.date.getTime() - b.date.getTime());
};

export const appendHistory = (order: Order, text: string): HistoryEntry[] => [...(order.history ?? baselineHistory(order)), entry(text)];

/**
 * Pedido que volta para antes de "peça pronta" (por engano, ou para refazer) devolve ao estoque o material
 * que tinha sido descontado. Cancelar não devolve: a peça pronta já gastou o material.
 */
const reopenPatch = async (order: Order, status: OrderStatus): Promise<Partial<Order>> => {
  if (!order.stockUsedAt || isDoneStatus(status) || status === 'Cancelado') return {};
  await returnOrderMaterials(order.id);
  return { stockUsedAt: undefined, history: appendHistory(order, 'Material devolvido ao estoque') };
};

/** Salva o formulário "Editar pedido" (que também pode mudar a etapa). */
export const saveOrderEdit = async (order: Order, data: Partial<Order>): Promise<void> => {
  const reopen = data.status ? await reopenPatch(order, data.status) : {};
  await orderService.update(order.id, { ...data, ...reopen, history: appendHistory({ ...order, ...reopen }, 'Detalhes do pedido editados') });
};

/** Muda a etapa e preenche as datas de produção/entrega que já existem no pedido. */
export const changeOrderStatus = async (order: Order, status: OrderStatus, extra: Partial<Order> = {}): Promise<void> => {
  const reopen = await reopenPatch({ ...order, ...extra }, status);
  extra = { ...extra, ...reopen };
  const patch: Partial<Order> = { status, ...extra };
  const now = new Date();
  if (status === 'Em produção' && !order.productionStartDate) patch.productionStartDate = now;
  // "Peça pronta" pula "Produção concluída": a data de conclusão vale para qualquer etapa depois da produção
  if (['Produção concluída', 'Aguardando entrega', 'Entregue'].includes(status) && !order.completionDate) patch.completionDate = now;
  if (status === 'Entregue') patch.deliveryDate = now;
  patch.history = appendHistory({ ...order, ...extra }, `Etapa: ${order.status} → ${status}`);
  await orderService.update(order.id, patch);
};

/** Sinal, saldo, ou tudo o que ainda falta receber do pedido (quitar o pedido inteiro). */
export type PaymentKind = 'sinal' | 'saldo' | 'tudo';

/**
 * Registra o recebimento usando os campos e status de pagamento que já existem. Cada parcela tem a sua data:
 * receber o saldo não marca o sinal. Para receber as duas, use "tudo".
 */
export const registerPayment = async (order: Order, kind: PaymentKind, method?: string): Promise<Partial<Order>> => {
  const now = new Date();
  const parts = paymentParts(order);
  const paySignal = kind === 'sinal' || (kind === 'tudo' && !parts.signalPaid);
  const payBalance = kind === 'saldo' || (kind === 'tudo' && !parts.balancePaid);
  const signalPaid = parts.signalPaid || paySignal;
  const balancePaid = parts.balancePaid || payBalance;

  const patch: Partial<Order> = {
    paymentStatus: signalPaid && balancePaid ? 'pago' : signalPaid ? 'sinal pago' : 'pendente',
    ...(paySignal ? { signalPaymentDate: now } : {}),
    ...(payBalance ? { finalPaymentDate: now } : {})
  };
  if (method) patch.paymentMethod = method;
  const value = (paySignal ? parts.signal : 0) + (payBalance ? parts.balance : 0);
  const what = paySignal && payBalance ? 'Pagamento' : paySignal ? 'Sinal' : 'Saldo';
  patch.history = appendHistory(order, `${what} de ${formatCurrency(value)} recebido${method ? ` (${method})` : ''}`);
  await orderService.update(order.id, patch);
  return patch;
};

/**
 * Cancela o pedido. O que já foi recebido continua no caixa; se parte foi devolvida à cliente, `refund`
 * vira um estorno separado (limitado ao que foi recebido).
 */
export const cancelOrder = async (order: Order, refund = 0): Promise<void> => {
  const value = Math.min(Math.max(0, refund), orderReceived(order));
  const patch: Partial<Order> = {
    status: 'Cancelado',
    history: appendHistory(order, value > 0 ? `Pedido cancelado · ${formatCurrency(value)} devolvido à cliente` : 'Pedido cancelado')
  };
  if (value > 0) {
    patch.refundAmount = value;
    patch.refundDate = new Date();
  }
  await orderService.update(order.id, patch);
};
