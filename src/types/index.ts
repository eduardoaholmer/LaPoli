export interface Product {
  id: string;
  name: string;
  category: string;
  description: string;
  size: string;
  recipeLink?: string;
  needleSize?: string;
  estimatedTime?: number; // em horas
  actualTime?: number; // em horas
  suggestedPrice: number;
  usualPrice: number;
  otherCosts?: number; // embalagem, etiquetas, etc.
  observations?: string;
  active: boolean;
  materials: ProductMaterial[];
  photo?: string; // foto da peça (data URL reduzida, guardada só neste aparelho)
  pattern?: string; // receita escrita (C1: 6 pb no AM (6)...), lida passo a passo no modo crochê
  patternSource?: string; // de onde veio a receita (nome do PDF, link, "foto")
  level?: ProductLevel;
  colorScheme?: Record<string, string>; // simulador de cores: cor da ilustração (#hex) → cor escolhida (#hex)
  care?: CareLabel; // etiqueta com QR Code de cuidados
  progress?: CrochetProgress; // onde parei na receita quando faço a peça sem pedido (treino, estoque)
  createdAt: Date;
  updatedAt: Date;
  isExample?: boolean;
}

export type ProductLevel = 'iniciante' | 'intermediário' | 'avançado';

/** Etiqueta de cuidados: o QR Code abre uma página com estas informações (sem acessar os dados do ateliê). */
export interface CareLabel {
  instructions: string[]; // ids de CARE_OPTIONS
  composition?: string; // "100% algodão"
  note?: string; // "Feito à mão com carinho"
}

/** Onde parei na receita: passo atual, contador da carreira e o tempo de cada passo (para o ritmo). */
export interface CrochetProgress {
  step: number; // índice do passo na receita expandida
  piece?: number; // peça atual (1, 2...) quando o pedido tem mais de uma
  count: number; // contador da carreira (repetições ou pontos)
  stepSeconds: number; // tempo já gasto no passo atual, antes da sessão que está rodando
  runningSince?: Date; // cronômetro ligado desde (o tempo do passo atual corre a partir daqui)
  done: CrochetStepTime[]; // passos concluídos, com o tempo de cada um
  updatedAt: Date;
}

export interface CrochetStepTime {
  step: number;
  seconds: number;
  stitches?: number; // pontos da carreira, quando a receita diz
  date: Date;
}

export interface ProductMaterial {
  id: string;
  materialId: string;
  material: string; // nome do material para exibição
  type: MaterialType;
  unit: string;
  quantityUsed: number;
  purchaseId?: string; // opcional, para vincular a uma compra específica
  unitCost: number; // custo unitário calculado
  totalCost: number; // custo total = quantityUsed * unitCost
  observations?: string;
}

export type MaterialType = 
  | 'fio' 
  | 'linha' 
  | 'enchimento' 
  | 'olhos' 
  | 'botão' 
  | 'argola' 
  | 'embalagem' 
  | 'acessório' 
  | 'outro';

export interface Purchase {
  id: string;
  date: Date;
  material: string;
  type: MaterialType;
  brand?: string;
  color?: string;
  colorHex?: string; // cor exata escolhida na paleta (#RRGGBB); o nome em `color` continua sendo o texto livre
  unit: string;
  quantityPurchased: number;
  quantityRemaining: number;
  percentUsed: number;
  totalPaid: number;
  unitCost: number;
  store?: string;
  storeLink?: string;
  paymentMethod?: string;
  installments?: number;
  installmentValue?: number;
  firstInstallmentDate?: Date;
  paymentCompletionDate?: Date;
  minStock: number;
  status: PurchaseStatus;
  paymentStatus: PaymentStatus;
  observations?: string;
  // Embalagem (novelo, rolo, pacote). A quantidade física segue em `unit`; aqui só o "como foi comprado".
  packageName?: string; // ex.: 'novelo'
  packageCount?: number; // ex.: 2
  packageSize?: number; // conteúdo de cada embalagem, em `unit` (ex.: 100)
  movements?: StockMovement[]; // perdas e ajustes de contagem
  // Etiqueta do fio: lote (banho de tingimento), fibra, peso e metragem do novelo, agulha indicada
  lot?: string;
  fiber?: string;
  skeinGrams?: number;
  skeinMeters?: number;
  hookSize?: string;
  createdAt: Date;
  updatedAt: Date;
  isExample?: boolean;
}

/** Anotação rápida no pedido, feita enquanto a peça é produzida. */
export interface OrderLogEntry {
  id: string;
  date: Date;
  type: 'material' | 'horas' | 'gasto' | 'nota';
  material?: string; // material: qual
  quantity?: number; // material: quanto a mais (positivo) ou a menos (negativo) que a receita; horas: horas
  amount?: number; // gasto: valor em reais
  text?: string; // nota, ou a descrição do gasto
}

/** Foto dos números no fim do pedido: o que custou de verdade × o que foi estimado. */
export interface OrderSettlement {
  date: Date;
  materialCost: number;
  hours: number;
  laborCost: number;
  extraCosts: number;
  totalCost: number;
  profit: number;
  estimatedProfit?: number;
  estimatedHours?: number;
}

