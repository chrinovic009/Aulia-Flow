import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { authorizeApi, canDo } from '@/lib/auth/app-access';
import { canEditRegister, canViewRegister, readFields, TENANT_ROLES } from '@/lib/registers/access';
import { entryTitle, toCsv, validateEntry } from '@/lib/registers/fields';

type RouteContext = { params: Promise<{ typeId: string }> };

async function loadType(typeId: string) {
  const access = await authorizeApi(TENANT_ROLES, { anyModule: ['registers'] });
  if ('response' in access) return access;
  const type = await access.db.recordType.findFirst({ where: { OR: [{ id: typeId }, { slug: typeId }] } });
  if (!type || !canViewRegister(access.user.role, type))
    return { response: NextResponse.json({ error: 'Registre introuvable.' }, { status: 404 }) };
  return { access, type };
}

/** Fiches d'un registre ; `?q=` filtre, `?format=csv` exporte. */
export async function GET(request: Request, { params }: RouteContext) {
  const loaded = await loadType((await params).typeId);
  if ('response' in loaded) return loaded.response;
  const { access, type } = loaded;
  const url = new URL(request.url);
  const q = url.searchParams.get('q')?.trim();
  const entries = await access.db.recordEntry.findMany({
    where: { typeId: type.id, ...(q ? { title: { contains: q, mode: 'insensitive' as const } } : {}) },
    orderBy: { createdAt: 'desc' },
    take: url.searchParams.get('format') === 'csv' ? 10000 : 500
  });
  if (url.searchParams.get('format') === 'csv') {
    const csv = toCsv(readFields(type.fields), entries.map((entry) => ({ data: entry.data as Record<string, unknown>, createdAt: entry.createdAt })));
    return new NextResponse(csv, {
      headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${type.slug}.csv"` }
    });
  }
  return NextResponse.json({ type, entries, canEdit: canEditRegister(access.user.role, type) });
}

/** Nouvelle fiche. `clientId` permet de rejouer sans doublon une saisie faite hors ligne. */
export async function POST(request: Request, { params }: RouteContext) {
  const loaded = await loadType((await params).typeId);
  if ('response' in loaded) return loaded.response;
  const { access, type } = loaded;
  if (!canEditRegister(access.user.role, type) || !canDo(access, 'registers.edit')) return NextResponse.json({ error: 'Vous ne pouvez que consulter ce registre.' }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { data?: Record<string, unknown>; clientId?: string } | null;
  if (!body?.data || typeof body.data !== 'object') return NextResponse.json({ error: 'Fiche vide.' }, { status: 400 });
  const fields = readFields(type.fields);
  const result = validateEntry(fields, body.data);
  if (!result.success) return NextResponse.json({ error: 'Fiche incomplète.', fieldErrors: result.errors }, { status: 400 });

  const clientId = typeof body.clientId === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(body.clientId) ? body.clientId : undefined;
  if (clientId) {
    const existing = await access.db.recordEntry.findFirst({ where: { id: clientId } });
    if (existing) return NextResponse.json({ entry: existing, replayed: true });
  }
  const entry = await access.db.recordEntry.create({
    data: {
      ...(clientId ? { id: clientId } : {}),
      typeId: type.id,
      title: entryTitle(fields, result.data),
      data: result.data as unknown as Prisma.InputJsonValue,
      createdById: access.user.id
    }
  });
  return NextResponse.json({ entry }, { status: 201 });
}
