import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeApi } from '@/lib/auth/app-access';

type RouteContext = { params: Promise<{ id: string }> };

const schema = z.object({
  siteId: z.string().min(1).nullable().optional(),
  customRoleId: z.string().min(1).nullable().optional()
});

/** Rattachement d'un compte à un site et/ou à un rôle personnalisé (DG). */
export async function PATCH(request: Request, { params }: RouteContext) {
  const access = await authorizeApi(['DG'], { strictRole: true });
  if ('response' in access) return access.response;
  const { id } = await params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Rattachement invalide.' }, { status: 400 });
  const target = await access.db.appUser.findUnique({ where: { id }, select: { id: true, role: true, fullName: true } });
  if (!target) return NextResponse.json({ error: 'Compte introuvable.' }, { status: 404 });
  if (target.role === 'AULIA') return NextResponse.json({ error: 'Compte de la plateforme : non modifiable.' }, { status: 403 });
  if (target.role === 'DG' && parsed.data.customRoleId) return NextResponse.json({ error: 'Le DG garde toujours son rôle complet.' }, { status: 400 });
  if (parsed.data.siteId && !(await access.db.site.findFirst({ where: { id: parsed.data.siteId, active: true }, select: { id: true } })))
    return NextResponse.json({ error: 'Site introuvable ou inactif.' }, { status: 404 });
  if (parsed.data.customRoleId && !(await access.db.customRole.findUnique({ where: { id: parsed.data.customRoleId }, select: { id: true } })))
    return NextResponse.json({ error: 'Rôle introuvable.' }, { status: 404 });
  const user = await access.db.appUser.update({
    where: { id },
    data: {
      ...(parsed.data.siteId !== undefined ? { siteId: parsed.data.siteId } : {}),
      ...(parsed.data.customRoleId !== undefined ? { customRoleId: parsed.data.customRoleId } : {})
    },
    select: { id: true, siteId: true, customRoleId: true }
  });
  await access.db.auditLog.create({
    data: { actorId: access.user.id, action: 'USER_SCOPE_UPDATED', entity: 'AppUser', entityId: id, afterData: { siteId: user.siteId, customRoleId: user.customRoleId } }
  });
  return NextResponse.json({ user });
}
