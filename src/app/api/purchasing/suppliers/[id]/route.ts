import { NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/auth/app-access';
import { PURCHASING_ROLES, supplierData, supplierSchema } from '@/lib/purchasing/schemas';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  const access = await authorizeApi(PURCHASING_ROLES, { action: 'suppliers.manage', anyModule: ['purchasing'] });
  if ('response' in access) return access.response;
  const { id } = await params;
  const parsed = supplierSchema.partial().safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Fournisseur invalide.' }, { status: 400 });
  const existing = await access.db.supplier.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: 'Fournisseur introuvable.' }, { status: 404 });
  const supplier = await access.db.supplier.update({ where: { id }, data: supplierData(parsed.data) });
  return NextResponse.json({ supplier });
}
