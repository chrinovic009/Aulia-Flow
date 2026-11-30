import { NextResponse } from 'next/server';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { formatMoney } from '@/lib/organization/catalog';
import { authorizeApi } from '@/lib/auth/app-access';
import { withIdempotency } from '@/lib/idempotency';

const inputSchema = z.object({ businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), justification: z.string().trim().max(1000).optional() });
const paymentModes = ['CASH', 'BANK_TRANSFER', 'MPESA', 'ORANGE_MONEY', 'AIRTEL_MONEY'] as const;

export async function GET() {
  const access = await authorizeApi(['DG', 'MANAGER']);
  if ('response' in access) return access.response;
  const { db } = access;
  const closures = await db.operationalClosure.findMany({ orderBy: { businessDate: 'desc' }, take: 90 });
  return NextResponse.json(closures, { headers: { 'Cache-Control': 'no-store' } });
}

async function handlePOST(request: Request) {
  const access = await authorizeApi(['MANAGER']);
  if ('response' in access) return access.response;
  const { db } = access;
  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Date ou justification invalide.' }, { status: 400 });
  const date = new Date(`${parsed.data.businessDate}T00:00:00.000Z`);
  const next = new Date(date.getTime() + 86400000);
  try {
    const closure = await db.$transaction(async (tx) => {
      if (await tx.operationalClosure.findFirst({ where: { businessDate: date } })) throw new Error('JOUR_DEJA_CLOTURE');
      const [products, inventory, cash, payments, shipments, production, expenses] = await Promise.all([
        tx.product.findMany({ where: { active: true }, select: { id: true, name: true } }),
        tx.inventoryCount.findMany({ where: { kind: 'FINISHED_PRODUCT', businessDate: { gte: date, lt: next } }, include: { product: true }, orderBy: { countedAt: 'desc' } }),
        tx.cashClosure.findMany({ where: { businessDate: date } }),
        tx.payment.aggregate({ where: { receivedAt: { gte: date, lt: next } }, _sum: { amount: true } }),
        tx.shipment.findMany({ where: { departureAt: { gte: date, lt: next } }, include: { invoice: true, items: true } }),
        tx.productionLot.findMany({ where: { startedAt: { gte: date, lt: next }, status: { in: ['COMPLETED', 'RECEIVED_BY_DEPOT'] } }, include: { product: true } }),
        tx.expense.aggregate({ where: { spentAt: { gte: date, lt: next } }, _sum: { amount: true } })
      ]);
      // Seuls les modes de paiement réellement utilisés ce jour-là doivent être clôturés.
      const usedModes = await tx.payment.groupBy({ by: ['mode'], where: { receivedAt: { gte: date, lt: next }, mode: { in: [...paymentModes] } }, orderBy: { mode: 'asc' } });
      const latestCountByProduct = new Map<string, typeof inventory[number]>();
      for (const count of inventory) if (count.productId && !latestCountByProduct.has(count.productId)) latestCountByProduct.set(count.productId, count);
      const missingProducts = products.filter((product) => !latestCountByProduct.has(product.id));
      if (missingProducts.length) throw new Error(`COMPTAGES_MANQUANTS:${missingProducts.slice(0, 5).map((p) => p.name).join(', ')}`);
      const missingModes = usedModes.map((row) => row.mode).filter((mode) => !cash.some((row) => row.paymentMode === mode));
      if (missingModes.length) throw new Error(`CAISSES_MANQUANTES:${missingModes.join(', ')}`);
      const counts = [...latestCountByProduct.values()];
      const negativeWithoutReason = counts.filter((row) => row.variance.lessThan(0) && !row.note?.trim());
      if (negativeWithoutReason.length) throw new Error(`JUSTIFICATION_DEPOT_REQUISE:${negativeWithoutReason.map((row) => row.product?.name ?? 'référence').join(', ')}`);
      const inventoryVariance = counts.reduce((sum, row) => sum.plus(row.variance), new Prisma.Decimal(0));
      const cashVariance = cash.reduce((sum, row) => sum.plus(row.variance), new Prisma.Decimal(0));
      const discrepancy = !inventoryVariance.isZero() || !cashVariance.isZero();
      if (discrepancy && !parsed.data.justification?.trim()) throw new Error('JUSTIFICATION_MANAGER_REQUISE');
      const revenue = payments._sum.amount ?? new Prisma.Decimal(0);
      const costsKnown = shipments.every((shipment) => shipment.invoice && shipment.items.every((item) => item.costBase !== null));
      const shippedRevenue = shipments.reduce((sum, shipment) => sum.plus(shipment.invoice?.subtotal ?? 0), new Prisma.Decimal(0));
      const shippedCost = shipments.reduce((sum, shipment) => sum.plus(shipment.items.reduce((itemSum, item) => itemSum.plus(item.costBase ?? 0), new Prisma.Decimal(0))), new Prisma.Decimal(0));
      const produced = production.reduce((sum, lot) => sum + lot.quantity - lot.rejected, 0);
      const rejected = production.reduce((sum, lot) => sum + lot.rejected, 0);
      const shipped = shipments.reduce((sum, shipment) => sum + shipment.items.reduce((itemSum, item) => itemSum + item.loadedQty, 0), 0);
      const summary = {
        revenueCdf: revenue.toString(),
        operatingExpensesCdf: (expenses._sum.amount ?? new Prisma.Decimal(0)).toString(),
        grossMarginCdf: costsKnown ? shippedRevenue.minus(shippedCost).toString() : null,
        producedConformingUnits: produced,
        rejectedUnits: rejected,
        shippedUnits: shipped,
        inventoryVarianceUnits: inventoryVariance.toString(),
        cashVarianceCdf: cashVariance.toString(),
        inventoryCountCount: counts.length,
        cashClosureCount: cash.length
      };
      const saved = await tx.operationalClosure.create({ data: { businessDate: date, inventoryVariance, cashVariance, justification: parsed.data.justification?.trim() || null, summary, closedById: access.user.id } });
      const directors = await tx.appUser.findMany({ where: { role: 'DG', active: true }, select: { id: true } });
      for (const director of directors) await tx.appNotification.create({ data: { userId: director.id, eventKey: `daily-closure:${saved.id}:${director.id}`, title: 'Rapport journalier validé', body: `La journée du ${parsed.data.businessDate} est clôturée. CA: ${formatMoney(revenue.toNumber(), access.organization.currency)}, production conforme: ${produced}, rebuts: ${rejected}, écarts stock: ${inventoryVariance.toString()}.`, href: '/dashboard/overview' } });
      await tx.auditLog.create({ data: { actorId: access.user.id, action: 'CLOSE_OPERATIONAL_DAY', entity: 'OperationalClosure', entityId: saved.id, afterData: summary } });
      return saved;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json(closure, { status: 201 });
  } catch (error) {
    const reason = error instanceof Error ? error.message : '';
    const status = reason === 'JOUR_DEJA_CLOTURE' ? 409 : 422;
    const text = reason.startsWith('COMPTAGES_MANQUANTS:') ? `Comptage dépôt manquant : ${reason.slice(20)}.` : reason.startsWith('CAISSES_MANQUANTES:') ? `Clôture de caisse manquante : ${reason.slice(18)}.` : reason.startsWith('JUSTIFICATION_DEPOT_REQUISE:') ? `Le dépôt doit justifier l'écart négatif : ${reason.slice(28)}.` : reason === 'JUSTIFICATION_MANAGER_REQUISE' ? 'Les écarts doivent être justifiés par le Manager.' : reason === 'JOUR_DEJA_CLOTURE' ? 'Cette journée est déjà clôturée.' : 'La clôture opérationnelle a échoué.';
    return NextResponse.json({ error: text }, { status });
  }
}

/** Rejouable sans doublon (même `Idempotency-Key`), notamment après une saisie hors ligne. */
export async function POST(request: Request) {
  const access = await authorizeApi(['DG', 'MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT']);
  if ('response' in access) return access.response;
  return withIdempotency(access.db, request, 'daily-closure', () => handlePOST(request));
}
