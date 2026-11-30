/**
 * Cloisonnement des données par entreprise.
 *
 * Chaque requête Prisma passée par le client d'une entreprise est réécrite ici :
 * les lectures, mises à jour et suppressions sont filtrées sur l'entreprise, et
 * les créations reçoivent son identifiant. Une donnée d'une autre entreprise est
 * donc introuvable, même si son identifiant est connu.
 *
 * Module pur (sans Prisma) pour pouvoir être testé directement.
 */

/** Modèles qui portent une colonne organizationId. */
export const ORGANIZATION_MODELS = new Set([
  'AppUser',
  'AppInvitation',
  'Product',
  'Customer',
  'ProductionTarget',
  'CreditOverride',
  'FleetVehicle',
  'DepotTransfer',
  'Tariff',
  'ProductionLot',
  'Material',
  'SupplyRequest',
  'MachineDowntime',
  'QualityCheck',
  'DepotReceipt',
  'Shipment',
  'Invoice',
  'Payment',
  'Expense',
  'CashClosure',
  'Preorder',
  'Campaign',
  'ConsignmentFlow',
  'StockMovement',
  'InventoryCount',
  'TeamShift',
  'AuditLog',
  'AppNotification',
  'OperationalClosure',
  'Supplier',
  'PurchaseOrder',
  'RecordType',
  'RecordEntry',
  'IdempotentRequest',
  'Site',
  'CustomRole',
  'JournalEntry',
  'Employee',
  'LeaveRequest',
  'TimeRecord',
  'PayrollRun',
  'ExchangeRate',
  'FixedAsset',
  'SalaryAdvance',
  'PosClosing'
]);

/** Modèles rattachés à un parent cloisonné : on filtre par la relation vers ce parent. */
export const PARENT_SCOPED_MODELS: Record<string, string> = {
  ShipmentItem: 'shipment',
  PreorderItem: 'preorder',
  ProductionConsumption: 'lot',
  Attendance: 'shift',
  AuthSession: 'user',
  InvoiceLine: 'invoice',
  PurchaseOrderLine: 'order',
  JournalLine: 'entry',
  Payslip: 'run'
};

/** Modèles portant un montant : sans devise précisée, on applique celle de l'entreprise. */
export const CURRENCY_MODELS = new Set(['Tariff', 'Invoice', 'Payment', 'Expense', 'Campaign', 'ShipmentItem', 'PurchaseOrder', 'PayrollRun']);

/** Opérations rattachées à un site : un utilisateur affecté à un site ne voit et ne crée que les siennes. */
export const SITE_MODELS = new Set(['PosClosing', 'Shipment', 'Invoice', 'Payment', 'Expense', 'StockMovement', 'PurchaseOrder', 'RecordEntry']);

/** Modèles volontairement hors cloisonnement (référentiel de la plateforme). */
export const GLOBAL_MODELS = new Set(['Organization']);

const READ_OR_WRITE_WITH_WHERE = new Set([
  'findUnique',
  'findUniqueOrThrow',
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'count',
  'aggregate',
  'groupBy',
  'update',
  'updateMany',
  'updateManyAndReturn',
  'delete',
  'deleteMany'
]);
const UNIQUE_WHERE = new Set(['findUnique', 'findUniqueOrThrow', 'update', 'delete', 'upsert']);

type Args = Record<string, unknown> | undefined;
type Data = Record<string, unknown>;

export class TenantScopeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TenantScopeError';
  }
}

function scopeFilter(model: string, organizationId: string): Record<string, unknown> | null {
  if (ORGANIZATION_MODELS.has(model)) return { organizationId };
  const parent = PARENT_SCOPED_MODELS[model];
  if (parent) return { [parent]: { organizationId } };
  return null;
}

function withWhere(where: unknown, filter: Record<string, unknown>, unique: boolean) {
  const current = (where && typeof where === 'object' ? where : {}) as Record<string, unknown>;
  // Une clé unique doit rester au premier niveau ; les filtres supplémentaires
  // y sont acceptés par Prisma. Le filtre d'entreprise écrase toute valeur fournie.
  if (unique) return { ...current, ...filter };
  return Object.keys(current).length ? { AND: [current, filter] } : { ...filter };
}

export type ScopeOptions = { currency?: string; siteId?: string | null };

function stampSite(data: unknown, siteId: string): unknown {
  if (Array.isArray(data)) return data.map((row) => stampSite(row, siteId));
  if (!data || typeof data !== 'object') return data;
  const row = data as Data;
  // Un utilisateur de site ne peut pas écrire pour un autre site.
  return { ...row, siteId };
}

function stampCurrency(data: unknown, currency: string | undefined): unknown {
  if (!currency) return data;
  if (Array.isArray(data)) return data.map((row) => stampCurrency(row, currency));
  if (!data || typeof data !== 'object') return data;
  const row = data as Data;
  return row.currency === undefined ? { ...row, currency } : row;
}

function stampCreate(data: unknown, organizationId: string): unknown {
  if (Array.isArray(data)) return data.map((row) => stampCreate(row, organizationId));
  if (!data || typeof data !== 'object') return data;
  const row = { ...(data as Data) };
  // Une relation explicite vers une autre entreprise est refusée.
  const relation = row.organization as { connect?: { id?: string } } | undefined;
  if (relation) {
    if (relation.connect?.id !== organizationId) throw new TenantScopeError('Création refusée : entreprise différente.');
    return row;
  }
  row.organizationId = organizationId;
  return row;
}

