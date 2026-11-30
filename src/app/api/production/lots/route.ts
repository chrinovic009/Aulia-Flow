import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/auth/app-access';
import { withIdempotency } from '@/lib/idempotency';

const lotInput = z.object({
  productId: z.string().min(1),
  lineName: z.string().trim().min(1).max(80),
  shiftName: z.string().trim().min(1).max(50),
  quantity: z.number().int().positive(),
  rejected: z.number().int().min(0).default(0),
  startedAt: z.string().datetime(),
  completedAt: z.string().datetime().optional(),
  consumptions: z.array(z.object({ materialId: z.string().min(1), quantity: z.number().positive() })).default([])
    .superRefine((items, context) => {
      const seen = new Set<string>();
      items.forEach((item, index) => {
        if (seen.has(item.materialId)) context.addIssue({ code: 'custom', path: [index, 'materialId'], message: 'Un intrant ne peut apparaître qu’une fois.' });
        seen.add(item.materialId);
      });
    })
}).refine((value) => value.rejected <= value.quantity, { path: ['rejected'], message: 'Les rebuts dépassent la quantité produite.' });

export async function GET() {
  const access = await authorizeApi(['DG', 'MANAGER', 'LOGISTICS', 'PRODUCTION', 'DEPOT']);
  if ('response' in access) return access.response;
  const { db } = access;
  const lots = await db.productionLot.findMany({ include: { product: true, receipt: true }, orderBy: { startedAt: 'desc' }, take: 500 });
  return NextResponse.json(lots, { headers: { 'Cache-Control': 'no-store' } });
}

async function handlePOST(request: Request) {
  const access = await authorizeApi(['PRODUCTION']);
  if ('response' in access) return access.response;
  const { db } = access;
  const parsed = lotInput.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Saisie du lot invalide.', details: parsed.error.flatten() }, { status: 400 });
  const value = parsed.data;
  const product = await db.product.findFirst({ where: { id: value.productId, active: true } });
  if (!product) return NextResponse.json({ error: 'La référence est introuvable ou archivée.' }, { status: 404 });

  try {
    const lot = await db.$transaction(async (tx) => {
      const conformingQty = value.quantity - value.rejected;
      const materialCostById = new Map<string, Prisma.Decimal | null>();
      let totalProductionCost = new Prisma.Decimal(0);
      let productionCostKnown = value.consumptions.length > 0;
      const is20L = access.organization.modules.includes('consignment') && product.returnableContainer;
      if (is20L && conformingQty > 0) {
        await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" = ${product.id} FOR UPDATE`;
        const emptyContainers = await tx.stockMovement.aggregate({ where: { productId: product.id, kind: 'RETURNABLE_CONTAINER' }, _sum: { quantity: true } });
        if ((emptyContainers._sum.quantity?.toNumber() ?? 0) < conformingQty) throw new Error('BONBONNES_VIDES_INSUFFISANTES');
      }
      for (const use of [...value.consumptions].sort((a, b) => a.materialId.localeCompare(b.materialId))) {
        await tx.$queryRaw`SELECT "id" FROM "Material" WHERE "id" = ${use.materialId} FOR UPDATE`;
        const material = await tx.material.findFirst({ where: { id: use.materialId, active: true } });
        if (!material) throw new Error('INTRANT_INCONNU');
        const ledger = await tx.stockMovement.findMany({ where: { materialId: use.materialId, kind: 'RAW_MATERIAL' }, select: { quantity: true, unitCostBase: true } });
        const balance = ledger.reduce((sum, movement) => sum.plus(movement.quantity), new Prisma.Decimal(0));
        if (balance.lessThan(use.quantity)) throw new Error(`STOCK_INSUFFISANT:${material.name}`);
        const allCosted = ledger.every((movement) => movement.unitCostBase !== null);
        const costValue = allCosted ? ledger.reduce((sum, movement) => sum.plus(movement.quantity.mul(movement.unitCostBase!)), new Prisma.Decimal(0)) : null;
        const averageCost = costValue && balance.greaterThan(0) ? costValue.div(balance) : null;
        materialCostById.set(use.materialId, averageCost);
        if (averageCost) totalProductionCost = totalProductionCost.plus(averageCost.mul(use.quantity));
        else productionCostKnown = false;
      }
      const productionCostBase = productionCostKnown && conformingQty > 0 ? totalProductionCost : null;
      const unitCostBase = productionCostBase?.div(conformingQty) ?? null;
      const startedAt = new Date(value.startedAt);
      const lotCode = `LOT-${startedAt.toISOString().slice(0, 10).replaceAll('-', '')}-${randomUUID().slice(0, 6).toUpperCase()}`;
      const createdLot = await tx.productionLot.create({
        data: {
          lotCode,
          productId: product.id,
          lineName: value.lineName,
          shiftName: value.shiftName,
          quantity: value.quantity,
          rejected: value.rejected,
          productionCostBase,
          unitCostBase,
          startedAt,
          completedAt: value.completedAt ? new Date(value.completedAt) : null,
          createdById: access.user.id,
          consumptions: { create: value.consumptions.map((item) => ({ materialId: item.materialId, quantity: item.quantity })) },
          stockMovements: { create: value.consumptions.map((item) => ({ organizationId: access.organization.id, kind: 'RAW_MATERIAL', materialId: item.materialId, quantity: -item.quantity, unitCostBase: materialCostById.get(item.materialId), reference: lotCode, createdById: access.user.id, note: 'Consommation du lot de production' })) }
        },
        include: { product: true }
      });
      if (is20L && conformingQty > 0) await tx.stockMovement.create({ data: { kind: 'RETURNABLE_CONTAINER', productId: product.id, quantity: -conformingQty, reference: lotCode, note: 'Emballages vides réutilisés pour le conditionnement', createdById: access.user.id } });
      const depotUsers = await tx.appUser.findMany({ where: { role: 'DEPOT', active: true }, select: { id: true } });
      for (const depot of depotUsers) await tx.appNotification.create({ data: { userId: depot.id, eventKey: `production-lot:${createdLot.id}:${depot.id}`, title: 'Lot à réceptionner', body: `${lotCode}: ${value.quantity} unité(s), dont ${conformingQty} conforme(s), à réceptionner.`, href: '/dashboard/depot-team/receipts' } });
      await tx.auditLog.create({ data: { actorId: access.user.id, action: 'CREATE', entity: 'ProductionLot', entityId: createdLot.id, afterData: { lotCode, quantity: value.quantity, rejected: value.rejected, productionCostBase: productionCostBase?.toString() ?? null, unitCostBase: unitCostBase?.toString() ?? null } } });
      return createdLot;
    });
    return NextResponse.json(lot, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message === 'INTRANT_INCONNU') return NextResponse.json({ error: 'Un intrant de la saisie est inconnu ou archivé.' }, { status: 400 });
    if (message.startsWith('STOCK_INSUFFISANT:')) return NextResponse.json({ error: `Stock insuffisant : ${message.split(':')[1]}` }, { status: 409 });
    if (message === 'BONBONNES_VIDES_INSUFFISANTES') return NextResponse.json({ error: 'Le stock d’emballages vides réutilisables est insuffisant pour ce conditionnement.' }, { status: 409 });
    return NextResponse.json({ error: 'La création du lot a échoué.' }, { status: 409 });
  }
}

/** Rejouable sans doublon (même `Idempotency-Key`), notamment après une saisie hors ligne. */
export async function POST(request: Request) {
  const access = await authorizeApi(['DG', 'MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT']);
  if ('response' in access) return access.response;
  return withIdempotency(access.db, request, 'production-lots', () => handlePOST(request));
}
