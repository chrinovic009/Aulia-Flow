import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { authorizeApi, canDo } from '@/lib/auth/app-access';
import { withIdempotency } from '@/lib/idempotency';
import { receptionStatus } from '@/lib/billing/lines';
import { PURCHASING_ROLES, purchaseActionSchema } from '@/lib/purchasing/schemas';

type RouteContext = { params: Promise<{ id: string }> };

const ACTION_ROLES = {
  receive: ['DG', 'MANAGER', 'LOGISTICS'],
  cancel: ['DG', 'MANAGER', 'FINANCE'],
  pay: ['DG', 'FINANCE']
} as const;

/** Réception (entrée en stock), annulation ou paiement d'un bon de commande. */
async function handlePATCH(request: Request, { params }: RouteContext) {
  const access = await authorizeApi(PURCHASING_ROLES, { anyModule: ['purchasing'] });
  if ('response' in access) return access.response;
  const { id } = await params;
  const parsed = purchaseActionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Action invalide.' }, { status: 400 });
  const input = parsed.data;
  const actionKey = ({ receive: 'purchases.receive', pay: 'purchases.pay', cancel: 'purchases.cancel' } as const)[input.action];
  if (!(ACTION_ROLES[input.action] as readonly string[]).some((role) => access.grants.roles.includes(role as never)) || !canDo(access, actionKey))
    return NextResponse.json({ error: 'Votre poste ne permet pas cette action.' }, { status: 403 });
  const { db, organization, user } = access;
  const withInventory = organization.modules.includes('inventory');

  try {
    const order = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "PurchaseOrder" WHERE "id" = ${id} FOR UPDATE`;
      const order = await tx.purchaseOrder.findUnique({ where: { id }, include: { lines: true, supplier: true, expenses: { select: { amount: true } } } });
      if (!order) throw new Error('INTROUVABLE');

      if (input.action === 'cancel') {
        if (order.status !== 'ORDERED' && order.status !== 'DRAFT') throw new Error('DEJA_RECU');
        const updated = await tx.purchaseOrder.update({ where: { id }, data: { status: 'CANCELLED' } });
        await tx.auditLog.create({ data: { actorId: user.id, action: 'PURCHASE_CANCELLED', entity: 'PurchaseOrder', entityId: id } });
        return updated;
      }

      if (input.action === 'receive') {
        if (order.status === 'CANCELLED' || order.status === 'RECEIVED') throw new Error('CLOTURE');
        const byId = new Map(order.lines.map((line) => [line.id, line]));
        const received = new Map<string, number>();
        for (const item of input.lines) {
          const line = byId.get(item.lineId);
          if (!line) throw new Error('LIGNE_INCONNUE');
          const remaining = line.quantity.minus(line.receivedQty);
          if (new Prisma.Decimal(item.quantity).greaterThan(remaining)) throw new Error('TROP_RECU');
          received.set(line.id, item.quantity);
        }
        for (const [lineId, quantity] of received) {
          const line = byId.get(lineId)!;
          await tx.purchaseOrderLine.update({ where: { id: lineId }, data: { receivedQty: line.receivedQty.plus(quantity) } });
          // Entrée en stock si l'article est suivi.
          if (withInventory && (line.materialId || line.productId))
            await tx.stockMovement.create({
              data: {
                kind: line.materialId ? 'RAW_MATERIAL' : 'FINISHED_PRODUCT',
                materialId: line.materialId,
                productId: line.materialId ? null : line.productId,
                quantity,
                unitCostBase: line.unitPrice,
                reference: order.code,
                note: `Réception fournisseur ${order.supplier.name}`,
                createdById: user.id
              }
            });
        }
        const lines = order.lines.map((line) => ({
          quantity: line.quantity.toNumber(),
          receivedQty: line.receivedQty.toNumber() + (received.get(line.id) ?? 0)
        }));
        const status = receptionStatus(lines);
        const updated = await tx.purchaseOrder.update({ where: { id }, data: { status, ...(status === 'RECEIVED' ? { receivedAt: new Date() } : {}) } });
        await tx.auditLog.create({
          data: { actorId: user.id, action: 'PURCHASE_RECEIVED', entity: 'PurchaseOrder', entityId: id, afterData: { status, lines: Object.fromEntries(received) } }
        });
        return updated;
      }

      // Paiement au fournisseur : une dépense rattachée au bon et au fournisseur.
      if (order.status === 'CANCELLED') throw new Error('CLOTURE');
      const paid = order.expenses.reduce((sum, expense) => sum.plus(expense.amount), new Prisma.Decimal(0));
      if (paid.plus(input.amount).greaterThan(order.total)) throw new Error('TROP_PAYE');
      await tx.expense.create({
        data: {
          category: 'Achats fournisseurs',
          description: `Règlement ${order.code}`,
          supplier: order.supplier.name,
          supplierId: order.supplierId,
          purchaseOrderId: order.id,
          amount: input.amount,
          invoiceRef: input.reference || null,
          approvedById: user.id,
          spentById: user.id
        }
      });
      await tx.auditLog.create({
        data: { actorId: user.id, action: 'PURCHASE_PAID', entity: 'PurchaseOrder', entityId: id, afterData: { amount: input.amount, currency: order.currency } }
      });
      return order;
    });
    return NextResponse.json({ order });
  } catch (error) {
    const reason = error instanceof Error ? error.message : '';
    const messages: Record<string, [string, number]> = {
      INTROUVABLE: ['Bon de commande introuvable.', 404],
      DEJA_RECU: ['Ce bon a déjà été reçu, au moins en partie : il ne peut plus être annulé.', 409],
      CLOTURE: ['Ce bon de commande est clôturé.', 409],
      LIGNE_INCONNUE: ['Ligne inconnue sur ce bon de commande.', 400],
      TROP_RECU: ['La quantité reçue dépasse la quantité restant à recevoir.', 409],
      TROP_PAYE: ['Ce paiement dépasse le montant du bon de commande.', 409]
    };
    const known = messages[reason];
    if (known) return NextResponse.json({ error: known[0] }, { status: known[1] });
    throw error;
  }
}

/** Rejouable sans doublon (même `Idempotency-Key`), notamment après une saisie hors ligne. */
export async function PATCH(request: Request, context: RouteContext) {
  const access = await authorizeApi(['DG', 'MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT']);
  if ('response' in access) return access.response;
  return withIdempotency(access.db, request, 'purchase-order-action', () => handlePATCH(request, context));
}
