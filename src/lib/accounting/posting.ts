import { Prisma } from '@prisma/client';
import type { TenantDb } from '@/lib/tenant-db';
import {
  accumulatedDepreciation,
  advanceEntry,
  cashDifferenceEntry,
  assetEntry,
  depreciationAccount,
  expenseEntry,
  invoiceEntry,
  isBalanced,
  paymentEntry,
  payrollEntries,
  receiptEntry,
  type Asset,
  type AccountBalance,
  type LedgerEntry,
  type StockValues
} from './ledger';
import { accountLabel } from './plan';

/**
 * Tenue de la comptabilité au fil de l'eau : chaque pièce produit une écriture
 * enregistrée une seule fois (clé `source` unique). Les états sont ensuite de
 * simples agrégats SQL, rapides même avec des centaines de milliers de lignes.
 */

const BATCH = 500;

async function unposted(db: TenantDb, organizationId: string, table: 'Invoice' | 'Payment' | 'Expense' | 'FixedAsset' | 'SalaryAdvance' | 'PosClosing', prefix: string, extra = Prisma.empty) {
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT d."id" FROM ${Prisma.raw(`"${table}"`)} d
    WHERE d."organizationId" = ${organizationId} ${extra}
      AND NOT EXISTS (SELECT 1 FROM "JournalEntry" j WHERE j."organizationId" = ${organizationId} AND j."source" = ${prefix} || d."id")
    LIMIT ${BATCH}`;
  return rows.map((row) => row.id);
}

/** Enregistre une écriture automatique ; ignorée si déjà passée ou si la période est clôturée. */
export async function postEntry(db: TenantDb, entry: LedgerEntry, lockedUntil: Date | null, createdById = 'system') {
  if (!entry.lines.length || !isBalanced(entry)) return false;
  if (lockedUntil && entry.date <= lockedUntil) return false;
  try {
    await db.journalEntry.create({
      data: {
        date: entry.date,
        journal: entry.journal,
        label: entry.label.slice(0, 200),
        reference: entry.reference ?? null,
        source: entry.source,
        createdById,
        lines: { create: entry.lines.map((l) => ({ accountCode: l.account, label: l.label ?? null, debit: l.debit, credit: l.credit })) }
      }
    });
    return true;
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') return false;
    throw error;
  }
}

/** Passe les écritures manquantes (rattrapage incrémental, par lots). */
export async function syncLedger(db: TenantDb, org: { id: string; producesGoods: boolean; lockedUntil: Date | null }) {
  let posted = 0;
  const post = async (entry: LedgerEntry) => (posted += (await postEntry(db, entry, org.lockedUntil)) ? 1 : 0);

  const invoiceIds = await unposted(db, org.id, 'Invoice', 'invoice:');
  if (invoiceIds.length) {
    const invoices = await db.invoice.findMany({ where: { id: { in: invoiceIds } }, select: { id: true, invoiceNo: true, issuedAt: true, subtotal: true, taxAmount: true, kind: true, customer: { select: { name: true } } } });
    for (const i of invoices) await post(invoiceEntry({ id: i.id, invoiceNo: i.invoiceNo, issuedAt: i.issuedAt, total: Number(i.subtotal), taxAmount: Number(i.taxAmount), kind: i.kind, customer: i.customer.name }, org.producesGoods));
  }
  const paymentIds = await unposted(db, org.id, 'Payment', 'payment:', Prisma.sql`AND d."mode" <> 'CREDIT'`);
  if (paymentIds.length) {
    const payments = await db.payment.findMany({ where: { id: { in: paymentIds } }, select: { id: true, receivedAt: true, amount: true, mode: true, reference: true, customer: { select: { name: true } } } });
    for (const p of payments) await post(paymentEntry({ id: p.id, receivedAt: p.receivedAt, amount: Number(p.amount), mode: p.mode, reference: p.reference, customer: p.customer.name }));
  }
  const expenseIds = await unposted(db, org.id, 'Expense', 'expense:');
  if (expenseIds.length) {
    const expenses = await db.expense.findMany({ where: { id: { in: expenseIds } }, select: { id: true, spentAt: true, amount: true, taxAmount: true, category: true, description: true, purchaseOrder: { select: { code: true } } } });
    for (const e of expenses) await post(expenseEntry({ id: e.id, spentAt: e.spentAt, amount: Number(e.amount), taxAmount: Number(e.taxAmount), category: e.category, description: e.description, purchaseOrderCode: e.purchaseOrder?.code ?? null }));
  }
  const assetIds = await unposted(db, org.id, 'FixedAsset', 'asset:');
  if (assetIds.length) {
    const assets = await db.fixedAsset.findMany({ where: { id: { in: assetIds } } });
    for (const a of assets) await post(assetEntry(toAsset(a)));
  }

  const advanceIds = await unposted(db, org.id, 'SalaryAdvance', 'advance:', Prisma.sql`AND d."status" <> 'CANCELLED'`);
  if (advanceIds.length) {
    const advances = await db.salaryAdvance.findMany({ where: { id: { in: advanceIds } }, include: { employee: { select: { fullName: true } } } });
    for (const a of advances) await post(advanceEntry({ id: a.id, paidAt: a.paidAt, amount: Number(a.amount), employee: a.employee.fullName }));
  }
  const closingIds = await unposted(db, org.id, 'PosClosing', 'pos-closing:', Prisma.sql`AND d."difference" <> 0`);
  if (closingIds.length) {
    const closings = await db.posClosing.findMany({ where: { id: { in: closingIds } } });
    const sites = new Map((await db.site.findMany({ select: { id: true, name: true } })).map((site) => [site.id, site.name]));
    for (const c of closings)
      await post(cashDifferenceEntry({ id: c.id, date: new Date(`${c.businessDate.toISOString().slice(0, 10)}T20:00:00`), difference: Number(c.difference), site: c.siteId ? (sites.get(c.siteId) ?? 'Point de vente') : 'Caisse centrale' }));
  }

  // Réceptions d'achats : on comptabilise l'écart entre la valeur reçue et ce qui est déjà passé.
  const orders = await db.purchaseOrder.findMany({
    where: { status: { in: ['PARTIALLY_RECEIVED', 'RECEIVED'] } },
    select: { id: true, code: true, total: true, taxAmount: true, receivedAt: true, updatedAt: true, supplier: { select: { name: true } }, lines: { select: { quantity: true, receivedQty: true, unitPrice: true, materialId: true, productId: true } } }
  });
  if (orders.length) {
    const postedReceipts = await db.journalLine.groupBy({
      by: ['entryId'],
      where: { accountCode: '401', entry: { source: { startsWith: 'receipt:' } } },
      _sum: { credit: true, debit: true }
    });
    const entries = postedReceipts.length ? await db.journalEntry.findMany({ where: { id: { in: postedReceipts.map((r) => r.entryId) } }, select: { id: true, source: true } }) : [];
    const sourceOf = new Map(entries.map((e) => [e.id, e.source ?? '']));
    const already = new Map<string, number>();
    for (const r of postedReceipts) {
      const orderId = sourceOf.get(r.entryId)?.split(':')[1];
      if (orderId) already.set(orderId, (already.get(orderId) ?? 0) + Number(r._sum.credit ?? 0) - Number(r._sum.debit ?? 0));
    }
    for (const o of orders) {
      const ordered = o.lines.reduce((s, l) => s + Number(l.quantity) * Number(l.unitPrice), 0);
      const receivedNet = o.lines.reduce((s, l) => s + Number(l.receivedQty) * Number(l.unitPrice), 0);
      // Les prix des lignes sont hors taxes ; la TVA suit la part reçue.
      const ratio = ordered > 0 ? receivedNet / ordered : 0;
      const tax = Math.round(Number(o.taxAmount) * ratio * 100) / 100;
      const value = Math.round((receivedNet + tax) * 100) / 100;
      const delta = Math.round((value - (already.get(o.id) ?? 0)) * 100) / 100;
      if (Math.abs(delta) < 0.01) continue;
      const deltaTax = Math.round(tax * (delta / value) * 100) / 100 || 0;
      await post(
        receiptEntry(
          { id: o.id, date: o.receivedAt ?? o.updatedAt, code: o.code, supplier: o.supplier.name, amount: delta, taxAmount: deltaTax, stockable: o.lines.some((l) => l.materialId || l.productId) },
          `receipt:${o.id}:${Math.round(value * 100)}`
        )
      );
    }
  }

  // Paies validées puis payées.
  const runs = await db.payrollRun.findMany({ where: { status: { in: ['VALIDATED', 'PAID'] } }, include: { payslips: true } });
  if (runs.length) {
    const done = new Set((await db.journalEntry.findMany({ where: { source: { in: runs.flatMap((r) => [`payroll:${r.id}`, `payroll-paid:${r.id}`]) } }, select: { source: true } })).map((e) => e.source));
    for (const run of runs) {
      const total = (pick: (p: (typeof run.payslips)[number]) => number) => Math.round(run.payslips.reduce((s, p) => s + pick(p), 0) * 100) / 100;
      const details = (p: (typeof run.payslips)[number]) => p.details as { cnssEmployer?: number; inpp?: number; onem?: number };
      const entries = payrollEntries({
        id: run.id,
        period: run.period,
        validatedAt: run.validatedAt ?? run.createdAt,
        paidAt: run.paidAt,
        gross: total((p) => Number(p.gross)),
        employerCharges: total((p) => Number(p.employerCharges)),
        cnss: total((p) => Number(p.cnssEmployee) + (details(p).cnssEmployer ?? 0)),
        ipr: total((p) => Number(p.ipr)),
        others: total((p) => (details(p).inpp ?? 0) + (details(p).onem ?? 0)),
        // Les retenues sur salaire sont des remboursements d'avances (compte 421).
        advances: total((p) => Number(p.otherDeductions)),
        net: total((p) => Number(p.net))
      });
      for (const e of entries) if (!done.has(e.source)) await post(e);
    }
  }
  return posted;
}

export function toAsset(a: { id: string; name: string; accountCode: string; acquiredAt: Date; cost: Prisma.Decimal | number; usefulLifeYears: Prisma.Decimal | number; paidFrom: string; disposedAt: Date | null }): Asset {
  return { id: a.id, name: a.name, accountCode: a.accountCode, acquiredAt: a.acquiredAt, cost: Number(a.cost), usefulLifeYears: Number(a.usefulLifeYears), paidFrom: a.paidFrom, disposedAt: a.disposedAt };
}

/* ---------- États par agrégats ---------- */

export async function balancesBetween(db: TenantDb, range: { from?: Date; to: Date; excludeJournals?: string[] }): Promise<AccountBalance[]> {
  const rows = await db.journalLine.groupBy({
    by: ['accountCode'],
    where: { entry: { date: { ...(range.from ? { gte: range.from } : {}), lte: range.to }, ...(range.excludeJournals?.length ? { journal: { notIn: range.excludeJournals } } : {}) } },
    _sum: { debit: true, credit: true },
    orderBy: { accountCode: 'asc' }
  });
  return rows.map((r) => {
    const debit = Number(r._sum.debit ?? 0);
    const credit = Number(r._sum.credit ?? 0);
    return { account: r.accountCode, label: accountLabel(r.accountCode), debit, credit, balance: Math.round((debit - credit) * 100) / 100 };
  });
}

/** Ajoute à une balance des écritures calculées (stock, amortissements de l'exercice en cours). */
export function mergeBalances(balances: AccountBalance[], extra: LedgerEntry[]): AccountBalance[] {
  const map = new Map(balances.map((b) => [b.account, { ...b }]));
  for (const e of extra)
    for (const l of e.lines) {
      const row = map.get(l.account) ?? { account: l.account, label: accountLabel(l.account), debit: 0, credit: 0, balance: 0 };
      row.debit = Math.round((row.debit + l.debit) * 100) / 100;
      row.credit = Math.round((row.credit + l.credit) * 100) / 100;
      row.balance = Math.round((row.debit - row.credit) * 100) / 100;
      map.set(l.account, row);
    }
  return [...map.values()].sort((a, b) => a.account.localeCompare(b.account));
}

/** Valeur des stocks à une date (quantités × dernier coût unitaire connu). */
export async function stockValuesAt(db: TenantDb, date: Date, producesGoods: boolean): Promise<StockValues> {
  const rows = await db.stockMovement.findMany({
    where: { createdAt: { lte: date }, kind: { in: ['FINISHED_PRODUCT', 'RAW_MATERIAL'] } },
    select: { kind: true, productId: true, materialId: true, quantity: true, unitCostBase: true },
    orderBy: { createdAt: 'asc' }
  });
  const items = new Map<string, { kind: string; qty: number; cost: number }>();
  for (const r of rows) {
    const key = `${r.kind}:${r.productId ?? r.materialId}`;
    const item = items.get(key) ?? { kind: r.kind, qty: 0, cost: 0 };
    item.qty += Number(r.quantity);
    if (r.unitCostBase && Number(r.quantity) > 0) item.cost = Number(r.unitCostBase);
    items.set(key, item);
  }
  const values: StockValues = { goods: 0, materials: 0, finished: 0 };
  for (const item of items.values()) {
    const value = Math.max(0, item.qty) * item.cost;
    if (item.kind === 'RAW_MATERIAL') values.materials += value;
    else if (producesGoods) values.finished += value;
    else values.goods += value;
  }
  return { goods: Math.round(values.goods * 100) / 100, materials: Math.round(values.materials * 100) / 100, finished: Math.round(values.finished * 100) / 100 };
}

/** Stock initial = dernier inventaire passé à la clôture (comptes 311, 321, 361). */
export async function lastInventory(db: TenantDb, before: Date): Promise<StockValues> {
  const rows = await db.journalLine.groupBy({ by: ['accountCode'], where: { accountCode: { in: ['311', '321', '361'] }, entry: { date: { lt: before } } }, _sum: { debit: true, credit: true }, orderBy: { accountCode: 'asc' } });
  const value = (code: string) => {
    const r = rows.find((row) => row.accountCode === code);
    return r ? Math.round((Number(r._sum.debit ?? 0) - Number(r._sum.credit ?? 0)) * 100) / 100 : 0;
  };
  return { goods: value('311'), materials: value('321'), finished: value('361') };
}

/** Amortissements cumulés déjà passés, par immobilisation. */
export async function postedDepreciation(db: TenantDb) {
  const rows = await db.journalEntry.findMany({ where: { source: { startsWith: 'depreciation:' } }, select: { source: true, lines: { select: { debit: true } } } });
  const map = new Map<string, number>();
  for (const r of rows) {
    const id = r.source!.split(':')[1];
    map.set(id, (map.get(id) ?? 0) + r.lines.reduce((s, l) => s + Number(l.debit), 0));
  }
  return map;
}

export { accumulatedDepreciation, depreciationAccount };