function stripOrganization(data: unknown): unknown {
  if (Array.isArray(data)) return data.map(stripOrganization);
  if (!data || typeof data !== 'object') return data;
  const row = { ...(data as Data) };
  delete row.organizationId;
  delete row.organization;
  return row;
}

/**
 * Réécrit les arguments d'une opération Prisma pour une entreprise donnée.
 * Renvoie les arguments inchangés pour les modèles globaux.
 */
export function scopeArgs(model: string, operation: string, args: Args, organizationId: string, options: ScopeOptions = {}): Args {
  if (!organizationId) throw new TenantScopeError('Entreprise inconnue : accès aux données refusé.');
  if (GLOBAL_MODELS.has(model)) return args;
  const filter = scopeFilter(model, organizationId);
  if (!filter) throw new TenantScopeError(`Le modèle ${model} n'est pas déclaré dans le cloisonnement par entreprise.`);
  const next: Data = { ...args };
  const ownsColumn = ORGANIZATION_MODELS.has(model);

  if (READ_OR_WRITE_WITH_WHERE.has(operation)) {
    next.where = withWhere(next.where, filter, UNIQUE_WHERE.has(operation));
  }
  if (operation === 'upsert') {
    next.where = withWhere(next.where, filter, true);
    if (ownsColumn) next.create = stampCreate(next.create, organizationId);
    next.update = stripOrganization(next.update);
  }
  if ((operation === 'create' || operation === 'createMany' || operation === 'createManyAndReturn') && ownsColumn) {
    next.data = stampCreate(next.data, organizationId);
  }
  if (CURRENCY_MODELS.has(model)) {
    if (operation === 'create' || operation === 'createMany' || operation === 'createManyAndReturn') next.data = stampCurrency(next.data, options.currency);
    if (operation === 'upsert') next.create = stampCurrency(next.create, options.currency);
  }
  // Utilisateur affecté à un site : ses lectures et écritures se limitent à ce site.
  if (options.siteId && SITE_MODELS.has(model)) {
    if (READ_OR_WRITE_WITH_WHERE.has(operation) || operation === 'upsert') next.where = withWhere(next.where, { siteId: options.siteId }, UNIQUE_WHERE.has(operation));
    if (operation === 'create' || operation === 'createMany' || operation === 'createManyAndReturn') next.data = stampSite(next.data, options.siteId);
    if (operation === 'upsert') next.create = stampSite(next.create, options.siteId);
  }
  if ((operation === 'update' || operation === 'updateMany' || operation === 'updateManyAndReturn') && next.data) {
    // Une ligne ne peut jamais changer d'entreprise.
    next.data = stripOrganization(next.data);
  }
  return next;
}

/* ---------- Périodes comptables clôturées ---------- */

/** Pour chaque modèle : la date comptable et les champs qui ne bougent plus une fois la période close (null = tous). */
export const LOCK_RULES: Record<string, { date: string; immutable: string[] | null }> = {
  Invoice: { date: 'issuedAt', immutable: ['subtotal', 'taxAmount', 'taxRate', 'issuedAt', 'customerId', 'kind'] },
  Payment: { date: 'receivedAt', immutable: null },
  Expense: { date: 'spentAt', immutable: null },
  JournalEntry: { date: 'date', immutable: null },
  StockMovement: { date: 'createdAt', immutable: null },
  PurchaseOrder: { date: 'orderedAt', immutable: ['total', 'taxAmount', 'taxRate', 'orderedAt', 'supplierId'] },
  FixedAsset: { date: 'acquiredAt', immutable: ['cost', 'acquiredAt', 'accountCode', 'usefulLifeYears', 'paidFrom'] },
  SalaryAdvance: { date: 'paidAt', immutable: ['amount', 'paidAt', 'employeeId'] },
  PosClosing: { date: 'businessDate', immutable: null }
};

const WRITE_WITH_WHERE = new Set(['update', 'updateMany', 'updateManyAndReturn', 'delete', 'deleteMany', 'upsert']);

/**
 * Décision pure : `ok`, `reject` (création datée dans une période close) ou `check`
 * (modification à vérifier en base : touche-t-elle une ligne d'une période close ?).
 */
export function lockDecision(model: string, operation: string, args: Args, lockedUntil: Date | null): 'ok' | 'reject' | 'check' {
  const rule = LOCK_RULES[model];
  if (!rule || !lockedUntil) return 'ok';
  const rows = (data: unknown) => (Array.isArray(data) ? data : data ? [data] : []) as Data[];
  if (operation === 'create' || operation === 'createMany' || operation === 'createManyAndReturn') {
    const dated = rows(args?.data).some((row) => {
      const value = row[rule.date];
      return value !== undefined && value !== null && new Date(value as string | Date) <= lockedUntil;
    });
    return dated ? 'reject' : 'ok';
  }
  if (!WRITE_WITH_WHERE.has(operation)) return 'ok';
  if (operation.startsWith('delete')) return 'check';
  const data = (operation === 'upsert' ? args?.update : args?.data) as Data | undefined;
  if (!data) return 'ok';
  const touched = Object.keys(data);
  if (rule.immutable === null || touched.some((key) => rule.immutable!.includes(key))) return 'check';
  return 'ok';
}
