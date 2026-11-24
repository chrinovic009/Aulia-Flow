import { z } from 'zod';
import { NextRequest, NextResponse } from 'next/server';
import { authorizeApi, APP_ROLES } from '@/lib/auth/app-access';
import { withDatabaseReadRetry } from '@/lib/db';

const productInput = z.object({
  name: z.string().trim().min(1).max(100),
  format: z.string().trim().min(1).max(80),
  unit: z.string().trim().min(1).max(30).default('unité'),
  litersPerUnit: z.number().positive().max(1_000_000).nullable().optional(),
  returnableContainer: z.boolean().default(false),
  minimumStock: z.number().int().min(0).default(0)
});

export async function GET(request: NextRequest) {
  const access = await authorizeApi(APP_ROLES);
  if ('response' in access) return access.response;
  const { db } = access;
  const params = request.nextUrl.searchParams;
  const page = Math.max(1, Number(params.get('page') ?? 1) || 1);
  const limit = Math.min(500, Math.max(1, Number(params.get('limit') ?? 20) || 20));
  const search = params.get('search')?.trim();
  const includeArchived = params.get('includeArchived') === '1';
  if (includeArchived && access.user.role !== 'MANAGER') {
    return NextResponse.json({ error: 'Seul le Manager peut consulter les références archivées.' }, { status: 403 });
  }
  const where = { ...(includeArchived ? {} : { active: true }), ...(search ? { OR: [{ name: { contains: search, mode: 'insensitive' as const } }, { format: { contains: search, mode: 'insensitive' as const } }] } : {}) };
  const [items, total_items] = await withDatabaseReadRetry(() => Promise.all([
    db.product.findMany({ where, orderBy: [{ active: 'desc' }, { name: 'asc' }], skip: (page - 1) * limit, take: limit }),
    db.product.count({ where })
  ]));
  return NextResponse.json({ items, total_items }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: NextRequest) {
  const access = await authorizeApi(['MANAGER']);
  if ('response' in access) return access.response;
  const { db } = access;
  const parsed = productInput.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Données de référence invalides.', details: parsed.error.flatten() }, { status: 400 });
  try {
    const product = await db.$transaction(async (tx) => {
      const created = await tx.product.create({ data: parsed.data });
      await tx.auditLog.create({ data: { actorId: access.user.id, action: 'CREATE', entity: 'Product', entityId: created.id, afterData: { name: created.name, format: created.format } } });
      return created;
    });
    return NextResponse.json(product, { status: 201 });
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
    return NextResponse.json({ error: code === 'P2002' ? 'Une référence portant ce nom existe déjà.' : 'La création de la référence a échoué.' }, { status: code === 'P2002' ? 409 : 500 });
  }
}
