import type { TenantDb } from '@/lib/tenant-db';
import { buildJournal, type Sources } from './ledger';

/** Rassemble les pièces de l'entreprise et construit son journal comptable. */
export async function loadJournal(db: TenantDb, options: { producesGoods: boolean; to?: Date }) {
  const until = options.to ? { lte: options.to } : undefined;
  const [invoices, payments, expenses, orders, runs, manual] = await Promise.all([
    db.invoice.findMany({ where: { issuedAt: until }, select: { id: true, invoiceNo: true, issuedAt: true, subtotal: true, taxAmount: true, kind: true, customer: { select: { name: true } } } }),
    db.payment.findMany({ where: { receivedAt: until, mode: { not: 'CREDIT' } }, select: { id: true, receivedAt: true, amount: true, mode: true, reference: true, customer: { select: { name: true } } } }),
    db.expense.findMany({ where: { spentAt: until }, select: { id: true, spentAt: true, amount: true, taxAmount: true, category: true, description: true, purchaseOrder: { select: { code: true } } } }),
    db.purchaseOrder.findMany({
      where: { status: { in: ['PARTIALLY_RECEIVED', 'RECEIVED'] } },
      select: { id: true, code: true, orderedAt: true, receivedAt: true, updatedAt: true, supplier: { select: { name: true } }, lines: { select: { receivedQty: true, unitPrice: true, materialId: true, productId: true } } }
    }),
    db.payrollRun.findMany({ where: { status: { in: ['VALIDATED', 'PAID'] } }, include: { payslips: true } }),
    db.journalEntry.findMany({ where: { date: until }, include: { lines: true } })
  ]);
  const sources: Sources = {
    producesGoods: options.producesGoods,
    invoices: invoices.map((i) => ({ id: i.id, invoiceNo: i.invoiceNo, issuedAt: i.issuedAt, total: Number(i.subtotal), taxAmount: Number(i.taxAmount), kind: i.kind, customer: i.customer.name })),
    payments: payments.map((p) => ({ id: p.id, receivedAt: p.receivedAt, amount: Number(p.amount), mode: p.mode, reference: p.reference, customer: p.customer.name })),
    expenses: expenses.map((e) => ({ id: e.id, spentAt: e.spentAt, amount: Number(e.amount), taxAmount: Number(e.taxAmount), category: e.category, description: e.description, purchaseOrderCode: e.purchaseOrder?.code ?? null })),
    receipts: orders
      .map((o) => ({
        id: o.id,
        date: o.receivedAt ?? o.updatedAt ?? o.orderedAt,
        code: o.code,
        supplier: o.supplier.name,
        amount: Math.round(o.lines.reduce((s, l) => s + Number(l.receivedQty) * Number(l.unitPrice), 0) * 100) / 100,
        stockable: o.lines.some((l) => l.materialId || l.productId)
      }))
      .filter((r) => r.amount > 0 && (!options.to || r.date <= options.to)),
    payrolls: runs.map((run) => {
      const total = (pick: (p: (typeof run.payslips)[number]) => number) => Math.round(run.payslips.reduce((s, p) => s + pick(p), 0) * 100) / 100;
      const details = (p: (typeof run.payslips)[number]) => p.details as { cnssEmployer?: number; inpp?: number; onem?: number };
      return {
        id: run.id,
        period: run.period,
        validatedAt: run.validatedAt ?? run.createdAt,
        paidAt: run.paidAt,
        gross: total((p) => Number(p.gross)),
        employerCharges: total((p) => Number(p.employerCharges)),
        cnss: total((p) => Number(p.cnssEmployee) + (details(p).cnssEmployer ?? 0)),
        ipr: total((p) => Number(p.ipr)),
        others: total((p) => Number(p.otherDeductions) + (details(p).inpp ?? 0) + (details(p).onem ?? 0)),
        net: total((p) => Number(p.net))
      };
    }),
    manual: manual.map((m) => ({
      date: m.date,
      journal: m.journal,
      label: m.label,
      reference: m.reference ?? undefined,
      source: `manual:${m.id}`,
      lines: m.lines.map((l) => ({ account: l.accountCode, debit: Number(l.debit), credit: Number(l.credit), label: l.label ?? undefined }))
    }))
  };
  return buildJournal(sources);
}
