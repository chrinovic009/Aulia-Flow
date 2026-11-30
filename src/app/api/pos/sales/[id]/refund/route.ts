import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeApi } from '@/lib/auth/app-access';
import { documentNumber } from '@/lib/billing/lines';

type RouteContext = { params: Promise<{ id: string }> };

const schema = z.object({
  reason: z.string().trim().min(3, 'Indiquez le motif de l’annulation.').max(200),
  /** Retour en stock des articles (faux si la marchandise est perdue ou abîmée) */
  restock: z.boolean().default(true)
});

/**
 * Annulation ou remboursement d'un ticket de caisse : un avoir (montants négatifs)
 * annule la vente, le remboursement sort de la caisse et les articles reviennent
 * en stock. Un ticket ne peut être remboursé qu'une fois.
 */
export async function POST(request: Request, { params }: RouteContext) {
  const access = await authorizeApi(['DG', 'FINANCE', 'MARKETING', 'DEPOT'], { action: 'pos.refund', anyModule: ['pos'] });
  if ('response' in access) return access.response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Annulation invalide.' }, { status: 400 });
  const { id } = await params;
  const { db, organization, user } = access;
  const sale = await db.invoice.findUnique({ where: { id }, include: { lines: true, payments: true } });
  if (!sale || sale.kind !== 'POS') return NextResponse.json({ error: 'Ticket introuvable.' }, { status: 404 });
  if (sale.refundOfId || Number(sale.subtotal) < 0) return NextResponse.json({ error: 'Ce document est déjà un avoir.' }, { status: 400 });
  const already = await db.invoice.findFirst({ where: { refundOfId: sale.id }, select: { id: true, invoiceNo: true } });
  if (already) return NextResponse.json({ refund: already, replayed: true });
  const closed = await db.posClosing.findFirst({ where: { siteKey: sale.siteId ?? 'central', businessDate: new Date(`${sale.issuedAt.toISOString().slice(0, 10)}T00:00:00Z`) }, select: { id: true } });
  if (closed) return NextResponse.json({ error: 'La caisse de ce jour est clôturée : faites un avoir sur une facture plutôt qu’une annulation de ticket.' }, { status: 409 });

  const refund = await db.$transaction(async (tx) => {
    const credit = await tx.invoice.create({
      data: {
        invoiceNo: documentNumber('AV'),
        kind: 'POS',
        refundOfId: sale.id,
        description: `Avoir sur ${sale.invoiceNo} : ${parsed.data.reason}`,
        customerId: sale.customerId,
        subtotal: sale.subtotal.negated(),
        paidAmount: sale.paidAmount.negated(),
        taxRate: sale.taxRate,
        taxAmount: sale.taxAmount.negated(),
        currency: sale.currency,
        siteId: sale.siteId,
        createdById: user.id,
        lines: { create: sale.lines.map((l) => ({ description: l.description, productId: l.productId, quantity: l.quantity.negated(), unitPrice: l.unitPrice, amount: l.amount.negated() })) }
      }
    });
    for (const payment of sale.payments)
      await tx.payment.create({
        data: { customerId: payment.customerId, invoiceId: credit.id, amount: payment.amount.negated(), mode: payment.mode, reference: credit.invoiceNo, receivedById: user.id, siteId: sale.siteId }
      });
    if (parsed.data.restock && organization.modules.includes('inventory')) {
      const movements = sale.lines
        .filter((l) => l.productId)
        .map((l) => ({ kind: 'FINISHED_PRODUCT' as const, productId: l.productId!, quantity: l.quantity, reference: credit.invoiceNo, note: `Retour client (${sale.invoiceNo})`, createdById: user.id, siteId: sale.siteId }));
      if (movements.length) await tx.stockMovement.createMany({ data: movements });
    }
    await tx.auditLog.create({ data: { actorId: user.id, action: 'POS_REFUND', entity: 'Invoice', entityId: sale.id, afterData: { ticket: sale.invoiceNo, credit: credit.invoiceNo, reason: parsed.data.reason, restock: parsed.data.restock } } });
    return credit;
  });
  return NextResponse.json({ refund }, { status: 201 });
}
