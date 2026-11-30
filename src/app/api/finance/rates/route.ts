import { NextResponse } from 'next/server';
import { z } from 'zod';
import { APP_ROLES, authorizeApi } from '@/lib/auth/app-access';
import { CURRENCIES, type CurrencyKey } from '@/lib/organization/catalog';

const schema = z.object({ currency: z.enum(Object.keys(CURRENCIES) as [CurrencyKey, ...CurrencyKey[]]), rate: z.coerce.number().positive('Taux invalide.') });

/** Derniers taux connus (1 unité de devise = rate unités de la devise de l'entreprise). */
export async function GET() {
  const access = await authorizeApi(APP_ROLES.filter((r) => r !== 'AULIA'));
  if ('response' in access) return access.response;
  const rows = await access.db.exchangeRate.findMany({ orderBy: { validFrom: 'desc' }, take: 100 });
  const latest = new Map<string, (typeof rows)[number]>();
  for (const row of rows) if (!latest.has(row.currency)) latest.set(row.currency, row);
  return NextResponse.json({ rates: [...latest.values()] });
}

export async function POST(request: Request) {
  const access = await authorizeApi(['DG', 'FINANCE']);
  if ('response' in access) return access.response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Taux invalide.' }, { status: 400 });
  if (parsed.data.currency === access.organization.currency) return NextResponse.json({ error: 'C’est déjà la devise de l’entreprise.' }, { status: 400 });
  const rate = await access.db.exchangeRate.create({ data: { ...parsed.data, createdById: access.user.id } });
  await access.db.auditLog.create({ data: { actorId: access.user.id, action: 'EXCHANGE_RATE_SET', entity: 'ExchangeRate', entityId: rate.id, afterData: parsed.data } });
  return NextResponse.json({ rate }, { status: 201 });
}
