import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeApi } from '@/lib/auth/app-access';
import { summarizeDay } from '@/lib/pos/closing';
import type { TenantDb } from '@/lib/tenant-db';

const ROLES = ['DG', 'FINANCE', 'MARKETING', 'DEPOT'] as const;
const schema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide.'),
  siteId: z.string().min(1).optional(),
  countedCash: z.coerce.number().min(0, 'Montant compté invalide.'),
  note: z.string().trim().max(300).optional()
});

async function dayPayments(db: TenantDb, siteId: string | null, date: string) {
  const start = new Date(`${date}T00:00:00`);
  const end = new Date(start.getTime() + 86_400_000);
  const rows = await db.payment.findMany({
    where: { receivedAt: { gte: start, lt: end }, siteId, invoice: { kind: 'POS' } },
    select: { amount: true, mode: true }
  });
  return rows.map((r) => ({ amount: Number(r.amount), mode: r.mode, refund: Number(r.amount) < 0 }));
}

/** Aperçu de la caisse du jour (avant clôture). */
export async function GET(request: Request) {
  const access = await authorizeApi(ROLES, { anyModule: ['pos'] });
  if ('response' in access) return access.response;
  const url = new URL(request.url);
  const date = url.searchParams.get('date') ?? new Date().toISOString().slice(0, 10);
  const siteId = access.siteId ?? url.searchParams.get('siteId') ?? null;
  const payments = await dayPayments(access.db, siteId, date);
  const closing = await access.db.posClosing.findFirst({ where: { siteKey: siteId ?? 'central', businessDate: new Date(`${date}T00:00:00Z`) } });
  return NextResponse.json({ summary: summarizeDay(payments, 0), closing });
}

/** Clôture de caisse : comptage des espèces, écart comptabilisé, rapport Z. */
export async function POST(request: Request) {
  const access = await authorizeApi(ROLES, { action: 'pos.close', anyModule: ['pos'] });
  if ('response' in access) return access.response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Clôture invalide.' }, { status: 400 });
  const input = parsed.data;
  const siteId = access.siteId ?? input.siteId ?? null;
  const businessDate = new Date(`${input.date}T00:00:00Z`);
  const existing = await access.db.posClosing.findFirst({ where: { siteKey: siteId ?? 'central', businessDate } });
  if (existing) return NextResponse.json({ closing: existing, replayed: true });
  const summary = summarizeDay(await dayPayments(access.db, siteId, input.date), input.countedCash);
  const closing = await access.db.posClosing.create({
    data: {
      siteId,
      siteKey: siteId ?? 'central',
      businessDate,
      tickets: summary.tickets,
      refunds: summary.refunds,
      total: summary.total,
      byMode: summary.byMode,
      expectedCash: summary.expectedCash,
      countedCash: input.countedCash,
      difference: summary.difference,
      note: input.note || null,
      closedById: access.user.id
    }
  });
  await access.db.auditLog.create({ data: { actorId: access.user.id, action: 'POS_CLOSING', entity: 'PosClosing', entityId: closing.id, afterData: { date: input.date, total: summary.total, difference: summary.difference } } });
  return NextResponse.json({ closing }, { status: 201 });
}
