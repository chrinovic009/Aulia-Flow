import { z } from 'zod';
import { NextResponse } from 'next/server';
import { authorizeApi, APP_ROLES } from '@/lib/auth/app-access';

type RouteContext = { params: Promise<{ id: string }> };
const productUpdate = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  format: z.string().trim().min(1).max(80).optional(),
  unit: z.string().trim().min(1).max(30).optional(),
  litersPerUnit: z.number().positive().max(1_000_000).nullable().optional(),
  returnableContainer: z.boolean().optional(),
  minimumStock: z.number().int().min(0).optional(),
  active: z.boolean().optional()
}).strict();

export async function GET(_request: Request, { params }: RouteContext) {
  const access = await authorizeApi(APP_ROLES);
  if ('response' in access) return access.response;
  const { db } = access;
  const { id } = await params;
  const product = await db.product.findUnique({ where: { id } });
  return product ? NextResponse.json(product, { headers: { 'Cache-Control': 'no-store' } }) : NextResponse.json({ error: 'Produit introuvable.' }, { status: 404 });
}

export async function PUT(request: Request, { params }: RouteContext) {
  const access = await authorizeApi(['MANAGER']);
  if ('response' in access) return access.response;
  const { db } = access;
  const { id } = await params;
  const parsed = productUpdate.safeParse(await request.json());
  if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) return NextResponse.json({ error: 'Modification produit invalide.' }, { status: 400 });
  const before = await db.product.findUnique({ where: { id } });
  if (!before) return NextResponse.json({ error: 'Produit introuvable.' }, { status: 404 });
  try {
    const product = await db.product.update({ where: { id }, data: parsed.data });
    await db.auditLog.create({ data: { actorId: access.user.id, action: 'UPDATE', entity: 'Product', entityId: id, beforeData: { name: before.name, format: before.format, active: before.active }, afterData: { name: product.name, format: product.format, active: product.active } } });
    return NextResponse.json(product);
  } catch {
    return NextResponse.json({ error: 'La modification du produit a échoué.' }, { status: 409 });
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const access = await authorizeApi(['MANAGER']);
  if ('response' in access) return access.response;
  const { db } = access;
  const { id } = await params;
  const product = await db.product.update({ where: { id }, data: { active: false } }).catch(() => null);
  if (!product) return NextResponse.json({ error: 'Produit introuvable.' }, { status: 404 });
  await db.auditLog.create({ data: { actorId: access.user.id, action: 'ARCHIVE', entity: 'Product', entityId: id, afterData: { active: false } } });
  return NextResponse.json({ success: true });
}
