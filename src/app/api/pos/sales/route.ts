import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { authorizeApi } from '@/lib/auth/app-access';
import { rootDb } from '@/lib/db';
import { computeLines, documentNumber, linesSchema } from '@/lib/billing/lines';

const POS_ROLES = ['DG', 'FINANCE', 'MARKETING', 'DEPOT'] as const;

const saleSchema = z.object({
  clientId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
  siteId: z.string().min(1).optional(),
  customerId: z.string().min(1).optional(),
  mode: z.enum(['CASH', 'BANK_TRANSFER', 'MPESA', 'ORANGE_MONEY', 'AIRTEL_MONEY']),
  reference: z.string().trim().max(80).optional(),
  applyVat: z.boolean().optional(),
  /** Devise remise par le client (convertie au dernier taux connu) */
  payCurrency: z.enum(['CDF', 'USD', 'EUR', 'XAF', 'ZAR']).optional(),
  lines: linesSchema
});

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Vente au comptoir : ticket (facture de caisse), encaissement immédiat et sortie
 * de stock du point de vente, en une seule opération. Rejouable hors ligne sans
 * doublon grâce à `clientId`.
 */
export async function POST(request: Request) {
  const access = await authorizeApi(POS_ROLES, { action: 'pos.sell', anyModule: ['pos'] });
  if ('response' in access) return access.response;
  const parsed = saleSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Vente invalide.' }, { status: 400 });
  const input = parsed.data;
  const { db, organization, user } = access;

  const existing = await db.invoice.findFirst({ where: { id: input.clientId }, include: { lines: true } });
  if (existing) return NextResponse.json({ sale: existing, replayed: true });

  // Le point de vente : celui de l'utilisateur, sinon celui qu'il a choisi.
  const siteId = access.siteId ?? input.siteId ?? null;
  if (siteId && !access.siteId && !(await db.site.findFirst({ where: { id: siteId, active: true }, select: { id: true } })))
    return NextResponse.json({ error: 'Point de vente introuvable.' }, { status: 404 });
  // Caisse déjà clôturée aujourd'hui pour ce point de vente : plus de vente sur cette journée.
  const today = new Date().toISOString().slice(0, 10);
  if (await db.posClosing.findFirst({ where: { siteKey: siteId ?? 'central', businessDate: new Date(`${today}T00:00:00Z`) }, select: { id: true } }))
    return NextResponse.json({ error: 'La caisse de ce point de vente est clôturée pour aujourd’hui.' }, { status: 409 });

  const org = await rootDb.organization.findUnique({ where: { id: organization.id }, select: { vatRegistered: true, vatRate: true } });
  const vatRate = input.applyVat && org?.vatRegistered ? Number(org.vatRate) : 0;
  // Le prix des articles du catalogue fait autorité : prix du point de vente, sinon prix général.
  const productIds = input.lines.flatMap((line) => (line.productId ? [line.productId] : []));
  const tariffs = productIds.length
    ? await db.tariff.findMany({
        where: { productId: { in: productIds }, customerId: null, validFrom: { lte: new Date() }, OR: [{ validUntil: null }, { validUntil: { gt: new Date() } }], AND: [{ OR: [{ siteId: null }, ...(siteId ? [{ siteId }] : [])] }] },
        orderBy: { validFrom: 'desc' },
        select: { productId: true, siteId: true, unitPrice: true }
      })
    : [];
  const catalogPrice = (productId: string) => (tariffs.find((t) => t.productId === productId && siteId && t.siteId === siteId) ?? tariffs.find((t) => t.productId === productId && !t.siteId))?.unitPrice;
  const priced = input.lines.map((line) => {
    const price = line.productId ? catalogPrice(line.productId) : undefined;
    return price !== undefined && Number(price) > 0 ? { ...line, unitPrice: Number(price) } : line;
  });
  const { lines, total: net } = computeLines(priced);
  const taxAmount = round((net * vatRate) / 100);
  const total = round(net + taxAmount);
  if (total <= 0) return NextResponse.json({ error: 'Le ticket est vide.' }, { status: 400 });
  const tracked = organization.modules.includes('inventory');
  let foreign: { foreignAmount: number; foreignCurrency: 'CDF' | 'USD' | 'EUR' | 'XAF' | 'ZAR'; exchangeRate: number } | null = null;
  if (input.payCurrency && input.payCurrency !== organization.currency) {
    const rate = await db.exchangeRate.findFirst({ where: { currency: input.payCurrency }, orderBy: { validFrom: 'desc' } });
    if (!rate) return NextResponse.json({ error: `Aucun taux de change pour ${input.payCurrency}.` }, { status: 400 });
    foreign = { foreignAmount: round(total / Number(rate.rate)), foreignCurrency: input.payCurrency, exchangeRate: Number(rate.rate) };
  }

  try {
    const sale = await db.$transaction(async (tx) => {
      let customerId = input.customerId;
      if (customerId) {
        if (!(await tx.customer.findFirst({ where: { id: customerId, active: true }, select: { id: true } }))) throw new Error('CLIENT_INCONNU');
      } else {
        const walkIn = (await tx.customer.findFirst({ where: { name: 'Client comptant' }, select: { id: true } })) ?? (await tx.customer.create({ data: { name: 'Client comptant', category: 'Comptant' }, select: { id: true } }));
        customerId = walkIn.id;
      }

      // Stock disponible au point de vente pour chaque article suivi.
      if (tracked) {
        const needed = new Map<string, number>();
        for (const line of lines) if (line.productId) needed.set(line.productId, (needed.get(line.productId) ?? 0) + line.quantity);
        for (const [productId, quantity] of needed) {
          const stock = await tx.stockMovement.aggregate({ where: { productId, kind: 'FINISHED_PRODUCT', siteId }, _sum: { quantity: true } });
          if ((stock._sum.quantity ?? new Prisma.Decimal(0)).lessThan(quantity)) throw new Error(`STOCK:${productId}`);
        }
      }

      const invoice = await tx.invoice.create({
        data: {
          id: input.clientId,
          invoiceNo: documentNumber('TK'),
          kind: 'POS',
          customerId,
          subtotal: total,
          paidAmount: total,
          taxRate: vatRate,
          taxAmount,
          currency: organization.currency,
          siteId,
          createdById: user.id,
          lines: { create: lines.map((line) => ({ description: line.description, productId: line.productId ?? null, quantity: line.quantity, unitPrice: line.unitPrice, amount: line.amount })) }
        },
        include: { lines: true }
      });
      await tx.payment.create({
        data: { requestKey: input.clientId, customerId, invoiceId: invoice.id, amount: total, mode: input.mode, reference: input.reference || invoice.invoiceNo, receivedById: user.id, siteId, ...(foreign ?? {}) }
      });
      if (tracked) {
        const movements = lines.filter((line) => line.productId).map((line) => ({ kind: 'FINISHED_PRODUCT' as const, productId: line.productId!, quantity: -line.quantity, reference: invoice.invoiceNo, note: 'Vente au comptoir', createdById: user.id, siteId }));
        if (movements.length) await tx.stockMovement.createMany({ data: movements });
      }
      await tx.auditLog.create({ data: { actorId: user.id, action: 'POS_SALE', entity: 'Invoice', entityId: invoice.id, afterData: { ticket: invoice.invoiceNo, total, mode: input.mode, siteId } } });
      return invoice;
    });
    return NextResponse.json({ sale }, { status: 201 });
  } catch (error) {
    const reason = error instanceof Error ? error.message : '';
    if (reason === 'CLIENT_INCONNU') return NextResponse.json({ error: 'Client introuvable.' }, { status: 404 });
    if (reason.startsWith('STOCK:')) {
      const product = await db.product.findFirst({ where: { id: reason.slice(6) }, select: { name: true } });
      return NextResponse.json({ error: `Stock insuffisant au point de vente pour ${product?.name ?? 'un article'}.` }, { status: 409 });
    }
    throw error;
  }
}
