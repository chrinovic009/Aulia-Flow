import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeApi } from '@/lib/auth/app-access';
import { rootDb } from '@/lib/db';
import type { TenantDb } from '@/lib/tenant-db';

const updateSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.email().transform((value) => value.trim().toLowerCase()),
  jobTitle: z
    .string()
    .trim()
    .max(80)
    .optional()
    .transform((value) => (value === undefined ? undefined : value || null))
});

type RouteContext = { params: Promise<{ id: string }> };

async function findManageableUser(db: TenantDb, id: string, actor: { id: string; role: string }) {
  if (id === actor.id) return null;
  const where =
    actor.role === 'DG' ? { id, role: 'MANAGER' as const } : { id, role: { not: 'DG' as const } };
  return db.appUser.findFirst({ where });
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const access = await authorizeApi(['DG', 'MANAGER'], { strictRole: true });
  if ('response' in access) return access.response;
  const { db } = access;
  const { id } = await params;
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: 'Nom ou adresse e-mail invalide.' }, { status: 400 });

  const user = await findManageableUser(db, id, access.user);
  if (!user)
    return NextResponse.json(
      { error: 'Utilisateur introuvable ou modification non autorisée.' },
      { status: 404 }
    );
  const duplicate = await rootDb.appUser.findFirst({
    where: { email: parsed.data.email, id: { not: id } },
    select: { id: true }
  });
  if (duplicate)
    return NextResponse.json({ error: 'Cette adresse e-mail est déjà utilisée.' }, { status: 409 });

  try {
    const updated = await db.$transaction(async (tx) => {
      const result = await tx.appUser.update({ where: { id }, data: parsed.data });
      await tx.auditLog.create({
        data: {
          actorId: access.user.id,
          action: 'USER_UPDATED',
          entity: 'AppUser',
          entityId: id,
          beforeData: { fullName: user.fullName, email: user.email },
          afterData: parsed.data
        }
      });
      return result;
    });
    return NextResponse.json({
      user: { id: updated.id, fullName: updated.fullName, email: updated.email }
    });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
      return NextResponse.json(
        { error: 'Cette adresse e-mail est déjà utilisée.' },
        { status: 409 }
      );
    }
    throw error;
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const access = await authorizeApi(['DG', 'MANAGER'], { strictRole: true });
  if ('response' in access) return access.response;
  const { db } = access;
  const { id } = await params;
  const user = await findManageableUser(db, id, access.user);
  if (!user)
    return NextResponse.json(
      { error: 'Utilisateur introuvable ou suppression non autorisée.' },
      { status: 404 }
    );

  await db.$transaction(async (tx) => {
    await tx.authSession.deleteMany({ where: { userId: id } });
    await tx.appUser.delete({ where: { id } });
    await tx.auditLog.create({
      data: {
        actorId: access.user.id,
        action: 'USER_DELETED',
        entity: 'AppUser',
        entityId: id,
        beforeData: {
          username: user.username,
          email: user.email,
          fullName: user.fullName,
          role: user.role
        }
      }
    });
  });
  return NextResponse.json({ success: true });
}
