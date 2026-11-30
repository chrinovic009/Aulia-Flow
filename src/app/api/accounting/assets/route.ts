import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeApi } from '@/lib/auth/app-access';
import { isValidAccountCode } from '@/lib/accounting/plan';

const schema = z.object({
  name: z.string().trim().min(2, 'Désignation requise.').max(160),
  accountCode: z.string().trim().refine((code) => /^2[1-4]/.test(code) && isValidAccountCode(code), 'Compte d’immobilisation invalide (21 à 24).'),
  acquiredAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  cost: z.coerce.number().positive('Coût invalide.'),
  usefulLifeYears: z.coerce.number().min(0.5).max(100),
  paidFrom: z.enum(['521', '571', '481', '552']).default('521')
});

export async function POST(request: Request) {
  const access = await authorizeApi(['DG', 'FINANCE'], { action: 'accounting.assets', anyModule: ['accounting'] });
  if ('response' in access) return access.response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Immobilisation invalide.' }, { status: 400 });
  try {
    const asset = await access.db.fixedAsset.create({
      data: { ...parsed.data, acquiredAt: new Date(`${parsed.data.acquiredAt}T12:00:00Z`), siteId: access.siteId, createdById: access.user.id }
    });
    return NextResponse.json({ asset }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.name === 'TenantScopeError') return NextResponse.json({ error: error.message }, { status: 409 });
    throw error;
  }
}