export interface StockMovement {
  id: string;
  date: Date;
  type: 'perda' | 'ajuste' | 'uso'; // uso: material gasto numa peça pronta de um pedido
  quantity: number; // quanto saiu do estoque; negativo quando a contagem achou mais do que o app tinha
  note?: string;
  orderId?: string; // no uso, o pedido (para devolver ao estoque se o pedido voltar de etapa)
}

export type PurchaseStatus = 'disponível' | 'parcialmente usado' | 'esgotado' | 'reservado';
export type PaymentStatus = 'a pagar' | 'parcial' | 'quitado';

export interface Order {
  id: string;
  date: Date;
  clientName: string;
  clientPhone: string;
  product: string;
  productId?: string;
  customizations?: string;
  size?: string;
  quantity: number;
  deadline: Date;
  agreedPrice: number;
  signalAmount: number;
  signalPaymentDate?: Date;
  remainingBalance: number;
  finalPaymentDate?: Date;
  paymentMethod?: string;
  status: OrderStatus;
  paymentStatus: OrderPaymentStatus;
  needsMaterialPurchase: boolean;
  materialsPurchased: boolean;
  productionStartDate?: Date;
  completionDate?: Date;
  deliveryDate?: Date;
  observations?: string;
  checklist?: ChecklistItem[];
  history?: HistoryEntry[];
  stockUsedAt?: Date; // quando o material da peça foi descontado do estoque
  log?: OrderLogEntry[]; // anotações feitas durante a produção (material, horas, gastos, notas)
  timerStartedAt?: Date; // cronômetro de horas ligado desde
  settlement?: OrderSettlement; // acerto dos números quando a peça ficou pronta
  refundAmount?: number; // valor devolvido à cliente (pedido cancelado depois de receber): vira um estorno no caixa
  refundDate?: Date;
  progress?: CrochetProgress; // onde parei na receita (modo crochê)
  createdAt: Date;
  updatedAt: Date;
  isExample?: boolean;
}

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface HistoryEntry {
  id: string;
  date: Date;
  text: string;
}

export type OrderStatus = 
  | 'Cliente escolhendo o produto'
  | 'Orçamento enviado'
  | 'Aguardando pagamento do sinal'
  | 'Sinal recebido'
  | 'Aguardando compra de materiais'
  | 'Materiais comprados'
  | 'Em produção'
  | 'Produção concluída'
  | 'Aguardando entrega'
  | 'Entregue'
  | 'Cancelado';

export type OrderPaymentStatus = 'pendente' | 'sinal pago' | 'pago' | 'cancelado';

export interface Client {
  id: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Settings {
  id?: string;
  hourlyRate: number;
  defaultSignalPercent: number;
  desiredProfitMargin: number;
  productCategories: string[];
  materialTypes: MaterialType[];
  units: string[];
  paymentMethods: string[];
  orderStatuses: OrderStatus[];
  purchaseStatuses: PurchaseStatus[];
  suppliers: string[];
  hoursPerDay?: number; // horas de crochê por dia, usado para sugerir o prazo de entrega
  backupEveryDays?: number; // lembrete de backup (padrão 7; 0 = nunca)
  openingCash?: number; // saldo inicial em caixa (reais), usado pelo módulo Financeiro
  lastBackupDate?: Date;
  exampleDataSeeded?: boolean; // os exemplos são criados uma vez só; apagados, não voltam
  // Senha de acesso de 4 dígitos (opcional). Guarda só o resultado de PBKDF2, nunca a senha.
  pinHash?: string;
  pinSalt?: string;
  pinIterations?: number;
  breakEveryMinutes?: number; // modo crochê: lembrete de pausa para mãos e punhos (0 = sem lembrete)
  glossaryVideos?: Record<string, string>; // vídeo escolhido para cada ponto do glossário
  createdAt: Date;
  updatedAt: Date;
}

/** Vídeo ou post salvo como referência (Instagram, TikTok...). O vídeo, se anexado, fica só neste aparelho. */
export interface Reference {
  id: string;
  url?: string;
  platform: ReferencePlatform;
  title: string;
  text?: string; // legenda, descrição ou transcrição colada
  screenText?: string; // texto que aparece no vídeo (letreiros, receita na tela), lido no aparelho
  notes?: string;
  productId?: string; // virou receita/produto
  hasVideo?: boolean;
  videoName?: string;
  videoSize?: number;
  createdAt: Date;
  updatedAt: Date;
}

export type ReferencePlatform = 'instagram' | 'tiktok' | 'youtube' | 'pinterest' | 'ravelry' | 'outro';

/** Arquivo do vídeo da referência. Não vai para a nuvem nem para o backup (é grande). */
export interface ReferenceFile {
  id: string; // o mesmo id da referência
  blob: Blob;
  name: string;
  type: string;
}

export interface DashboardMetrics {
  totalRevenue: number;
  totalCosts: number;
  totalProfit: number;
  averageProfitMargin: number;
  openOrders: number;
  completedOrders: number;
  topProducts: { name: string; quantity: number; revenue: number }[];
  lowStockMaterials: { material: string; remaining: number; minStock: number }[];
  hoursWorked: number;
  totalMaterialInvestment: number;
  profitPerHour: number;
}

export interface ProductCost {
  materialCost: number;
  laborCost: number;
  otherCosts: number;
  totalCost: number;
  profit: number;
  profitMargin: number;
  priceDifference: number;
}

export const generateId = (): string => {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
};
