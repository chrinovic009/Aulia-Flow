import { z } from 'zod';
import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { authorizeApi } from '@/lib/auth/app-access';
import { isTransientConnectionError, withDatabaseConnectionRetry } from '@/lib/db';

const paymentInput = z.object({
  invoiceId: z.string().min(1).optional(),
  shipmentId: z.string().min(1).optional(),
  customerId: z.string().min(1),
  amount: z.string().regex(/^\d+(\.\d{1,2})?$/, 'Saisissez un montant avec au maximum deux décimales.'),
  mode: z.enum(['CASH', 'BANK_TRANSFER', 'MPESA', 'ORANGE_MONEY', 'AIRTEL_MONEY']),
  confirmRepeatedAmount: z.boolean().optional(),
  reference: z.string().trim().max(120).optional()
}).refine((value) => value.invoiceId || value.shipmentId, { message: 'Sélectionnez une facture ou un bon de sortie pour rattacher cet encaissement.' });

function paymentReference() {
  return `ENC-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
}

function matchesPayment(payment: { customerId: string; invoiceId: string | null; shipmentId: string | null; amount: { equals(value: string): boolean }; mode: string; reference: string | null }, input: z.infer<typeof paymentInput>) {
  const invoiceMatches = payment.invoiceId === (input.invoiceId ?? null) || (!input.invoiceId && Boolean(input.shipmentId) && payment.shipmentId === input.shipmentId);
  const shipmentMatches = payment.shipmentId === (input.shipmentId ?? null) || (!input.shipmentId && Boolean(input.invoiceId) && payment.invoiceId === input.invoiceId);
  return payment.customerId === input.customerId && invoiceMatches && shipmentMatches && payment.amount.equals(input.amount) &&
    payment.mode === input.mode && payment.reference === (input.reference || null);
}

export async function GET() {
  const access = await authorizeApi(['DG', 'FINANCE']);
  if ('response' in access) return access.response;
  const { db } = access;
  const payments = await db.payment.findMany({ include: { customer: true, invoice: true, shipment: true }, orderBy: { receivedAt: 'desc' }, take: 1000 });
  return NextResponse.json(payments, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  const access = await authorizeApi(['FINANCE'], { action: 'payments.create' });
  if ('response' in access) return access.response;
  const { db } = access;
  const parsed = paymentInput.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Vérifiez le client, la facture ou le bon, le montant et le mode de paiement.', details: parsed.error.flatten() }, { status: 400 });
  const requestKey = request.headers.get('Idempotency-Key');
  if (!requestKey || !z.string().uuid().safeParse(requestKey).success) {
    return NextResponse.json({ error: 'Clé de soumission absente ou invalide. Réessayez depuis le formulaire.' }, { status: 400 });
  }
  const input = parsed.data;
  try {
    const result = await withDatabaseConnectionRetry(() => db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${requestKey}, 0))`;
      const prior = await tx.payment.findUnique({ where: { requestKey } });
      if (prior) {
        if (!matchesPayment(prior, input)) throw new Error('CLE_REUTILISEE');
        return { payment: prior, replay: true };
      }
      const customer = await tx.customer.findFirst({ where: { id: input.customerId, active: true } });
      if (!customer) throw new Error('CLIENT_INCONNU');
      const amount = new Prisma.Decimal(input.amount);
      if (!amount.isFinite() || !amount.greaterThan(0)) throw new Error('MONTANT_INVALIDE');
      let invoice = null;
      if (input.invoiceId) {
        invoice = await tx.invoice.findFirst({ where: { id: input.invoiceId, customerId: customer.id } });
        if (!invoice) throw new Error('FACTURE_INVALIDE');
      }
      let shipment = null;
      if (input.shipmentId) {
        shipment = await tx.shipment.findFirst({ where: { id: input.shipmentId, customerId: customer.id }, include: { preorder: true } });
        if (!shipment) throw new Error('BON_INVALIDE');
      }
      if (invoice && shipment && invoice.shipmentId !== shipment.id) throw new Error('FACTURE_INVALIDE');
      if (!invoice && shipment) invoice = await tx.invoice.findUnique({ where: { shipmentId: shipment.id } });
      if (!invoice) throw new Error('FACTURE_ABSENTE');
      await tx.$queryRaw`SELECT "id" FROM "Invoice" WHERE "id" = ${invoice.id} FOR UPDATE`;
      invoice = await tx.invoice.findFirst({ where: { id: invoice.id, customerId: customer.id } });
      if (!invoice || (input.shipmentId && invoice.shipmentId !== input.shipmentId)) throw new Error('FACTURE_INVALIDE');
      // Une facture de services n'a pas de bon de sortie : on ne verrouille que la facture.
      if (invoice.shipmentId) {
        await tx.$queryRaw`SELECT "id" FROM "Shipment" WHERE "id" = ${invoice.shipmentId} FOR UPDATE`;
        shipment = await tx.shipment.findFirst({ where: { id: invoice.shipmentId, customerId: customer.id }, include: { preorder: true } });
        if (!shipment) throw new Error('BON_INVALIDE');
      } else shipment = null;
      const recordedPayments = await tx.payment.findMany({
        where: shipment ? { OR: [{ invoiceId: invoice.id }, { shipmentId: shipment.id }] } : { invoiceId: invoice.id },
        select: { amount: true }
      });
      if (recordedPayments.some((payment) => payment.amount.equals(amount)) && !input.confirmRepeatedAmount) throw new Error('MONTANT_DEJA_ENREGISTRE');
      const effectivePaid = Prisma.Decimal.max(invoice.paidAmount, recordedPayments.reduce((total, payment) => total.plus(payment.amount), new Prisma.Decimal(0)));
      if (effectivePaid.plus(amount).greaterThan(invoice.subtotal)) throw new Error('FACTURE_INVALIDE');
      const paidAfterPayment = effectivePaid.plus(amount);
      await tx.invoice.update({ where: { id: invoice.id }, data: { paidAmount: paidAfterPayment } });
      const reference = input.reference?.trim() || paymentReference();
      const created = await tx.payment.create({ data: { requestKey, customerId: customer.id, invoiceId: invoice.id, shipmentId: shipment?.id ?? null, amount: input.amount, mode: input.mode, reference, receivedById: access.user.id } });
      await tx.auditLog.create({ data: { actorId: access.user.id, action: 'RECEIVE_PAYMENT', entity: 'Payment', entityId: created.id, afterData: { amount: input.amount, currency: invoice.currency, mode: input.mode, invoiceNo: invoice.invoiceNo } } });
      return { payment: created, replay: false };
    }));
    return NextResponse.json(result.payment, { status: result.replay ? 200 : 201 });
  } catch (error) {
    const reason = error instanceof Error ? error.message : '';
    const connectionFailure = isTransientConnectionError(error);
    if (connectionFailure) console.error('Connexion PostgreSQL indisponible pendant l’enregistrement d’un paiement.', error);
    const errorText = connectionFailure
      ? 'PostgreSQL est temporairement indisponible. Le formulaire peut être soumis à nouveau sans créer de doublon.'
      : reason === 'CLIENT_INCONNU'
        ? 'Client introuvable.'
        : reason === 'FACTURE_INVALIDE'
          ? 'Facture absente, client incorrect ou montant supérieur au solde dû.'
          : reason === 'MONTANT_DEJA_ENREGISTRE'
            ? 'Un encaissement de ce montant existe déjà sur cette facture. Confirmez dans le formulaire s’il s’agit d’un nouveau règlement distinct.'
          : reason === 'FACTURE_ABSENTE'
            ? 'Ce bon de sortie n’a pas encore de facture associée. Préparez la commande depuis Finance > Ventes avant d’enregistrer le règlement.'
          : reason === 'BON_INVALIDE'
            ? 'Bon de sortie introuvable pour ce client.'
            : reason === 'CLE_REUTILISEE'
              ? 'Cette clé de soumission a déjà servi pour un paiement différent. Soumettez à nouveau le formulaire.'
              : 'Le paiement n’a pas été enregistré. Vérifiez les données et consultez le journal du serveur.';
    const status = connectionFailure ? 503 : ['CLIENT_INCONNU'].includes(reason) ? 404 : ['FACTURE_INVALIDE', 'BON_INVALIDE', 'CLE_REUTILISEE', 'MONTANT_DEJA_ENREGISTRE'].includes(reason) ? 409 : 500;
    return NextResponse.json({ error: errorText }, { status });
  }
}
