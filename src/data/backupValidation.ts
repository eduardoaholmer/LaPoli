/**
 * Confere cada registro de um backup antes de qualquer coisa ser apagada. Os campos exigidos são os que o
 * app usa para mostrar e calcular (um pedido sem valor combinado ou uma compra sem data quebrariam telas e
 * contas). Campos opcionais só são conferidos quando existem.
 */

type Kind = 'text' | 'number' | 'date' | 'list';

interface FieldRule {
  key: string;
  label: string;
  kind: Kind;
  optional?: boolean;
  oneOf?: readonly string[];
}

interface TableRule {
  key: 'products' | 'purchases' | 'orders' | 'transactions' | 'inspirations';
  item: string; // "o 3º <item>"
  feminine?: boolean; // "a 3ª compra"
  fields: FieldRule[];
}

const TABLES: TableRule[] = [
  {
    key: 'products',
    item: 'produto',
    fields: [
      { key: 'name', label: 'nome', kind: 'text' },
      { key: 'materials', label: 'materiais', kind: 'list' },
      { key: 'suggestedPrice', label: 'preço sugerido', kind: 'number', optional: true },
      { key: 'usualPrice', label: 'preço cobrado', kind: 'number', optional: true },
      { key: 'pattern', label: 'receita', kind: 'text', optional: true }
    ]
  },
  {
    key: 'purchases',
    item: 'compra',
    feminine: true,
    fields: [
      { key: 'material', label: 'material', kind: 'text' },
      { key: 'totalPaid', label: 'valor pago', kind: 'number' },
      { key: 'date', label: 'data', kind: 'date' },
      { key: 'quantityPurchased', label: 'quantidade comprada', kind: 'number', optional: true },
      { key: 'quantityRemaining', label: 'quantidade restante', kind: 'number', optional: true },
      { key: 'unitCost', label: 'custo unitário', kind: 'number', optional: true },
      { key: 'movements', label: 'movimentações de estoque', kind: 'list', optional: true }
    ]
  },
  {
    key: 'orders',
    item: 'pedido',
    fields: [
      { key: 'clientName', label: 'nome da cliente', kind: 'text' },
      { key: 'status', label: 'etapa', kind: 'text' },
      { key: 'agreedPrice', label: 'valor combinado', kind: 'number' },
      { key: 'signalAmount', label: 'valor do sinal', kind: 'number' },
      { key: 'date', label: 'data do pedido', kind: 'date' },
      { key: 'deadline', label: 'prazo', kind: 'date' },
      { key: 'quantity', label: 'quantidade', kind: 'number', optional: true },
      { key: 'signalPaymentDate', label: 'data do sinal', kind: 'date', optional: true },
      { key: 'finalPaymentDate', label: 'data do saldo', kind: 'date', optional: true },
      { key: 'refundAmount', label: 'valor devolvido', kind: 'number', optional: true }
    ]
  },
  {
    key: 'transactions',
    item: 'lançamento',
    fields: [
      { key: 'type', label: 'tipo', kind: 'text', oneOf: ['receita', 'despesa'] },
      { key: 'origin', label: 'origem', kind: 'text', oneOf: ['manual', 'pedido_sinal', 'pedido_saldo', 'pedido_estorno', 'compra'] },
      { key: 'amount', label: 'valor', kind: 'number' },
      { key: 'date', label: 'data', kind: 'date' },
      { key: 'paymentDate', label: 'data de pagamento', kind: 'date', optional: true }
    ]
  },
  {
    key: 'inspirations',
    item: 'referência',
    feminine: true,
    fields: [
      { key: 'title', label: 'título', kind: 'text' },
      { key: 'platform', label: 'rede', kind: 'text', oneOf: ['instagram', 'tiktok', 'youtube', 'pinterest', 'ravelry', 'outro'] },
      { key: 'url', label: 'link', kind: 'text', optional: true },
      { key: 'text', label: 'legenda', kind: 'text', optional: true },
      { key: 'screenText', label: 'texto do vídeo', kind: 'text', optional: true },
      { key: 'createdAt', label: 'data', kind: 'date' }
    ]
  }
];

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const fits = (value: unknown, kind: Kind): boolean => {
  switch (kind) {
    case 'text':
      return typeof value === 'string';
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'list':
      return Array.isArray(value);
    case 'date':
      return (typeof value === 'string' || typeof value === 'number' || value instanceof Date) && !Number.isNaN(new Date(value).getTime());
  }
};

/** Primeiro problema encontrado nos registros do backup, em português; `undefined` quando está tudo certo. */
export const findRecordProblem = (data: Record<string, unknown>): string | undefined => {
  for (const table of TABLES) {
    const rows = data[table.key];
    if (rows === undefined) continue; // a falta da lista inteira é conferida antes
    if (!Array.isArray(rows)) return `Arquivo inválido: a lista de ${table.item}s está danificada`;
    const ids = new Set<string>();
    for (let i = 0; i < rows.length; i++) {
      const row: unknown = rows[i];
      const which = table.feminine ? `a ${i + 1}ª ${table.item}` : `o ${i + 1}º ${table.item}`;
      if (!isRecord(row)) return `Arquivo inválido: ${which} está ${table.feminine ? 'danificada' : 'danificado'}`;
      if (typeof row.id !== 'string' || !row.id) return `Arquivo inválido: ${which} não tem identificação`;
      if (ids.has(row.id)) return `Arquivo inválido: ${which} repete a identificação de ${table.feminine ? 'outra' : 'outro'}`;
      ids.add(row.id);
      for (const f of table.fields) {
        const value = row[f.key];
        if (f.optional && (value === undefined || value === null)) continue;
        if (!fits(value, f.kind) || (f.oneOf && !f.oneOf.includes(value as string))) {
          return `Arquivo inválido: ${which} está com “${f.label}” ausente ou inválido`;
        }
      }
    }
  }
  return undefined;
};
