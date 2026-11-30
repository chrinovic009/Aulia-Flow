import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/auth/app-access';
import { withIdempotency } from '@/lib/idempotency';

const preorderInput = z.object({
  customerId: z.string().min(1).optional(),
  walkInCustomer: z.object({
    name: z.string().trim().min(2).max(160),
    phone: z.string().trim().min(5).max(40),
    address: z.string().trim().min(3).max(300)
  }).optional(),
  recipientName: z.string().trim().max(160).optional(),
  recipientAddress: z.string().trim().max(300).optional(),
  recipientPhone: z.string().trim().max(40).optional(),
  shippingMode: z.enum(['DELIVERY', 'PICKUP']),
  creditSale: z.boolean().default(false),
  requestedFor: z.string().datetime().optional(),
  note: z.string().trim().max(500).optional(),
  items: z.array(z.object({
    productId: z.string().min(1),
    containerMode: z.enum(['PURCHASE', 'REFILL']).default('PURCHASE'),
    quantity: z.number().int().positive()
  })).min(1)
}).refine((value) => Boolean(value.customerId) !== Boolean(value.walkInCustomer), {
  message: 'Choisissez un distributeur existant ou saisissez les coordonnées d’un client de passage.'
}).refine((value) => !value.walkInCustomer || !value.creditSale, {
  message: 'Une commande de passage doit être réglée au comptant.'
}).refine((value) => !value.customerId || value.shippingMode !== 'DELIVERY' || Boolean(value.recipientName && value.recipientPhone && value.recipientAddress), {
  message: 'Pour une livraison à un distributeur, indiquez le destinataire, son téléphone et l’adresse de livraison.'
});

export async function GET() {
  const access = await authorizeApi(['DG', 'MARKETING', 'FINANCE', 'MANAGER', 'LOGISTICS', 'PRODUCTION']);
  if ('response' in access) return access.response;
  const { db } = access;
  const orders = await db.preorder.findMany({ include: { customer: true, items: { include: { product: true } } }, orderBy: { requestedAt: 'desc' }, take: 1000 });
  return NextResponse.json(orders, { headers: { 'Cache-Control': 'no-store' } });
}

async function handlePOST(request: Request) {
  const access = await authorizeApi(['MARKETING']);
  if ('response' in access) return access.response;
  const { db } = access;
  const parsed = preorderInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Commande invalide.', details: parsed.error.flatten() }, { status: 400 });
  const input = parsed.data;
  try {
    const customer = input.customerId ? await db.customer.findFirst({ where: { id: input.customerId, active: true } }) : null;
    if (input.customerId && !customer) return NextResponse.json({ error: 'Le client est introuvable ou archivé.' }, { status: 404 });
    const products = await db.product.findMany({ where: { id: { in: input.items.map((item) => item.productId) }, active: true }, select: { id: true, name: true, format: true, returnableContainer: true } });
    if (new Set(products.map((product) => product.id)).size !== new Set(input.items.map((item) => item.productId)).size) {
      return NextResponse.json({ error: 'Un produit de la commande est introuvable ou archivé.' }, { status: 400 });
    }
    const productById = new Map(products.map((product) => [product.id, product]));
    const consignment = access.organization.modules.includes('consignment');
    const invalidRefill = input.items.some((item) => item.containerMode === 'REFILL' && !(consignment && productById.get(item.productId)?.returnableContainer));
    if (invalidRefill) return NextResponse.json({ error: 'Le remplissage dans l’emballage du client est réservé aux références consignées.' }, { status: 400 });
    const orderCode = `CMD-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${randomUUID().slice(0, 6).toUpperCase()}`;
    const order = await db.$transaction(async (tx) => {
      const orderCustomer = customer ?? await tx.customer.create({ data: {
        name: input.walkInCustomer!.name,
        phone: input.walkInCustomer!.phone,
        address: input.walkInCustomer!.address,
        category: 'Détail',
        creditLimit: '0'
      } });
      const created = await tx.preorder.create({
        data: {
          orderCode,
          customerId: orderCustomer.id,
          requestedFor: input.requestedFor ? new Date(input.requestedFor) : null,
          shippingMode: input.shippingMode,
          creditSale: input.creditSale,
          note: input.note,
          recipientName: input.recipientName || null,
          recipientAddress: input.recipientAddress || null,
          recipientPhone: input.recipientPhone || null,
          createdById: access.user.id,
          status: 'PENDING_FINANCE',
          items: { create: input.items }
        },
        include: { customer: true, items: { include: { product: true } } }
      });
      await tx.auditLog.create({ data: { actorId: access.user.id, action: 'CREATE', entity: 'Preorder', entityId: created.id, afterData: { orderCode, customer: orderCustomer.name, recipientName: input.recipientName ?? null } } });
      const financeUsers = await tx.appUser.findMany({ where: { role: 'FINANCE', active: true }, select: { id: true } });
      for (const finance of financeUsers) await tx.appNotification.create({ data: { userId: finance.id, eventKey: `preorder:${created.id}:${finance.id}`, title: 'Nouvelle commande à vérifier', body: `${orderCode} de ${orderCustomer.name} (${input.creditSale ? 'à crédit' : 'comptant'}). Préparez la facture et le bon de sortie.`, href: '/dashboard/finance-team/sales' } });
      return created;
    });
    return NextResponse.json(order, { status: 201 });
  } catch (error) {
    console.error('Échec de création de commande marketing', error);
    const failure = error && typeof error === 'object' ? error as { code?: unknown; message?: unknown; cause?: { code?: unknown } } : {};
    const code = String(failure.code ?? failure.cause?.code ?? '');
    const detail = String(failure.message ?? 'Erreur inconnue');
    const connectionFailure = ['P1001', 'P1017', 'ECONNRESET', '57P01', '08006', '08003'].includes(code) || /server has closed|connection terminated|connection reset/i.test(detail);
    const missingColumn = code === 'P2022' || /column .* does not exist/i.test(detail);
    const status = code === 'P2002' ? 409 : connectionFailure || missingColumn ? 503 : 500;
    const message = connectionFailure
      ? 'La connexion PostgreSQL a été interrompue. Vérifiez que le serveur de base est actif, puis réessayez.'
      : missingColumn
        ? 'La base n’a pas encore reçu les dernières migrations. Exécutez npm run db:deploy puis redémarrez l’application.'
        : code === 'P2002'
          ? 'Une commande portant cette référence existe déjà. Rechargez la page avant de réessayer.'
          : process.env.NODE_ENV !== 'production'
            ? `Erreur API (${code || 'sans code'}) : ${detail}`
            : 'La commande n’a pas pu être enregistrée. Vérifiez les données et réessayez.';
    return NextResponse.json({ error: message }, { status });
  }
}

/** Rejouable sans doublon (même `Idempotency-Key`), notamment après une saisie hors ligne. */
export async function POST(request: Request) {
  const access = await authorizeApi(['DG', 'MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT']);
  if ('response' in access) return access.response;
  return withIdempotency(access.db, request, 'preorders', () => handlePOST(request));
}
