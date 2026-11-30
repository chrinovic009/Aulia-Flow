import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeApi } from '@/lib/auth/app-access';

const schema = z.object({ siteId: z.string().min(1), productId: z.string().min(1), unitPrice: z.coerce.number().min(0).nullable() });

/** Prix d'un article dans un point de vente (null = revenir au prix général). */
export async function PUT(request: Request) {
  const access = await authorizeApi(['DG', 'MARKETING'], { anyModule: ['pos'] });
  if ('response' in access) return access.response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Prix invalide.' }, { status: 400 });
  const { siteId, productId, unitPrice } = parsed.data;
  const [site, product] = await Promise.all([
    access.db.site.findFirst({ where: { id: siteId }, select: { id: true } }),
    access.db.product.findFirst({ where: { id: productId }, select: { id: true } })
  ]);
  if (!site || !product) return NextResponse.json({ error: 'Point de vente ou article introuvable.' }, { status: 404 });
  const now = new Date();
  await access.db.$transaction(async (tx) => {
    // L'ancien prix du site est clos ; l'historique est conservé.
    await tx.tariff.updateMany({ where: { siteId, productId, customerId: null, OR: [{ validUntil: null }, { validUntil: { gt: now } }] }, data: { validUntil: now } });
    if (unitPrice !== null) await tx.tariff.create({ data: { siteId, productId, customerType: 'Point de vente', unitPrice, validFrom: now, createdById: access.user.id } });
  });
  return NextResponse.json({ ok: true });
}
