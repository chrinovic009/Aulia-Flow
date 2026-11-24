import { NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/auth/app-access';
import { materialInput } from '../schema';

type RouteContext = { params: Promise<{ id: string }> };

export async function PUT(request: Request, { params }: RouteContext) {
  const access = await authorizeApi(['MANAGER']);
  if ('response' in access) return access.response;
  const { db } = access;
  const { id } = await params;
  const parsed = materialInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Les informations de la référence sont invalides.' }, { status: 400 });
  const before = await db.material.findUnique({ where: { id } });
  if (!before) return NextResponse.json({ error: 'Référence introuvable.' }, { status: 404 });
  try {
    const material = await db.material.update({ where: { id }, data: parsed.data });
    await db.auditLog.create({ data: { actorId: access.user.id, action: 'UPDATE', entity: 'Material', entityId: id, beforeData: { name: before.name, category: before.category, unit: before.unit, active: before.active }, afterData: { name: material.name, category: material.category, unit: material.unit, active: material.active } } });
    return NextResponse.json({ ...material, minimumStock: material.minimumStock.toNumber() });
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
    return NextResponse.json({ error: code === 'P2002' ? 'Une référence portant ce nom existe déjà.' : 'La modification de la référence a échoué.' }, { status: code === 'P2002' ? 409 : 500 });
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const access = await authorizeApi(['MANAGER']);
  if ('response' in access) return access.response;
  const { db } = access;
  const { id } = await params;
  const before = await db.material.findUnique({ where: { id } });
  if (!before) return NextResponse.json({ error: 'Référence introuvable.' }, { status: 404 });
  await db.material.update({ where: { id }, data: { active: false } });
  await db.auditLog.create({ data: { actorId: access.user.id, action: 'ARCHIVE', entity: 'Material', entityId: id, beforeData: { active: before.active }, afterData: { active: false } } });
  return NextResponse.json({ success: true });
}
