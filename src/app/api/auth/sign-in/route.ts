import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { rootDb as db } from '@/lib/db';
import {
  createPasswordChangeSessionResponse,
  createSessionResponse,
  verifyPassword
} from '@/lib/auth/app-access';
import { pinHash } from '@/lib/auth/pin';
import { LOCALE_COOKIE } from '@/lib/i18n/config';
import { checkThrottle, clearThrottle, clientIp, recordFailure } from '@/lib/auth/throttle';

const schema = z.object({
  username: z.string().trim().toLowerCase().min(1).max(80),
  password: z.string().min(1).max(200)
});
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json(
      { error: 'Identifiant ou mot de passe/PIN invalide.' },
      { status: 400 }
    );
  const { username } = parsed.data;
  const ip = clientIp(request);
  // Trop d'échecs récents pour cet identifiant ou cette adresse : on fait patienter.
  const wait = await checkThrottle(username, ip).catch(() => null);
  if (wait !== null)
    return NextResponse.json(
      { error: `Trop de tentatives. Réessayez dans ${wait} minute${wait > 1 ? 's' : ''}.` },
      { status: 429, headers: { 'Retry-After': String(wait * 60) } }
    );
  const response = await attempt(parsed.data);
  if (response.status === 401 || response.status === 423) await recordFailure(username, ip).catch(() => undefined);
  else if (response.ok) await clearThrottle(username).catch(() => undefined);
  return response;
}

async function attempt({ username, password }: z.infer<typeof schema>) {
  try {
    const user = await db.appUser.findUnique({ where: { username }, include: { organization: { select: { active: true } } } });
    if (!user?.active || (!user.organization.active && user.role !== 'AULIA' && !user.isPlatformAdmin))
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
    const session = await createSessionResponse(user.id, {
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        email: user.email,
        role: user.role
      }
    });
    // La langue choisie par l'utilisateur suit sa session sur chaque appareil.
    session.cookies.set(LOCALE_COOKIE, user.locale === 'en' ? 'en' : 'fr', { path: '/', maxAge: 365 * 86400, sameSite: 'lax' });
    return session;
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
