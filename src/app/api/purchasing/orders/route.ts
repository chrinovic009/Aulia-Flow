import { NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/auth/app-access';
import { rootDb } from '@/lib/db';
import { computeLines, documentNumber } from '@/lib/billing/lines';
import { PURCHASING_ROLES, purchaseOrderSchema } from '@/lib/purchasing/schemas';

export async function GET() {
  const access = await authorizeApi(PURCHASING_ROLES, { anyModule: ['purchasing'] });
  if ('response' in access) return access.response;
  const orders = await access.db.purchaseOrder.findMany({
    include: { supplier: { select: { name: true } }, lines: true, expenses: { select: { amount: true } } },
    orderBy: { orderedAt: 'desc' },
    take: 300
  });
  return NextResponse.json({ orders }, { headers: { 'Cache-Control': 'no-store' } });
}

/** Bon de commande fournisseur. */
export async function POST(request: Request) {
  const access = await authorizeApi(PURCHASING_ROLES, { action: 'purchases.order', anyModule: ['purchasing'] });
  if ('response' in access) return access.response;
  const parsed = purchaseOrderSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Bon de commande invalide.' }, { status: 400 });
  const input = parsed.data;
  const { db, organization, user } = access;
  if (input.clientId) {
    const existing = await db.purchaseOrder.findFirst({ where: { id: input.clientId } });
    if (existing) return NextResponse.json({ order: existing, replayed: true });
  }
  const supplier = await db.supplier.findFirst({ where: { id: input.supplierId, active: true }, select: { id: true, name: true } });
  if (!supplier) return NextResponse.json({ error: 'Fournisseur introuvable.' }, { status: 404 });

  // Les articles référencés doivent appartenir à l'entreprise.
  const materialIds = input.lines.flatMap((line) => (line.materialId ? [line.materialId] : []));
  const productIds = input.lines.flatMap((line) => (line.productId ? [line.productId] : []));
  const [materials, products] = await Promise.all([
    materialIds.length ? db.material.count({ where: { id: { in: materialIds } } }) : 0,
    productIds.length ? db.product.count({ where: { id: { in: productIds } } }) : 0
  ]);
  if (materials !== new Set(materialIds).size || products !== new Set(productIds).size)
    return NextResponse.json({ error: 'Un article du bon de commande est introuvable.' }, { status: 400 });

  const { lines, total: net } = computeLines(input.lines);
  const org = await rootDb.organization.findUnique({ where: { id: organization.id }, select: { vatRegistered: true, vatRate: true } });
  const taxRate = input.applyVat && org?.vatRegistered ? Number(org.vatRate) : 0;
  const taxAmount = Math.round(net * taxRate) / 100;
  const total = Math.round((net + taxAmount) * 100) / 100;
  const order = await db.$transaction(async (tx) => {
    const created = await tx.purchaseOrder.create({
      data: {
        ...(input.clientId ? { id: input.clientId } : {}),
        code: documentNumber('BC'),
        supplierId: supplier.id,
        expectedAt: input.expectedAt ? new Date(`${input.expectedAt}T00:00:00`) : null,
        note: input.note || null,
        total,
        taxRate,
        taxAmount,
        currency: organization.currency,
        createdById: user.id,
        lines: {
          create: lines.map((line) => ({
            description: line.description,
            materialId: line.materialId ?? null,
            productId: line.productId ?? null,
            quantity: line.quantity,
            unitPrice: line.unitPrice
          }))
        }
      },
      include: { lines: true }
    });
    await tx.auditLog.create({
      data: { actorId: user.id, action: 'PURCHASE_ORDERED', entity: 'PurchaseOrder', entityId: created.id, afterData: { code: created.code, supplier: supplier.name, total } }
    });
    return created;
  });
  return NextResponse.json({ order }, { status: 201 });
}
