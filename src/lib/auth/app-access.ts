import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { NextResponse } from 'next/server';
import { db, withDatabaseReadRetry } from '@/lib/db';

const scrypt = promisify(scryptCallback);
export const SESSION_COOKIE = 'aulia_session';
const SESSION_DAYS = 7;
export const APP_ROLES = ['DG', 'MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT'] as const;
export type AppRole = (typeof APP_ROLES)[number];
export const ROLE_HOME: Record<AppRole, string> = {
  DG: '/dashboard/overview', MANAGER: '/dashboard/manager/operations', FINANCE: '/dashboard/finance-team/cash',
  LOGISTICS: '/dashboard/logistics-team/finished-goods', PRODUCTION: '/dashboard/atelier/lots',
  MARKETING: '/dashboard/marketing-team/orders', DEPOT: '/dashboard/depot-team/stock'
};

export function tokenHash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const [algorithm, salt, hash] = encoded.split('$');
  if (algorithm !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'hex');
  const actual = (await scrypt(password, salt, expected.length)) as Buffer;
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export async function createSessionResponse(userId: string, body: Record<string, unknown>, status = 200) {
  return createSession(userId, body, status, false);
}

export async function createPasswordChangeSessionResponse(userId: string, body: Record<string, unknown>, status = 200) {
  return createSession(userId, body, status, true);
}

async function createSession(userId: string, body: Record<string, unknown>, status: number, passwordChangeOnly: boolean) {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db.authSession.create({ data: { tokenHash: tokenHash(token), userId, expiresAt, passwordChangeOnly } });
  const response = NextResponse.json(body, { status });
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', expires: expiresAt
  });
  return response;
}

export async function getCurrentAppUser() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await withDatabaseReadRetry(() => db.authSession.findUnique({
    where: { tokenHash: tokenHash(token) }, include: { user: true }
  }));
  if (!session || session.expiresAt <= new Date() || !session.user.active) return null;
  return session.user;
}

export async function requireActiveAppUser() {
  const user = await getCurrentAppUser();
  if (!user) redirect('/auth/sign-in');
  if (user.mustChangePassword) redirect('/auth/set-password');
  return user;
}

export async function requireAppRole(expectedRole: AppRole) {
  const user = await requireActiveAppUser();
  if (user.role !== expectedRole) notFound();
  return user;
}

export async function requireAnyAppRole(allowedRoles: readonly AppRole[]) {
  const user = await requireActiveAppUser();
  if (!allowedRoles.includes(user.role)) notFound();
  return user;
}

export async function authorizeApi(allowedRoles: readonly AppRole[]) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return { response: NextResponse.json({ error: 'Authentification requise.' }, { status: 401 }) };
  const session = await withDatabaseReadRetry(() => db.authSession.findUnique({ where: { tokenHash: tokenHash(token) }, include: { user: true } }));
  if (!session || session.expiresAt <= new Date() || !session.user.active) {
    return { response: NextResponse.json({ error: 'Authentification requise.' }, { status: 401 }) };
  }
  if (session.passwordChangeOnly || session.user.mustChangePassword) {
    return { response: NextResponse.json({ error: 'Définissez votre mot de passe avant de continuer.' }, { status: 403 }) };
  }
  if (!allowedRoles.includes(session.user.role as AppRole)) {
    return { response: NextResponse.json({ error: 'Accès refusé pour ce rôle.' }, { status: 403 }) };
  }
  return { user: session.user };
}

function roleForPath(pathname: string): AppRole | 'SHARED' | null {
  if (['/dashboard', '/dashboard/chat', '/dashboard/profile', '/dashboard/notifications'].includes(pathname)) return 'SHARED';
  if (['/dashboard/overview', '/dashboard/production', '/dashboard/logistics', '/dashboard/finance', '/dashboard/commercial', '/dashboard/admin'].some((path) => pathname === path || pathname.startsWith(`${path}/`))) return 'DG';
  const scoped = [
    ['/dashboard/manager', 'MANAGER'], ['/dashboard/finance-team', 'FINANCE'], ['/dashboard/logistics-team', 'LOGISTICS'],
    ['/dashboard/atelier', 'PRODUCTION'], ['/dashboard/marketing-team', 'MARKETING'], ['/dashboard/depot-team', 'DEPOT']
  ] as const;
  return scoped.find(([base]) => pathname === base || pathname.startsWith(`${base}/`))?.[1] ?? null;
}

export async function requirePathAccess(pathname: string) {
  const role = roleForPath(pathname);
  if (!role) notFound();
  const user = await requireActiveAppUser();
  if (role !== 'SHARED' && user.role !== role) notFound();
  return user;
}

export function getHomeForRole(role: AppRole): string { return ROLE_HOME[role]; }
