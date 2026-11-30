import { NextResponse } from 'next/server';
import { APP_ROLES, authorizeApi } from '@/lib/auth/app-access';
import { siteData, siteSchema } from '@/lib/sites/schemas';

const TENANT = APP_ROLES.filter((role) => role !== 'AULIA');

export async function GET() {
  const access = await authorizeApi(TENANT);
  if ('response' in access) return access.response;
  const sites = await access.db.site.findMany({ orderBy: [{ active: 'desc' }, { name: 'asc' }] });
  return NextResponse.json({ sites });
}

/** Nouveau site : usine, dépôt, point de vente, agence… */
export async function POST(request: Request) {
  const access = await authorizeApi(['DG'], { strictRole: true });
  if ('response' in access) return access.response;
  const parsed = siteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Site invalide.' }, { status: 400 });
  try {
    const site = await access.db.site.create({ data: { ...siteData(parsed.data), name: parsed.data.name, kind: parsed.data.kind } });
    await access.db.auditLog.create({ data: { actorId: access.user.id, action: 'SITE_CREATED', entity: 'Site', entityId: site.id, afterData: { name: site.name, kind: site.kind } } });
    return NextResponse.json({ site }, { status: 201 });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') return NextResponse.json({ error: 'Un site porte déjà ce nom.' }, { status: 409 });
    throw error;
  }
}
