import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { NextResponse } from 'next/server';
import { rootDb, withDatabaseReadRetry } from '@/lib/db';
import { tenantDb, type TenantDb } from '@/lib/tenant-db';
import {
  buildOrganizationProfile,
  type ModuleKey,
  type OrganizationProfile
} from '@/lib/organization/catalog';
import { homeForRole, isPathEnabled, resolvePathAccess, type WorkspaceRole } from '@/config/workspaces';

const scrypt = promisify(scryptCallback);
export const SESSION_COOKIE = 'aulia_session';
const SESSION_DAYS = 7;
export const APP_ROLES = ['AULIA', 'DG', 'MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT'] as const;
export type AppRole = (typeof APP_ROLES)[number];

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
  await rootDb.authSession.create({ data: { tokenHash: tokenHash(token), userId, expiresAt, passwordChangeOnly } });
  const response = NextResponse.json(body, { status });
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', expires: expiresAt
  });
  return response;
}

async function readSession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await withDatabaseReadRetry(() => rootDb.authSession.findUnique({
    where: { tokenHash: tokenHash(token) }, include: { user: { include: { organization: true } } }
  }));
  if (!session || session.expiresAt <= new Date() || !session.user.active) return null;
  // Une entreprise suspendue n'a plus accès ; les comptes AULIA gardent l'accès à la plateforme.
  if (!session.user.organization.active && !isPlatformUser(session.user)) return null;
  return session;
}

/** Compte de l'équipe AULIA (ou ancien administrateur de plateforme). */
export function isPlatformUser(user: { role: string; isPlatformAdmin: boolean }) {
  return user.role === 'AULIA' || user.isPlatformAdmin;
}

/** Utilisateur connecté, son entreprise et le client de données de cette entreprise. */
export type TenantContext = {
  user: NonNullable<Awaited<ReturnType<typeof readSession>>>['user'] & { role: AppRole };
  organization: OrganizationProfile;
  db: TenantDb;
};

function toContext(session: NonNullable<Awaited<ReturnType<typeof readSession>>>): TenantContext {
  const organization = buildOrganizationProfile(session.user.organization);
  return {
    user: session.user as TenantContext['user'],
    organization,
    db: tenantDb(session.user.organizationId, organization.currency)
  };
}

export async function getCurrentAppUser() {
  return (await readSession())?.user ?? null;
}

export async function getTenantContext(): Promise<TenantContext | null> {
  const session = await readSession();
  return session ? toContext(session) : null;
}

export async function requireTenant(): Promise<TenantContext> {
  const session = await readSession();
  if (!session) redirect('/auth/sign-in');
  if (session.user.mustChangePassword) redirect('/auth/set-password');
  return toContext(session);
}

export async function requireActiveAppUser() {
  return (await requireTenant()).user;
}

export async function requireAppRole(expectedRole: AppRole, anyModule: readonly ModuleKey[] = []) {
  const context = await requireTenant();
  if (context.user.role !== expectedRole) notFound();
  if (anyModule.length && !anyModule.some((key) => context.organization.modules.includes(key))) notFound();
  return context;
}

export async function requireAnyAppRole(allowedRoles: readonly AppRole[]) {
  const context = await requireTenant();
  if (!allowedRoles.includes(context.user.role)) notFound();
  return context;
}

export async function requirePlatformAdmin() {
  const context = await requireTenant();
  if (!isPlatformUser(context.user)) notFound();
  return context;
}

type ApiOptions = {
  /** La requête n'est acceptée que si l'entreprise a au moins un de ces modules. */
  anyModule?: readonly ModuleKey[];
};

export async function authorizeApi(allowedRoles: readonly AppRole[], options: ApiOptions = {}):
  Promise<{ response: NextResponse } | TenantContext> {
  const session = await readSession();
  if (!session) return { response: NextResponse.json({ error: 'Authentification requise.' }, { status: 401 }) };
  if (session.passwordChangeOnly || session.user.mustChangePassword) {
    return { response: NextResponse.json({ error: 'Définissez votre mot de passe avant de continuer.' }, { status: 403 }) };
  }
  if (!allowedRoles.includes(session.user.role as AppRole)) {
    return { response: NextResponse.json({ error: 'Accès refusé pour ce rôle.' }, { status: 403 }) };
  }
  const context = toContext(session);
  if (options.anyModule?.length && !options.anyModule.some((key) => context.organization.modules.includes(key))) {
    return { response: NextResponse.json({ error: 'Ce module n’est pas activé pour votre entreprise.' }, { status: 403 }) };
  }
  return context;
}

export async function authorizePlatformApi(): Promise<{ response: NextResponse } | TenantContext> {
  const session = await readSession();
  if (!session) return { response: NextResponse.json({ error: 'Authentification requise.' }, { status: 401 }) };
  if (session.passwordChangeOnly || session.user.mustChangePassword || !isPlatformUser(session.user)) {
    return { response: NextResponse.json({ error: 'Réservé aux administrateurs de la plateforme AULIA.' }, { status: 403 }) };
  }
  return toContext(session);
}

export async function requirePathAccess(pathname: string) {
  const access = resolvePathAccess(pathname);
  if (!access) notFound();
  const context = await requireTenant();
  if (access.kind === 'platform' && !isPlatformUser(context.user)) notFound();
  if (access.kind === 'role' && context.user.role !== access.role) notFound();
  if (!isPathEnabled(access, context.organization)) notFound();
  return context;
}

export function getHomeForRole(role: AppRole, organization: OrganizationProfile): string {
  return homeForRole(role as WorkspaceRole, organization);
}
