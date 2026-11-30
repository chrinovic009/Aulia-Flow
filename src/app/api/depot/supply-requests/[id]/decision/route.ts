import { Prisma } from '@prisma/client';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeApi } from '@/lib/auth/app-access';
import { withIdempotency } from '@/lib/idempotency';

const decisionSchema = z.object({ decision: z.enum(['FULFILL', 'REJECT']) });

async function handlePOST(request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await authorizeApi(['DEPOT']);
  if ('response' in access) return access.response;
  const { db } = access;

  const { id } = await context.params;
  const parsed = decisionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Décision de demande invalide.' }, { status: 400 });

  try {
    const result = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "SupplyRequest" WHERE "id" = ${id} FOR UPDATE`;
      const supplyRequest = await tx.supplyRequest.findUnique({ where: { id }, include: { material: true } });
      if (!supplyRequest) throw new Error('DEMANDE_INTROUVABLE');
      if (supplyRequest.status !== 'PENDING') throw new Error('DEMANDE_DEJA_TRAITEE');

      const resolvedAt = new Date();
      if (parsed.data.decision === 'REJECT') {
        const rejected = await tx.supplyRequest.update({
          where: { id },
          data: {
            status: 'REJECTED'
          }
        });
        await tx.auditLog.create({ data: { actorId: access.user.id, action: 'SUPPLY_REQUEST_REJECTED', entity: 'SupplyRequest', entityId: id, afterData: { status: 'REJECTED', material: supplyRequest.material.name, quantity: supplyRequest.quantity.toString() } } });
        return rejected;
      }

      await tx.$queryRaw`SELECT "id" FROM "Material" WHERE "id" = ${supplyRequest.materialId} FOR UPDATE`;
      const ledger = await tx.stockMovement.findMany({
        where: { materialId: supplyRequest.materialId, kind: 'RAW_MATERIAL' },
        select: { quantity: true, unitCostBase: true }
      });
      const available = ledger.reduce((sum, movement) => sum.plus(movement.quantity), new Prisma.Decimal(0));
      if (available.lessThan(supplyRequest.quantity)) throw new Error('STOCK_INTRANT_INSUFFISANT');
      const costKnown = ledger.length > 0 && ledger.every((movement) => movement.unitCostBase !== null);
      const stockValue = costKnown
        ? ledger.reduce((sum, movement) => sum.plus(movement.quantity.mul(movement.unitCostBase!)), new Prisma.Decimal(0))
        : null;
      const unitCostBase = stockValue && available.greaterThan(0) ? stockValue.div(available) : null;

      await tx.stockMovement.create({
        data: {
          kind: 'RAW_MATERIAL',
          materialId: supplyRequest.materialId,
          quantity: supplyRequest.quantity.negated(),
          unitCostBase,
          reference: `DEMANDE-${supplyRequest.id}`,
          location: 'Sortie magasin vers production',
          note: `Demande d’intrant servie · ${supplyRequest.note ?? ''}`.trim(),
          createdById: access.user.id
        }
      });

      const fulfilled = await tx.supplyRequest.update({
        where: { id },
        data: {
          status: 'DELIVERED',
          fulfilledById: access.user.id,
          fulfilledAt: resolvedAt
        }
      });
      await tx.auditLog.create({ data: { actorId: access.user.id, action: 'SUPPLY_REQUEST_DELIVERED', entity: 'SupplyRequest', entityId: id, afterData: { status: 'DELIVERED', material: supplyRequest.material.name, quantity: supplyRequest.quantity.toString() } } });
      return fulfilled;
    });

    return NextResponse.json(result);
  } catch (error) {
    const reason = error instanceof Error ? error.message : '';
    const messages: Record<string, string> = {
      DEMANDE_INTROUVABLE: 'Cette demande d’intrant est introuvable.',
      DEMANDE_DEJA_TRAITEE: 'Cette demande a déjà été traitée.',
      STOCK_INTRANT_INSUFFISANT: 'Stock insuffisant : la demande reste en attente et aucun mouvement n’a été enregistré.'
    };
    if (!messages[reason]) console.error('Échec du traitement d’une demande d’intrant:', error);
    return NextResponse.json({ error: messages[reason] ?? 'Le traitement de la demande a échoué.' }, { status: messages[reason] ? 409 : 500 });
  }
}

/** Rejouable sans doublon (même `Idempotency-Key`), notamment après une saisie hors ligne. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await authorizeApi(['DG', 'MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT']);
  if ('response' in access) return access.response;
  return withIdempotency(access.db, request, 'supply-decision', () => handlePOST(request, context));
}
