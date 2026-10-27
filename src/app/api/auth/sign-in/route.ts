import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import {
  createPasswordChangeSessionResponse,
  createSessionResponse,
  verifyPassword
} from '@/lib/auth/app-access';

const schema = z.object({
  username: z.string().trim().toLowerCase().min(1).max(80),
  password: z.string().min(1).max(200)
});
function pinHash(username: string, pin: string) {
  const secret = process.env.APP_INVITATION_PIN_SECRET;
  if (!secret) throw new Error('APP_INVITATION_PIN_SECRET doit être configurée.');
  return createHmac('sha256', secret).update(`${username}:${pin}`).digest('hex');
}
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json(
      { error: 'Identifiant ou mot de passe/PIN invalide.' },
      { status: 400 }
    );
  try {
    const { username, password } = parsed.data;
    const user = await db.appUser.findUnique({ where: { username } });
    if (!user?.active)
      return NextResponse.json(
        { error: 'Identifiant ou mot de passe/PIN incorrect.' },
        { status: 401 }
      );
    if (user.mustChangePassword && user.temporaryPinHash) {
      if (user.temporaryPinLockedAt || user.temporaryPinAttempts >= 5)
        return NextResponse.json(
          {
            error:
              'PIN provisoire verrouillé. Demandez au créateur du compte de réinitialiser l’accès.'
          },
          { status: 423 }
        );
      const expected = Buffer.from(user.temporaryPinHash, 'hex');
      const actual = Buffer.from(pinHash(username, password), 'hex');
      const valid =
        /^\d{4}$/.test(password) &&
        expected.length === actual.length &&
        expected.length > 0 &&
        timingSafeEqual(expected, actual);
      if (!valid) {
        const attempts = user.temporaryPinAttempts + 1;
        await db.appUser.update({
          where: { id: user.id },
          data: {
            temporaryPinAttempts: attempts,
            temporaryPinLockedAt: attempts >= 5 ? new Date() : null
          }
        });
        return NextResponse.json(
          {
            error:
              attempts >= 5
                ? 'PIN provisoire verrouillé. Demandez au créateur du compte de réinitialiser l’accès.'
                : 'Identifiant ou mot de passe/PIN incorrect.'
          },
          { status: attempts >= 5 ? 423 : 401 }
        );
      }
      return createPasswordChangeSessionResponse(user.id, { mustChangePassword: true });
    }
    if (!user.passwordHash || !(await verifyPassword(password, user.passwordHash)))
      return NextResponse.json(
        { error: 'Identifiant ou mot de passe/PIN incorrect.' },
        { status: 401 }
      );
    return createSessionResponse(user.id, {
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        email: user.email,
        role: user.role
      }
    });
  } catch {
    return NextResponse.json(
      {
        error:
          'Connexion temporairement indisponible. Vérifiez que le serveur Aulia Flow et PostgreSQL sont accessibles, puis réessayez.'
      },
      { status: 503 }
    );
  }
}
