import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { authorizeApi } from '@/lib/auth/app-access';
import { canEditRegister, readFields, TENANT_ROLES } from '@/lib/registers/access';
import { entryTitle, validateEntry } from '@/lib/registers/fields';

type RouteContext = { params: Promise<{ id: string }> };

async function loadEntry(id: string) {
  const access = await authorizeApi(TENANT_ROLES, { action: 'registers.edit', anyModule: ['registers'] });
  if ('response' in access) return access;
  const entry = await access.db.recordEntry.findUnique({ where: { id }, include: { type: true } });
  if (!entry || !canEditRegister(access.user.role, entry.type))
    return { response: NextResponse.json({ error: 'Fiche introuvable ou non modifiable.' }, { status: 404 }) };
  return { access, entry };
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const loaded = await loadEntry((await params).id);
  if ('response' in loaded) return loaded.response;
  const { access, entry } = loaded;
  const body = (await request.json().catch(() => null)) as { data?: Record<string, unknown> } | null;
  if (!body?.data || typeof body.data !== 'object') return NextResponse.json({ error: 'Fiche vide.' }, { status: 400 });
  const fields = readFields(entry.type.fields);
  const result = validateEntry(fields, body.data);
  if (!result.success) return NextResponse.json({ error: 'Fiche incomplète.', fieldErrors: result.errors }, { status: 400 });
  const updated = await access.db.recordEntry.update({
    where: { id: entry.id },
    data: { title: entryTitle(fields, result.data), data: result.data as unknown as Prisma.InputJsonValue, updatedById: access.user.id }
  });
  return NextResponse.json({ entry: updated });
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const { id } = await params;
  const loaded = await loadEntry(id);
  // Déjà supprimée (rejeu hors ligne) : rien à faire.
  if ('response' in loaded && loaded.response.status === 404) {
    const access = await authorizeApi(TENANT_ROLES, { anyModule: ['registers'] });
    if (!('response' in access) && !(await access.db.recordEntry.findUnique({ where: { id }, select: { id: true } }))) return NextResponse.json({ ok: true, replayed: true });
  }
  if ('response' in loaded) return loaded.response;
  const { access, entry } = loaded;
  await access.db.recordEntry.delete({ where: { id: entry.id } });
  await access.db.auditLog.create({
    data: { actorId: access.user.id, action: 'REGISTER_ENTRY_DELETED', entity: 'RecordEntry', entityId: entry.id, beforeData: { title: entry.title, register: entry.type.name } }
  });
  return NextResponse.json({ ok: true });
}
