import { Prisma } from '@prisma/client';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeApi } from '@/lib/auth/app-access';
import { withIdempotency } from '@/lib/idempotency';

const schema = z.object({
  shipmentId: z.string().min(1),
  decision: z.enum(['AUTHORIZE', 'CREDIT_AUTHORIZED', 'SCHEDULE', 'REJECTED']),
  scheduledFor: z.string().datetime().optional(),
  note: z.string().trim().max(500).optional()
});

async function handlePOST(request: Request) {
  const access = await authorizeApi(['FINANCE']);
  if ('response' in access) return access.response;
  const { db } = access;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Décision Finance invalide.' }, { status: 400 });
  const { shipmentId, decision, scheduledFor, note } = parsed.data;
  if (decision === 'SCHEDULE' && !scheduledFor) {
    return NextResponse.json({ error: 'Choisissez la date et l’heure prévues pour la décision.' }, { status: 400 });
  }
  try {
    const result = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Shipment" WHERE "id" = ${shipmentId} FOR UPDATE`;
      const shipment = await tx.shipment.findUnique({ where: { id: shipmentId }, include: { customer: true, invoice: true, preorder: true } });
      if (!shipment || shipment.departureAt || shipment.financeApprovedAt || shipment.status !== 'PENDING_FINANCE') throw new Error('BON_DEJA_TRAITE');

      let paid = new Prisma.Decimal(0);
      let due = new Prisma.Decimal(0);
      if (shipment.invoice) {
        await tx.$queryRaw`SELECT "id" FROM "Invoice" WHERE "id" = ${shipment.invoice.id} FOR UPDATE`;
        const invoice = await tx.invoice.findUnique({ where: { id: shipment.invoice.id } });
        if (!invoice) throw new Error('FACTURE_ABSENTE');
        const payments = await tx.payment.findMany({ where: { OR: [{ invoiceId: invoice.id }, { shipmentId: shipment.id }] }, select: { id: true, amount: true } });
        const uniquePayments = new Map(payments.map((payment) => [payment.id, payment]));
        const recorded = [...uniquePayments.values()].reduce((sum, payment) => sum.plus(payment.amount), new Prisma.Decimal(0));
        paid = Prisma.Decimal.max(invoice.paidAmount, recorded);
        due = Prisma.Decimal.max(new Prisma.Decimal(0), invoice.subtotal.minus(paid));
      }

      if (decision === 'SCHEDULE') {
        const runAt = new Date(scheduledFor!);
        if (!Number.isFinite(runAt.getTime()) || runAt.getTime() <= Date.now()) throw new Error('DATE_PLANIFICATION_INVALIDE');
        const scheduled = await tx.shipment.update({ where: { id: shipment.id }, data: { authorizationScheduledFor: runAt, authorizationScheduledById: access.user.id } });
        await tx.auditLog.create({ data: { actorId: access.user.id, action: 'FINANCE_SCHEDULE_AUTHORIZATION', entity: 'Shipment', entityId: shipment.id, afterData: { scheduledFor: runAt.toISOString(), note } } });
        return scheduled;
      }

      if (decision === 'REJECTED') {
        if (!shipment.creditSale || !paid.isZero()) throw new Error('REJET_NON_DISPONIBLE');
        const rejected = await tx.shipment.update({ where: { id: shipment.id }, data: { financeApproved: false, status: 'REJECTED', financeApprovedAt: new Date(), financeApprovedById: access.user.id, authorizationScheduledFor: null, authorizationScheduledById: null } });
        if (shipment.preorder) await tx.preorder.update({ where: { id: shipment.preorder.id }, data: { status: 'REJECTED' } });
        await tx.auditLog.create({ data: { actorId: access.user.id, action: 'FINANCE_REJECTED', entity: 'Shipment', entityId: shipment.id, afterData: { note } } });
        return rejected;
      }

      if (decision === 'CREDIT_AUTHORIZED' && (!shipment.creditSale || !paid.isZero())) throw new Error('VENTE_NON_CREDIT');
      if (decision === 'AUTHORIZE' && due.greaterThan(0) && (!shipment.creditSale || paid.isZero())) throw new Error('PAIEMENT_INSUFFISANT');
      if (!shipment.invoice) throw new Error('FACTURE_ABSENTE');

      if (due.greaterThan(0)) {
        await tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${shipment.customerId} FOR UPDATE`;
        const priorInvoices = await tx.invoice.findMany({ where: { customerId: shipment.customerId, OR: [{ shipmentId: null }, { shipmentId: { not: shipment.id } }] }, select: { id: true, subtotal: true, paidAmount: true, payments: { select: { amount: true } }, shipment: { select: { payments: { select: { amount: true } } } } } });
        const priorExposure = priorInvoices.reduce((sum, invoice) => {
          const allPayments = [...invoice.payments, ...(invoice.shipment?.payments ?? [])];
          const paidByRows = allPayments.reduce((amount, payment) => amount.plus(payment.amount), new Prisma.Decimal(0));
          const invoicePaid = Prisma.Decimal.max(invoice.paidAmount, paidByRows);
          return sum.plus(Prisma.Decimal.max(new Prisma.Decimal(0), invoice.subtotal.minus(invoicePaid)));
        }, new Prisma.Decimal(0));
        if (priorExposure.plus(due).greaterThan(shipment.customer.creditLimit)) throw new Error('PLAFOND_DEPASSE');
      }

      const approved = await tx.shipment.update({ where: { id: shipment.id }, data: { financeApproved: true, status: 'AUTHORIZED', financeApprovedAt: new Date(), financeApprovedById: access.user.id, authorizationScheduledFor: null, authorizationScheduledById: null } });
      if (shipment.preorder) await tx.preorder.update({ where: { id: shipment.preorder.id }, data: { status: 'AUTHORIZED' } });
      const depots = await tx.appUser.findMany({ where: { role: 'DEPOT', active: true }, select: { id: true } });
      if (depots.length) await tx.appNotification.createMany({ data: depots.map((depot) => ({ userId: depot.id, eventKey: `shipment-ready:${shipment.id}:${depot.id}`, title: 'Bon prêt au chargement', body: `${shipment.slipCode} pour ${shipment.customer.name} est autorisé.`, href: '/dashboard/depot-team/loading' })), skipDuplicates: true });
      await tx.auditLog.create({ data: { actorId: access.user.id, action: `FINANCE_${decision}`, entity: 'Shipment', entityId: shipment.id, afterData: { note, paidAmount: paid.toString(), dueAmount: due.toString(), creditSale: shipment.creditSale } } });
      return approved;
    });
    return NextResponse.json(result);
  } catch (error) {
    const reason = error instanceof Error ? error.message : '';
    const messages: Record<string, string> = {
      BON_DEJA_TRAITE: 'Ce bon a déjà été décidé, chargé ou n’est plus en attente.',
      DATE_PLANIFICATION_INVALIDE: 'La date de planification doit être dans le futur.',
      REJET_NON_DISPONIBLE: 'Le rejet est disponible uniquement pour une demande à crédit sans encaissement.',
      VENTE_NON_CREDIT: 'Cette demande n’est pas une vente à crédit sans paiement.',
      PAIEMENT_INSUFFISANT: 'Cette vente comptant n’est pas entièrement réglée. Complétez le paiement ou choisissez une vente à crédit autorisée.',
      FACTURE_ABSENTE: 'Aucune facture valide n’est associée à ce bon.',
      PLAFOND_DEPASSE: 'Le solde restant dépasse le plafond de crédit autorisé au client.'
    };
    if (!messages[reason]) console.error('Échec décision Finance sur bon de sortie:', error);
    return NextResponse.json({ error: messages[reason] ?? 'La décision Finance a échoué.' }, { status: 409 });
  }
}

/** Rejouable sans doublon (même `Idempotency-Key`), notamment après une saisie hors ligne. */
export async function POST(request: Request) {
  const access = await authorizeApi(['DG', 'MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT']);
  if ('response' in access) return access.response;
  return withIdempotency(access.db, request, 'shipments-decision', () => handlePOST(request));
}
