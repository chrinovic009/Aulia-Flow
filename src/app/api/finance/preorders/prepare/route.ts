import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { formatMoney } from '@/lib/organization/catalog';
import { authorizeApi } from '@/lib/auth/app-access';
import { withIdempotency } from '@/lib/idempotency';

const inputSchema = z.object({ preorderId: z.string().min(1) });

async function handlePOST(request: Request) {
  const access = await authorizeApi(['FINANCE']);
  if ('response' in access) return access.response;
  const { db } = access;
  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Sélectionnez une commande.' }, { status: 400 });
  const { preorderId: id } = parsed.data;
  let missingTariffFor: string | null = null;
  try {
    const result = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Preorder" WHERE "id" = ${id} FOR UPDATE`;
      const preorder = await tx.preorder.findUnique({ where: { id }, include: { customer: true, items: { include: { product: true } } } });
      if (!preorder || preorder.status !== 'PENDING_FINANCE' || preorder.shipmentId) throw new Error('COMMANDE_DEJA_TRAITEE');
      const now = new Date();
      const pricedItems: { productId: string; containerMode: string; orderedQty: number; unitPrice: Prisma.Decimal }[] = [];
      for (const item of preorder.items) {
        const tariff = await tx.tariff.findFirst({
          where: { productId: item.productId, containerMode: item.containerMode, validFrom: { lte: now }, OR: [{ validUntil: null }, { validUntil: { gte: now } }], AND: [{ OR: [{ customerId: preorder.customerId }, { customerId: null }] }, { OR: [{ customerType: { equals: preorder.customer.category, mode: 'insensitive' } }, { customerType: { equals: 'TOUS', mode: 'insensitive' } }] }] },
          orderBy: [{ customerId: 'desc' }, { validFrom: 'desc' }]
        });
        if (!tariff) {
          const operation = item.containerMode === 'REFILL' ? 'remplissage de l’emballage du client' : 'achat avec emballage';
          missingTariffFor = `${item.product.name} / ${preorder.customer.category}${item.product.returnableContainer ? ` / ${operation}` : ''}`;
          throw new Error('TARIF_MANQUANT');
        }
        pricedItems.push({ productId: item.productId, containerMode: item.containerMode, orderedQty: item.quantity, unitPrice: tariff.unitPrice });
      }
      const subtotal = pricedItems.reduce((sum, item) => sum.plus(item.unitPrice.mul(item.orderedQty)), new Prisma.Decimal(0));
      const shipment = await tx.shipment.create({ data: { slipCode: `BS-${now.toISOString().slice(0, 10).replaceAll('-', '')}-${randomUUID().slice(0, 6).toUpperCase()}`, customerId: preorder.customerId, status: 'PENDING_FINANCE', creditSale: preorder.creditSale, createdById: access.user.id, items: { create: pricedItems.map((item) => ({ ...item, currency: access.organization.currency })) } } });
      const invoice = await tx.invoice.create({ data: { invoiceNo: `FAC-${now.toISOString().slice(0, 10).replaceAll('-', '')}-${randomUUID().slice(0, 6).toUpperCase()}`, shipmentId: shipment.id, customerId: preorder.customerId, subtotal, dueAt: preorder.creditSale ? new Date(now.getTime() + 30 * 86400000) : null, createdById: access.user.id, currency: access.organization.currency } });
      await tx.preorder.update({ where: { id }, data: { shipmentId: shipment.id } });
      const previous = await tx.invoice.aggregate({ where: { customerId: preorder.customerId, OR: [{ shipmentId: null }, { shipmentId: { not: shipment.id } }] }, _sum: { subtotal: true, paidAmount: true } });
      const currentOutstanding = (previous._sum.subtotal ?? new Prisma.Decimal(0)).minus(previous._sum.paidAmount ?? new Prisma.Decimal(0));
      const overLimit = preorder.creditSale && currentOutstanding.plus(subtotal).greaterThan(preorder.customer.creditLimit);
      if (overLimit) {
        const managers = await tx.appUser.findMany({ where: { role: 'MANAGER', active: true }, select: { id: true } });
        for (const manager of managers) await tx.appNotification.create({ data: { userId: manager.id, eventKey: `credit-limit:${shipment.id}:${manager.id}`, title: 'Dérogation de crédit à arbitrer', body: `${preorder.customer.name} dépassera son plafond sur ${shipment.slipCode}. Exposition: ${formatMoney(currentOutstanding.plus(subtotal).toNumber(), access.organization.currency)}.`, href: '/dashboard/manager/approvals' } });
      }
      await tx.auditLog.create({ data: { actorId: access.user.id, action: 'PREORDER_TO_SHIPMENT', entity: 'Shipment', entityId: shipment.id, afterData: { preorderId: id, invoiceId: invoice.id, subtotal: subtotal.toString(), creditSale: preorder.creditSale, overLimit } } });
      return { shipment, invoice, overLimit, currentOutstanding: currentOutstanding.toString(), creditLimit: preorder.customer.creditLimit.toString() };
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    const missing = message === 'TARIF_MANQUANT';
    return NextResponse.json({ error: missing ? `Aucun tarif actif pour ${missingTariffFor}. Dans Marketing > Tarification, créez un tarif pour ce produit et cette catégorie (ou choisissez « TOUS » ; la casse est ignorée), avec une période de validité incluant aujourd’hui.` : message === 'COMMANDE_DEJA_TRAITEE' ? 'Commande absente, déjà traitée ou déjà associée à un bon.' : 'La préparation de la commande a échoué.' }, { status: missing ? 422 : 409 });
  }
}

/** Rejouable sans doublon (même `Idempotency-Key`), notamment après une saisie hors ligne. */
export async function POST(request: Request) {
  const access = await authorizeApi(['DG', 'MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT']);
  if ('response' in access) return access.response;
  return withIdempotency(access.db, request, 'preorders-prepare', () => handlePOST(request));
}
