import { createHash, randomBytes } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { apiAllowedForPages } from '@/config/api-permissions';
import { actionAllowed, type ActionKey } from '@/config/actions';
import { notFound, redirect } from 'next/navigation';
import { NextResponse } from 'next/server';
import { rootDb, withDatabaseReadRetry } from '@/lib/db';
import { tenantDb, type TenantDb } from '@/lib/tenant-db';
import {
  buildOrganizationProfile,
  type ModuleKey,
  type OrganizationProfile
} from '@/lib/organization/catalog';
import { customRoleAllows, homeForCustomRole, homeForRole, isPathEnabled, resolvePathAccess, rolesForPages, type WorkspaceRole } from '@/config/workspaces';

export const SESSION_COOKIE = 'aulia_session';
const SESSION_DAYS = 7;
export const APP_ROLES = ['AULIA', 'DG', 'MANAGER', 'FINANCE', 'LOGISTICS', 'PRODUCTION', 'MARKETING', 'DEPOT'] as const;
export type AppRole = (typeof APP_ROLES)[number];

export function tokenHash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export { hashPassword, verifyPassword } from '@/lib/auth/password';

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
    where: { tokenHash: tokenHash(token) }, include: { user: { include: { organization: true, customRole: true, site: true } } }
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
  /**
   * Droits effectifs : rôles d'accès aux API et, pour un rôle personnalisé, la liste
   * exacte des pages autorisées (null = toutes les pages du rôle).
   */
  grants: { roles: AppRole[]; pages: string[] | null; actions: string[] | null };
  /** Site de rattachement (null = toute l'entreprise). */
  siteId: string | null;
};

/** Droits effectifs d'un utilisateur (rôle de base ou rôle personnalisé). */
export function grantsFor(user: { role: string; customRole?: { pages: string[]; restrictActions?: boolean; actions?: string[] } | null }): TenantContext['grants'] {
  // Le DG et les comptes AULIA gardent toujours leur rôle complet.
  if (user.customRole && user.role !== 'DG' && user.role !== 'AULIA') {
    return {
      roles: rolesForPages(user.customRole.pages) as AppRole[],
      pages: user.customRole.pages,
      actions: user.customRole.restrictActions ? (user.customRole.actions ?? []) : null
    };
  }
  return { roles: [user.role as AppRole], pages: null, actions: null };
}

/** L'utilisateur peut-il faire cette action (rôle personnalisé limité) ? */
export function canDo(context: Pick<TenantContext, 'grants'>, action: ActionKey) {
  return actionAllowed(context.grants.actions, action);
}

function toContext(session: NonNullable<Awaited<ReturnType<typeof readSession>>>): TenantContext {
  const organization = buildOrganizationProfile(session.user.organization);
  const siteId = session.user.site?.active ? session.user.siteId : null;
  return {
    user: session.user as TenantContext['user'],
    organization,
    db: tenantDb(session.user.organizationId, organization.currency, siteId, session.user.organization.lockedUntil),
    grants: grantsFor(session.user),
    siteId
  };
}

/** L'utilisateur dispose-t-il de ce rôle (directement ou par son rôle personnalisé) ? */
export function hasRole(context: Pick<TenantContext, 'grants'>, role: AppRole) {
  return context.grants.roles.includes(role);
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
  if (!hasRole(context, expectedRole)) notFound();
  if (anyModule.length && !anyModule.some((key) => context.organization.modules.includes(key))) notFound();
  return context;
}

export async function requireAnyAppRole(allowedRoles: readonly AppRole[]) {
  const context = await requireTenant();
  if (!allowedRoles.some((role) => hasRole(context, role))) notFound();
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
  /** Action d'administration : exige le rôle de base lui-même, jamais délégué par un rôle personnalisé. */
  strictRole?: boolean;
  /** Action sensible : refusée si le rôle personnalisé de l'utilisateur ne l'inclut pas. */
  action?: ActionKey;
};

export async function authorizeApi(allowedRoles: readonly AppRole[], options: ApiOptions = {}):
  Promise<{ response: NextResponse } | TenantContext> {
  const session = await readSession();
  if (!session) return { response: NextResponse.json({ error: 'Authentification requise.' }, { status: 401 }) };
  if (session.passwordChangeOnly || session.user.mustChangePassword) {
    return { response: NextResponse.json({ error: 'Définissez votre mot de passe avant de continuer.' }, { status: 403 }) };
  }
  const context = toContext(session);
  const allowed = options.strictRole ? allowedRoles.includes(session.user.role as AppRole) && !context.grants.pages : allowedRoles.some((role) => hasRole(context, role));
  if (!allowed) {
    return { response: NextResponse.json({ error: 'Accès refusé pour ce rôle.' }, { status: 403 }) };
  }
  // Rôle personnalisé : l'API doit servir l'une de ses pages (droits fins côté serveur).
  if (context.grants.pages && !apiAllowedForPages((await headers()).get('x-aulia-pathname'), context.grants.pages)) {
    return { response: NextResponse.json({ error: 'Cette action ne fait pas partie de votre rôle.' }, { status: 403 }) };
  }
  if (!actionAllowed(context.grants.actions, options.action)) {
    return { response: NextResponse.json({ error: 'Votre rôle ne permet pas cette action.' }, { status: 403 }) };
  }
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
  if (access.kind === 'role') {
    if (context.grants.pages ? !customRoleAllows(pathname, context.grants.pages) : context.user.role !== access.role) notFound();
  }
  if (!isPathEnabled(access, context.organization)) notFound();
  return context;
}

export function getHomeForRole(role: AppRole, organization: OrganizationProfile, customPages?: string[] | null): string {
  if (customPages && role !== 'DG' && role !== 'AULIA') return homeForCustomRole(customPages, organization);
  return homeForRole(role as WorkspaceRole, organization);
}
