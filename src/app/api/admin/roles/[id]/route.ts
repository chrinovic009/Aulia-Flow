import { NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/auth/app-access';
import { customRoleSchema } from '@/lib/auth/custom-role-schema';
import { sanitizeCustomPages } from '@/config/workspaces';
import { sanitizeActions } from '@/config/actions';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  const access = await authorizeApi(['DG'], { strictRole: true });
  if ('response' in access) return access.response;
  const { id } = await params;
  const parsed = customRoleSchema.partial().safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Rôle invalide.' }, { status: 400 });
  const existing = await access.db.customRole.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: 'Rôle introuvable.' }, { status: 404 });
  const pages = parsed.data.pages ? sanitizeCustomPages(parsed.data.pages) : undefined;
  if (pages && !pages.length) return NextResponse.json({ error: 'Choisissez au moins une page.' }, { status: 400 });
  const role = await access.db.customRole.update({
    where: { id },
    data: {
      ...(parsed.data.name ? { name: parsed.data.name } : {}),
      ...(parsed.data.description !== undefined ? { description: parsed.data.description || null } : {}),
      ...(pages ? { pages } : {}),
      ...(parsed.data.restrictActions !== undefined ? { restrictActions: parsed.data.restrictActions } : {}),
      ...(parsed.data.actions ? { actions: sanitizeActions(parsed.data.actions) } : {})
    }
  });
  await access.db.auditLog.create({
    data: { actorId: access.user.id, action: 'CUSTOM_ROLE_UPDATED', entity: 'CustomRole', entityId: id, beforeData: { pages: existing.pages }, afterData: { pages: role.pages } }
  });
  return NextResponse.json({ role });
}

/** Supprime le rôle ; les comptes rattachés reprennent leur rôle de base. */
export async function DELETE(_request: Request, { params }: RouteContext) {
  const access = await authorizeApi(['DG'], { strictRole: true });
  if ('response' in access) return access.response;
  const { id } = await params;
  const existing = await access.db.customRole.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: 'Rôle introuvable.' }, { status: 404 });
  await access.db.customRole.delete({ where: { id } });
  await access.db.auditLog.create({ data: { actorId: access.user.id, action: 'CUSTOM_ROLE_DELETED', entity: 'CustomRole', entityId: id, beforeData: { name: existing.name } } });
  return NextResponse.json({ ok: true });
}
