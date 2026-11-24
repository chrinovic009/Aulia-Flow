import { z } from 'zod';
import { NextResponse } from 'next/server';
import { authorizeApi } from '@/lib/auth/app-access';

const customerInput = z.object({
  name: z.string().trim().min(1).max(160),
  phone: z.string().trim().max(40).optional(),
  email: z.string().email().optional().or(z.literal('')),
  address: z.string().trim().max(300).optional(),
  zone: z.string().trim().max(120).optional(),
  category: z.string().trim().min(1).max(60),
  creditLimit: z.string().regex(/^\d+(\.\d{1,2})?$/).default('0')
});

export async function GET() {
  const access = await authorizeApi(['DG', 'MANAGER', 'MARKETING', 'FINANCE']);
  if ('response' in access) return access.response;
  const { db } = access;
  const customers = await db.customer.findMany({ where: { active: true }, orderBy: { name: 'asc' }, take: 1000 });
  return NextResponse.json(customers, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  const access = await authorizeApi(['MANAGER', 'MARKETING', 'FINANCE']);
  if ('response' in access) return access.response;
  const { db } = access;
  const parsed = customerInput.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Fiche client invalide.', details: parsed.error.flatten() }, { status: 400 });
  const { creditLimit, ...fields } = parsed.data;
  const customer = await db.customer.create({ data: { ...fields, email: fields.email || null, creditLimit, createdAt: new Date() } });
  await db.auditLog.create({ data: { actorId: access.user.id, action: 'CREATE', entity: 'Customer', entityId: customer.id, afterData: { name: customer.name, category: customer.category } } });
  return NextResponse.json(customer, { status: 201 });
}
