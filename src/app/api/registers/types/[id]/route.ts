import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { authorizeApi } from '@/lib/auth/app-access';
import { registerTypeSchema } from '@/lib/registers/access';

type RouteContext = { params: Promise<{ id: string }> };

/** Modification d'un registre (champs, accès, archivage) par le DG. */
export async function PATCH(request: Request, { params }: RouteContext) {
  const access = await authorizeApi(['DG'], { anyModule: ['registers'], strictRole: true });
  if ('response' in access) return access.response;
  const { id } = await params;
  const parsed = registerTypeSchema.partial().safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Registre invalide.', details: z.flattenError(parsed.error) }, { status: 400 });
  const existing = await access.db.recordType.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: 'Registre introuvable.' }, { status: 404 });
  const { fields, description, ...rest } = parsed.data;
  const type = await access.db.recordType.update({
    where: { id },
    data: {
      ...rest,
      ...(description !== undefined ? { description: description || null } : {}),
      ...(fields ? { fields: fields as unknown as Prisma.InputJsonValue } : {})
    }
  });
  await access.db.auditLog.create({
    data: {
      actorId: access.user.id,
      action: 'REGISTER_UPDATED',
      entity: 'RecordType',
      entityId: type.id,
      beforeData: { name: existing.name, active: existing.active },
      afterData: { name: type.name, active: type.active }
    }
  });
  return NextResponse.json({ type });
}

/** Suppression définitive : seulement si le registre est vide. */
export async function DELETE(_request: Request, { params }: RouteContext) {
  const access = await authorizeApi(['DG'], { anyModule: ['registers'], strictRole: true });
  if ('response' in access) return access.response;
  const { id } = await params;
  const existing = await access.db.recordType.findUnique({ where: { id }, include: { _count: { select: { entries: true } } } });
  if (!existing) return NextResponse.json({ error: 'Registre introuvable.' }, { status: 404 });
  if (existing._count.entries > 0)
    return NextResponse.json({ error: 'Ce registre contient des fiches : archivez-le plutôt que de le supprimer.' }, { status: 409 });
  await access.db.recordType.delete({ where: { id } });
  await access.db.auditLog.create({
    data: { actorId: access.user.id, action: 'REGISTER_DELETED', entity: 'RecordType', entityId: id, beforeData: { name: existing.name } }
  });
  return NextResponse.json({ ok: true });
}
