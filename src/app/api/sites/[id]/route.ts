import { NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/auth/app-access';
import { siteData, siteSchema } from '@/lib/sites/schemas';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  const access = await authorizeApi(['DG'], { strictRole: true });
  if ('response' in access) return access.response;
  const { id } = await params;
  const parsed = siteSchema.partial().safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Site invalide.' }, { status: 400 });
  const existing = await access.db.site.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: 'Site introuvable.' }, { status: 404 });
  const site = await access.db.site.update({ where: { id }, data: siteData(parsed.data) });
  return NextResponse.json({ site });
}
