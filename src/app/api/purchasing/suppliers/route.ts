import { NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/auth/app-access';
import { PURCHASING_ROLES, supplierData, supplierSchema } from '@/lib/purchasing/schemas';

export async function GET() {
  const access = await authorizeApi(PURCHASING_ROLES, { anyModule: ['purchasing'] });
  if ('response' in access) return access.response;
  const suppliers = await access.db.supplier.findMany({ orderBy: { name: 'asc' } });
  return NextResponse.json({ suppliers });
}

export async function POST(request: Request) {
  const access = await authorizeApi(PURCHASING_ROLES, { action: 'suppliers.manage', anyModule: ['purchasing'] });
  if ('response' in access) return access.response;
  const parsed = supplierSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Fournisseur invalide.' }, { status: 400 });
  const input = parsed.data;
  try {
    const supplier = await access.db.supplier.create({ data: { ...supplierData(input), name: input.name } });
    return NextResponse.json({ supplier }, { status: 201 });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002')
      return NextResponse.json({ error: 'Un fournisseur porte déjà ce nom.' }, { status: 409 });
    throw error;
  }
}
