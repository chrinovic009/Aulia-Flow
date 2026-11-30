import type { TenantDb } from '@/lib/tenant-db';

/** Dernier taux connu par devise : 1 unité = rate unités de la devise de l'entreprise. */
export async function latestRates(db: TenantDb) {
  const rows = await db.exchangeRate.findMany({ orderBy: { validFrom: 'desc' }, take: 100 });
  const latest = new Map<string, { currency: (typeof rows)[number]['currency']; rate: number; validFrom: string }>();
  for (const row of rows) if (!latest.has(row.currency)) latest.set(row.currency, { currency: row.currency, rate: Number(row.rate), validFrom: row.validFrom.toISOString() });
  return [...latest.values()];
}
