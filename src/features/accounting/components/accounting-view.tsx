import PageContainer from '@/components/layout/page-container';
import { requirePathAccess } from '@/lib/auth/app-access';
import { rootDb } from '@/lib/db';
import { balanceSheet, depreciationEntry, incomeStatement, inventoryEntry, type LedgerEntry } from '@/lib/accounting/ledger';
import { accumulatedDepreciation, balancesBetween, lastInventory, mergeBalances, postedDepreciation, stockValuesAt, syncLedger, toAsset } from '@/lib/accounting/posting';
import { ACCOUNTS, accountLabel } from '@/lib/accounting/plan';
import { AccountingBoard } from './accounting-board';

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Comptabilité OHADA : écritures enregistrées au fil de l'eau, états par agrégats. */
export async function AccountingView({ path, searchParams }: { path: string; searchParams: { from?: string; to?: string; account?: string } }) {
  const { db, organization, user } = await requirePathAccess(path);
  const org = await rootDb.organization.findUniqueOrThrow({ where: { id: organization.id }, select: { lockedUntil: true } });
  const producesGoods = organization.modules.includes('production');
  // Rattrapage incrémental : seules les pièces pas encore comptabilisées sont traitées.
  await syncLedger(db, { id: organization.id, producesGoods, lockedUntil: org.lockedUntil });

  const now = new Date();
  const from = searchParams.from && ISO.test(searchParams.from) ? searchParams.from : `${now.getFullYear()}-01-01`;
  const to = searchParams.to && ISO.test(searchParams.to) ? searchParams.to : now.toISOString().slice(0, 10);
  const fromDate = new Date(`${from}T00:00:00Z`);
  const toDate = new Date(`${to}T23:59:59Z`);

  // Écritures d'inventaire calculées (non enregistrées) pour un arrêté en cours d'exercice.
  const virtual: LedgerEntry[] = [];
  if (!org.lockedUntil || toDate > org.lockedUntil) {
    const assets = await db.fixedAsset.findMany({ where: { acquiredAt: { lte: toDate } } });
    const posted = await postedDepreciation(db);
    for (const raw of assets) {
      const asset = toAsset(raw);
      const amount = Math.round((accumulatedDepreciation(asset, toDate) - (posted.get(asset.id) ?? 0)) * 100) / 100;
      if (amount > 0) virtual.push(depreciationEntry(asset, amount, toDate, `virtual-depreciation:${asset.id}`));
    }
    if (organization.modules.includes('inventory')) {
      const initial = await lastInventory(db, toDate);
      const final = await stockValuesAt(db, toDate, producesGoods);
      virtual.push(inventoryEntry(initial, final, toDate, 'virtual-inventory'));
    }
  }

  const [periodRaw, cumulativeRaw, journal, ledgerLines, opening, vatBase] = await Promise.all([
    balancesBetween(db, { from: fromDate, to: toDate, excludeJournals: ['CL'] }),
    balancesBetween(db, { to: toDate }),
    db.journalEntry.findMany({ where: { date: { gte: fromDate, lte: toDate } }, include: { lines: true }, orderBy: { date: 'desc' }, take: 300 }),
    searchParams.account
      ? db.journalLine.findMany({ where: { accountCode: { startsWith: searchParams.account }, entry: { date: { gte: fromDate, lte: toDate } } }, include: { entry: true }, orderBy: { entry: { date: 'asc' } }, take: 2000 })
      : Promise.resolve([]),
    searchParams.account
      ? db.journalLine.aggregate({ where: { accountCode: { startsWith: searchParams.account }, entry: { date: { lt: fromDate } } }, _sum: { debit: true, credit: true } })
      : Promise.resolve(null),
    db.journalLine.aggregate({ where: { accountCode: { startsWith: '70' }, entry: { journal: 'VT', date: { gte: fromDate, lte: toDate } } }, _sum: { debit: true, credit: true } })
  ]);
  const period = mergeBalances(periodRaw, virtual);
  const cumulative = mergeBalances(cumulativeRaw, virtual);
  const vatOf = (code: string) => period.find((b) => b.account === code);
  const collected = (vatOf('4431')?.credit ?? 0) - (vatOf('4431')?.debit ?? 0);
  const deductible = (vatOf('4452')?.debit ?? 0) - (vatOf('4452')?.credit ?? 0);
  const due = Math.round((collected - deductible) * 100) / 100;
  let running = Number(opening?._sum.debit ?? 0) - Number(opening?._sum.credit ?? 0);
  const [assetRows, closedYears] = await Promise.all([
    db.fixedAsset.findMany({ orderBy: { acquiredAt: 'desc' } }),
    db.journalEntry.findMany({ where: { source: { startsWith: 'closing:' } }, select: { source: true }, orderBy: { date: 'desc' } })
  ]);
  return (
    <PageContainer pageTitle='Comptabilité' pageDescription='SYSCOHADA révisé : chaque vente, encaissement, dépense, achat et paie est comptabilisé au moment où il est enregistré.'>
      <AccountingBoard
        role={user.role}
        currency={organization.currency}
        from={from}
        to={to}
        lockedUntil={org.lockedUntil?.toISOString().slice(0, 10) ?? null}
        closedYears={closedYears.map((c) => Number(c.source!.split(':')[1]))}
        journal={journal.map((e) => ({ date: e.date.toISOString(), journal: e.journal, label: e.label, reference: e.reference ?? '', auto: Boolean(e.source), lines: e.lines.map((l) => ({ account: l.accountCode, debit: Number(l.debit), credit: Number(l.credit), label: l.label ?? undefined })) }))}
        account={searchParams.account ?? ''}
        ledger={{
          opening: Math.round(running * 100) / 100,
          rows: ledgerLines.map((l) => {
            running += Number(l.debit) - Number(l.credit);
            return { date: l.entry.date.toISOString(), journal: l.entry.journal, label: l.label ?? l.entry.label, account: l.accountCode, debit: Number(l.debit), credit: Number(l.credit), balance: Math.round(running * 100) / 100 };
          })
        }}
        balances={period}
        income={incomeStatement(period)}
        sheet={balanceSheet(cumulative)}
        vat={{ taxableSales: Math.round((Number(vatBase._sum.credit ?? 0) - Number(vatBase._sum.debit ?? 0)) * 100) / 100, collected, deductible, due: Math.max(0, due), credit: Math.max(0, -due) }}
        assets={assetRows.map((a) => {
          const asset = toAsset(a);
          return { id: a.id, name: a.name, account: `${a.accountCode} ${accountLabel(a.accountCode)}`, acquiredAt: a.acquiredAt.toISOString(), cost: asset.cost, life: asset.usefulLifeYears, depreciated: accumulatedDepreciation(asset, toDate) };
        })}
        accounts={Object.entries(ACCOUNTS).map(([code, label]) => ({ code, label }))}
        hasVirtual={virtual.some((e) => e.lines.length > 0)}
      />
    </PageContainer>
  );
}
