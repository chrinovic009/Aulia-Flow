import { NextResponse } from 'next/server';
import { rootDb } from '@/lib/db';
import { z } from 'zod';
import { APP_ROLES, authorizeApi, hashPassword, verifyPassword } from '@/lib/auth/app-access';

const profileSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.email().trim().toLowerCase().max(254),
  currentPassword: z.string().max(200).optional().default(''),
  newPassword: z.string().max(200).optional().default(''),
  confirmation: z.string().max(200).optional().default('')
});

export async function PATCH(request: Request) {
  const access = await authorizeApi(APP_ROLES);
  if ('response' in access) return access.response;
  const { db } = access;
  const user = access.user;
  const parsed = profileSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Nom, adresse e-mail ou mot de passe invalide.' }, { status: 400 });

  const { fullName, email, currentPassword, newPassword, confirmation } = parsed.data;
  if (Boolean(newPassword) !== Boolean(confirmation)) {
    return NextResponse.json({ error: 'Saisissez et confirmez le nouveau mot de passe.' }, { status: 400 });
  }
  if (newPassword && newPassword.length < 12) {
    return NextResponse.json({ error: 'Le nouveau mot de passe doit contenir au moins 12 caractères.' }, { status: 400 });
  }
  if (newPassword && newPassword !== confirmation) {
    return NextResponse.json({ error: 'La confirmation du nouveau mot de passe ne correspond pas.' }, { status: 400 });
  }
  if (newPassword && (!currentPassword || !user.passwordHash || !(await verifyPassword(currentPassword, user.passwordHash)))) {
    return NextResponse.json({ error: 'Le mot de passe actuel est incorrect.' }, { status: 403 });
  }

  const duplicateEmail = await rootDb.appUser.findFirst({ where: { email, NOT: { id: user.id } }, select: { id: true } });
  if (duplicateEmail) return NextResponse.json({ error: 'Cette adresse e-mail est déjà utilisée.' }, { status: 409 });

  try {
    const updated = await db.$transaction(async (tx) => {
      const result = await tx.appUser.update({
        where: { id: user.id },
        data: { fullName, email, ...(newPassword ? { passwordHash: await hashPassword(newPassword) } : {}) },
        select: { id: true, fullName: true, email: true }
      });
      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: newPassword ? 'USER_PROFILE_AND_PASSWORD_UPDATED' : 'USER_PROFILE_UPDATED',
          entity: 'AppUser', entityId: user.id,
          beforeData: { fullName: user.fullName, email: user.email },
          afterData: { fullName: result.fullName, email: result.email }
        }
      });
      return result;
    });
    return NextResponse.json({ user: updated });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
      return NextResponse.json({ error: 'Cette adresse e-mail est déjà utilisée.' }, { status: 409 });
    }
    throw error;
  }
}
