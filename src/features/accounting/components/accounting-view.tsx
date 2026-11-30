import PageContainer from '@/components/layout/page-container';
import { requirePathAccess } from '@/lib/auth/app-access';
import { balanceSheet, incomeStatement, inPeriod, trialBalance, vatReturn } from '@/lib/accounting/ledger';
import { loadJournal } from '@/lib/accounting/load';
import { ACCOUNTS } from '@/lib/accounting/plan';
import { AccountingBoard } from './accounting-board';

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Comptabilité OHADA tenue automatiquement à partir des opérations. */
export async function AccountingView({ path, searchParams }: { path: string; searchParams: { from?: string; to?: string } }) {
  const { db, organization } = await requirePathAccess(path);
  const now = new Date();
  const from = searchParams.from && ISO.test(searchParams.from) ? searchParams.from : `${now.getFullYear()}-01-01`;
  const to = searchParams.to && ISO.test(searchParams.to) ? searchParams.to : now.toISOString().slice(0, 10);
  const fromDate = new Date(`${from}T00:00:00`);
  const toDate = new Date(`${to}T23:59:59`);
  const all = await loadJournal(db, { producesGoods: organization.modules.includes('production'), to: toDate });
  const period = inPeriod(all, fromDate, toDate);
  const periodBalances = trialBalance(period);
  const cumulative = trialBalance(all);
  const serialize = (entries: typeof period) =>
    entries.map((e) => ({ date: e.date.toISOString(), journal: e.journal, label: e.label, reference: e.reference ?? '', lines: e.lines }));
  return (
    <PageContainer pageTitle='Comptabilité' pageDescription='SYSCOHADA révisé : chaque vente, encaissement, dépense, achat et paie est comptabilisé automatiquement.'>
      <AccountingBoard
        currency={organization.currency}
        from={from}
        to={to}
        journal={serialize(period).reverse().slice(0, 1000)}
        allLines={serialize(period)}
        balances={periodBalances}
        income={incomeStatement(periodBalances)}
        sheet={balanceSheet(cumulative)}
        vat={vatReturn(period)}
        accounts={Object.entries(ACCOUNTS).map(([code, label]) => ({ code, label }))}
      />
    </PageContainer>
  );
}
