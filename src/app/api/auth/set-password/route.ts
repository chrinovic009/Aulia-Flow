import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { rootDb as db } from '@/lib/db';
import { hashPassword, SESSION_COOKIE, tokenHash } from '@/lib/auth/app-access';

const schema = z.object({ password: z.string().min(12).max(200), confirmation: z.string().min(12).max(200) }).refine((value) => value.password === value.confirmation, { path: ['confirmation'] });
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Choisissez deux mots de passe identiques de 12 caractères minimum.' }, { status: 400 });
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return NextResponse.json({ error: 'Session requise. Reconnectez-vous avec votre PIN provisoire.' }, { status: 401 });
  const session = await db.authSession.findUnique({ where: { tokenHash: tokenHash(token) }, include: { user: true } });
  if (!session || session.expiresAt <= new Date() || !session.user.active || !session.user.mustChangePassword || !session.passwordChangeOnly) return NextResponse.json({ error: 'Cette session ne permet pas de changer le mot de passe.' }, { status: 403 });
  const passwordHash = await hashPassword(parsed.data.password);
  await db.$transaction([
    db.appUser.update({ where: { id: session.userId }, data: { passwordHash, temporaryPinHash: null, temporaryPinAttempts: 0, temporaryPinLockedAt: null, mustChangePassword: false } }),
    db.authSession.update({ where: { id: session.id }, data: { passwordChangeOnly: false, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) } }),
    db.auditLog.create({ data: { organizationId: session.user.organizationId, actorId: session.userId, action: 'FIRST_PASSWORD_SET', entity: 'AppUser', entityId: session.userId } })
  ]);
  return NextResponse.json({ ok: true });
}
