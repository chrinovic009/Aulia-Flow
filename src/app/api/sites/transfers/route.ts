import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { authorizeApi } from '@/lib/auth/app-access';
import { transferSchema } from '@/lib/sites/schemas';

/**
 * Transfert de stock entre deux sites : une sortie au départ et une entrée à
 * l'arrivée, au même coût. Réservé aux utilisateurs qui voient toute l'entreprise.
 */
export async function POST(request: Request) {
  const access = await authorizeApi(['DG', 'MANAGER', 'LOGISTICS'], { action: 'stock.transfer', anyModule: ['inventory'] });
  if ('response' in access) return access.response;
  if (access.siteId) return NextResponse.json({ error: 'Seule une personne qui voit tous les sites peut transférer du stock.' }, { status: 403 });
  const parsed = transferSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Transfert invalide.' }, { status: 400 });
  const input = parsed.data;
  const { db, user } = access;
  // « __central » : stock non affecté à un site (saisi avant la création des sites).
  const fromSiteId = input.fromSiteId === '__central' ? null : input.fromSiteId;
  const toSiteId = input.toSiteId === '__central' ? null : input.toSiteId;
  const wanted = [fromSiteId, toSiteId].filter((id): id is string => Boolean(id));
  const found = await db.site.findMany({ where: { id: { in: wanted }, active: true }, select: { id: true, name: true } });
  if (found.length !== wanted.length) return NextResponse.json({ error: 'Site introuvable ou inactif.' }, { status: 404 });
  const sites = [...found, { id: null, name: 'Stock central' }];
  const kind = input.productId ? ('FINISHED_PRODUCT' as const) : ('RAW_MATERIAL' as const);
  const item = input.productId ? { productId: input.productId } : { materialId: input.materialId };
  const reference = `TR-${Date.now().toString(36).toUpperCase()}`;
  try {
    await db.$transaction(async (tx) => {
      const ledger = await tx.stockMovement.findMany({ where: { kind, siteId: fromSiteId, ...item }, select: { quantity: true, unitCostBase: true } });
      const available = ledger.reduce((sum, row) => sum.plus(row.quantity), new Prisma.Decimal(0));
      if (available.lessThan(input.quantity)) throw new Error('STOCK_INSUFFISANT');
      const valued = ledger.filter((row) => row.unitCostBase && row.quantity.greaterThan(0));
      const unitCostBase = valued.length ? valued[valued.length - 1].unitCostBase : null;
      const from = sites.find((site) => site.id === fromSiteId)!.name;
      const to = sites.find((site) => site.id === toSiteId)!.name;
      await tx.stockMovement.createMany({
        data: [
          { kind, ...item, siteId: fromSiteId, quantity: -input.quantity, unitCostBase, reference, note: `Transfert vers ${to}${input.note ? ` · ${input.note}` : ''}`, createdById: user.id },
          { kind, ...item, siteId: toSiteId, quantity: input.quantity, unitCostBase, reference, note: `Transfert depuis ${from}${input.note ? ` · ${input.note}` : ''}`, createdById: user.id }
        ]
      });
      await tx.auditLog.create({ data: { actorId: user.id, action: 'STOCK_TRANSFERRED', entity: 'StockMovement', entityId: reference, afterData: { from, to, quantity: input.quantity, ...item } } });
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'STOCK_INSUFFISANT')
      return NextResponse.json({ error: 'Stock insuffisant sur le site de départ.' }, { status: 409 });
    throw error;
  }
  return NextResponse.json({ ok: true, reference }, { status: 201 });
}
