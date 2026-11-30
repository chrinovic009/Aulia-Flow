import { z } from 'zod';
import { NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/auth/app-access';
import { withIdempotency } from '@/lib/idempotency';

const receiptInput = z.object({
  lotId: z.string().min(1),
  acceptedQty: z.number().int().min(0),
  rejectedQty: z.number().int().min(0).default(0),
  location: z.string().trim().min(1).max(120),
  visualNote: z.string().trim().max(500).optional()
});

export async function GET() {
  const access = await authorizeApi(['DG', 'MANAGER', 'LOGISTICS', 'DEPOT']);
  if ('response' in access) return access.response;
  const { db } = access;
  const receipts = await db.depotReceipt.findMany({ include: { lot: { include: { product: true } } }, orderBy: { receivedAt: 'desc' }, take: 500 });
  return NextResponse.json(receipts, { headers: { 'Cache-Control': 'no-store' } });
}

async function handlePOST(request: Request) {
  const access = await authorizeApi(['DEPOT']);
  if ('response' in access) return access.response;
  const { db } = access;
  const parsed = receiptInput.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Réception invalide.', details: parsed.error.flatten() }, { status: 400 });
  const value = parsed.data;
  try {
    const receipt = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "ProductionLot" WHERE "id" = ${value.lotId} FOR UPDATE`;
      const lot = await tx.productionLot.findUnique({ where: { id: value.lotId }, include: { product: true } });
      if (!lot || lot.status !== 'COMPLETED') throw new Error('LOT_NON_RECEVABLE');
      if (value.acceptedQty + value.rejectedQty !== lot.quantity) throw new Error('QUANTITE_INCORRECTE');
      const saved = await tx.depotReceipt.create({ data: { ...value, receivedById: access.user.id } });
      await tx.productionLot.update({ where: { id: lot.id }, data: { status: 'RECEIVED_BY_DEPOT' } });
      if (value.acceptedQty > 0) await tx.stockMovement.create({ data: { kind: 'FINISHED_PRODUCT', productId: lot.productId, lotId: lot.id, quantity: value.acceptedQty, unitCostBase: lot.unitCostBase, reference: lot.lotCode, location: value.location, note: value.visualNote, createdById: access.user.id } });
      if (value.acceptedQty > 0 && access.organization.modules.includes('consignment') && lot.product.returnableContainer) await tx.stockMovement.create({ data: { kind: 'RETURNABLE_CONTAINER', productId: lot.productId, quantity: value.acceptedQty, reference: lot.lotCode, location: value.location, note: 'Emballages pleins reçus', createdById: access.user.id } });
      await tx.auditLog.create({ data: { actorId: access.user.id, action: 'RECEIVE', entity: 'DepotReceipt', entityId: saved.id, afterData: { lotCode: lot.lotCode, acceptedQty: value.acceptedQty, rejectedQty: value.rejectedQty } } });
      const managers = await tx.appUser.findMany({ where: { role: { in: ['MANAGER', 'DG'] }, active: true }, select: { id: true, role: true } });
      for (const manager of managers) await tx.appNotification.create({ data: { userId: manager.id, eventKey: `depot-receipt:${saved.id}:${manager.id}`, title: 'Lot réceptionné', body: `${lot.lotCode}: ${value.acceptedQty} accepté(s), ${value.rejectedQty} rejeté(s).`, href: manager.role === 'DG' ? '/dashboard/production' : '/dashboard/manager/production' } });
      return saved;
    });
    return NextResponse.json(receipt, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    const status = message === 'LOT_NON_RECEVABLE' ? 409 : message === 'QUANTITE_INCORRECTE' ? 400 : 409;
    return NextResponse.json({ error: message || 'La réception a échoué.' }, { status });
  }
}

/** Rejouable sans doublon (même `Idempotency-Key`), notamment après une saisie hors ligne. */
export async function POST(request: Request) {
  const access = await authorizeApi(['DG', 'MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT']);
  if ('response' in access) return access.response;
  return withIdempotency(access.db, request, 'depot-receipts', () => handlePOST(request));
}
