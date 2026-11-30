import { NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/auth/app-access';
import { customRoleSchema as roleSchema } from '@/lib/auth/custom-role-schema';
import { sanitizeCustomPages } from '@/config/workspaces';
import { sanitizeActions } from '@/config/actions';

export async function GET() {
  const access = await authorizeApi(['DG'], { strictRole: true });
  if ('response' in access) return access.response;
  const roles = await access.db.customRole.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { users: true } } } });
  return NextResponse.json({ roles });
}

export async function POST(request: Request) {
  const access = await authorizeApi(['DG'], { strictRole: true });
  if ('response' in access) return access.response;
  const parsed = roleSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Rôle invalide.' }, { status: 400 });
  const pages = sanitizeCustomPages(parsed.data.pages);
  if (!pages.length) return NextResponse.json({ error: 'Choisissez au moins une page.' }, { status: 400 });
  try {
    const role = await access.db.customRole.create({
      data: { name: parsed.data.name, description: parsed.data.description || null, pages, restrictActions: parsed.data.restrictActions ?? false, actions: sanitizeActions(parsed.data.actions ?? []), createdById: access.user.id }
    });
    await access.db.auditLog.create({ data: { actorId: access.user.id, action: 'CUSTOM_ROLE_CREATED', entity: 'CustomRole', entityId: role.id, afterData: { name: role.name, pages } } });
    return NextResponse.json({ role }, { status: 201 });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') return NextResponse.json({ error: 'Un rôle porte déjà ce nom.' }, { status: 409 });
    throw error;
  }
}
