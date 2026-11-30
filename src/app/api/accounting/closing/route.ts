import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeApi } from '@/lib/auth/app-access';
import { rootDb } from '@/lib/db';
import { closingEntry, depreciationEntry, inventoryEntry } from '@/lib/accounting/ledger';
import { accumulatedDepreciation, balancesBetween, lastInventory, postEntry, postedDepreciation, stockValuesAt, syncLedger, toAsset } from '@/lib/accounting/posting';

const schema = z.object({ year: z.coerce.number().int().min(2000).max(2100) });
const yearEnd = (year: number) => new Date(Date.UTC(year, 11, 31, 23, 59, 59));

/**
 * Clôture d'un exercice : amortissements, inventaire des stocks, détermination du
 * résultat, puis verrouillage. Plus rien ne peut être saisi ni modifié avant cette date.
 */
export async function POST(request: Request) {
  const access = await authorizeApi(['DG'], { anyModule: ['accounting'], strictRole: true });
  if ('response' in access) return access.response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Exercice invalide.' }, { status: 400 });
  const { year } = parsed.data;
  const { db, organization, user } = access;
  const org = await rootDb.organization.findUniqueOrThrow({ where: { id: organization.id }, select: { lockedUntil: true } });
  const end = yearEnd(year);
  const start = new Date(Date.UTC(year, 0, 1));
  if (end > new Date()) return NextResponse.json({ error: 'L’exercice n’est pas encore terminé.' }, { status: 400 });
  if (org.lockedUntil && org.lockedUntil >= end) return NextResponse.json({ error: `L’exercice ${year} est déjà clôturé.` }, { status: 409 });
  const producesGoods = organization.modules.includes('production');
  await syncLedger(db, { id: organization.id, producesGoods, lockedUntil: org.lockedUntil });

  const earlier = await db.journalEntry.count({ where: { date: { lt: start, ...(org.lockedUntil ? { gt: org.lockedUntil } : {}) } } });
  if (earlier > 0) return NextResponse.json({ error: `Des opérations antérieures à ${year} ne sont pas clôturées : clôturez d’abord ${year - 1}.` }, { status: 409 });

  // 1. Amortissements de l'exercice
  const assets = await db.fixedAsset.findMany({ where: { acquiredAt: { lte: end } } });
  const already = await postedDepreciation(db);
  for (const raw of assets) {
    const asset = toAsset(raw);
    const amount = Math.round((accumulatedDepreciation(asset, end) - (already.get(asset.id) ?? 0)) * 100) / 100;
    if (amount > 0) await postEntry(db, depreciationEntry(asset, amount, end, `depreciation:${asset.id}:${year}`), org.lockedUntil, user.id);
  }
  // 2. Inventaire : stock final et annulation du stock initial
  if (organization.modules.includes('inventory')) {
    const initial = await lastInventory(db, start);
    const final = await stockValuesAt(db, end, producesGoods);
    await postEntry(db, inventoryEntry(initial, final, end, `inventory:${year}`), org.lockedUntil, user.id);
  }
  // 3. Résultat de l'exercice vers 131 / 139
  const balances = await balancesBetween(db, { from: start, to: end, excludeJournals: ['CL'] });
  const closing = closingEntry(balances, end, `closing:${year}`);
  await postEntry(db, closing, org.lockedUntil, user.id);
  const result = closing.lines.find((l) => l.account === '131')?.credit ?? -(closing.lines.find((l) => l.account === '139')?.debit ?? 0);

  await rootDb.organization.update({ where: { id: organization.id }, data: { lockedUntil: end } });
  await db.auditLog.create({ data: { actorId: user.id, action: 'FISCAL_YEAR_CLOSED', entity: 'Organization', entityId: organization.id, afterData: { year, result } } });
  return NextResponse.json({ ok: true, year, result });
}

/** Réouverture du dernier exercice clôturé (DG) : annule les écritures de clôture. */
export async function DELETE(request: Request) {
  const access = await authorizeApi(['DG'], { anyModule: ['accounting'], strictRole: true });
  if ('response' in access) return access.response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Exercice invalide.' }, { status: 400 });
  const { year } = parsed.data;
  const org = await rootDb.organization.findUniqueOrThrow({ where: { id: access.organization.id }, select: { lockedUntil: true } });
  if (!org.lockedUntil || org.lockedUntil.getTime() !== yearEnd(year).getTime())
    return NextResponse.json({ error: 'Seul le dernier exercice clôturé peut être rouvert.' }, { status: 409 });
  await rootDb.$transaction(async (tx) => {
    await tx.organization.update({ where: { id: access.organization.id }, data: { lockedUntil: yearEnd(year - 1) } });
    await tx.journalEntry.deleteMany({
      where: { organizationId: access.organization.id, OR: [{ source: `closing:${year}` }, { source: `inventory:${year}` }, { source: { startsWith: 'depreciation:', endsWith: `:${year}` } }] }
    });
    // Aucun exercice antérieur clôturé : on lève complètement le verrou.
    const previous = await tx.journalEntry.count({ where: { organizationId: access.organization.id, source: `closing:${year - 1}` } });
    if (!previous) await tx.organization.update({ where: { id: access.organization.id }, data: { lockedUntil: null } });
    await tx.auditLog.create({ data: { organizationId: access.organization.id, actorId: access.user.id, action: 'FISCAL_YEAR_REOPENED', entity: 'Organization', entityId: access.organization.id, afterData: { year } } });
  });
  return NextResponse.json({ ok: true });
}
