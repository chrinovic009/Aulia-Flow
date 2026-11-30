/**
 * Comptabilité générale tenue automatiquement : chaque pièce de gestion (facture,
 * encaissement, dépense, réception d'achat, paie) produit son écriture équilibrée,
 * à laquelle s'ajoutent les écritures manuelles. Les états (grand livre, balance,
 * bilan, compte de résultat, TVA) sont recalculés à la demande : ils sont donc
 * toujours cohérents avec les opérations.
 */
import { accountLabel, expenseAccount, treasuryAccount } from './plan';

export type LedgerLine = { account: string; debit: number; credit: number; label?: string };
export type LedgerEntry = { date: Date; journal: string; label: string; reference?: string; source: string; lines: LedgerLine[] };

export type Sources = {
  invoices: { id: string; invoiceNo: string; issuedAt: Date; total: number; taxAmount: number; kind: 'SHIPMENT' | 'SERVICE' | 'POS'; customer: string }[];
  payments: { id: string; receivedAt: Date; amount: number; mode: string; reference?: string | null; customer: string }[];
  expenses: { id: string; spentAt: Date; amount: number; taxAmount: number; category: string; description: string; purchaseOrderCode?: string | null }[];
  receipts: { id: string; date: Date; code: string; supplier: string; amount: number; stockable: boolean }[];
  payrolls: { id: string; period: string; validatedAt: Date; paidAt?: Date | null; gross: number; employerCharges: number; cnss: number; ipr: number; others: number; net: number }[];
  manual: LedgerEntry[];
  /** Ventes de produits fabriqués (702) plutôt que de marchandises (701). */
  producesGoods: boolean;
};

const cents = (n: number) => Math.round(n * 100);
const money = (n: number) => Math.round(n * 100) / 100;

export function isBalanced(entry: Pick<LedgerEntry, 'lines'>) {
  const debit = entry.lines.reduce((s, l) => s + cents(l.debit), 0);
  const credit = entry.lines.reduce((s, l) => s + cents(l.credit), 0);
  return debit === credit && debit > 0;
}

function entry(date: Date, journal: string, label: string, source: string, lines: LedgerLine[], reference?: string): LedgerEntry {
  return { date, journal, label, source, reference, lines: lines.filter((l) => cents(l.debit) !== 0 || cents(l.credit) !== 0).map((l) => ({ ...l, debit: money(l.debit), credit: money(l.credit) })) };
}

/** Écritures automatiques + manuelles, triées par date. */
export function buildJournal(sources: Sources): LedgerEntry[] {
  const out: LedgerEntry[] = [];
  for (const inv of sources.invoices) {
    const revenue = inv.kind === 'SERVICE' ? '706' : sources.producesGoods ? '702' : '701';
    const net = inv.total - inv.taxAmount;
    out.push(
      entry(inv.issuedAt, 'VT', `Facture ${inv.invoiceNo} · ${inv.customer}`, `invoice:${inv.id}`, [
        { account: '411', debit: inv.total, credit: 0 },
        { account: revenue, debit: 0, credit: net },
        { account: '4431', debit: 0, credit: inv.taxAmount }
      ], inv.invoiceNo)
    );
  }
  for (const pay of sources.payments) {
    const treasury = treasuryAccount(pay.mode);
    out.push(
      entry(pay.receivedAt, treasury === '521' ? 'BQ' : 'CA', `Encaissement · ${pay.customer}`, `payment:${pay.id}`, [
        { account: treasury, debit: pay.amount, credit: 0 },
        { account: '411', debit: 0, credit: pay.amount }
      ], pay.reference ?? undefined)
    );
  }
  for (const rec of sources.receipts) {
    out.push(
      entry(rec.date, 'AC', `Réception ${rec.code} · ${rec.supplier}`, `receipt:${rec.id}`, [
        { account: rec.stockable ? '602' : '604', debit: rec.amount, credit: 0 },
        { account: '401', debit: 0, credit: rec.amount }
      ], rec.code)
    );
  }
  for (const exp of sources.expenses) {
    if (exp.purchaseOrderCode) {
      // Règlement d'un fournisseur : la charge a été constatée à la réception.
      out.push(
        entry(exp.spentAt, 'CA', `Règlement fournisseur ${exp.purchaseOrderCode}`, `expense:${exp.id}`, [
          { account: '401', debit: exp.amount, credit: 0 },
          { account: '571', debit: 0, credit: exp.amount }
        ], exp.purchaseOrderCode)
      );
      continue;
    }
    out.push(
      entry(exp.spentAt, 'CA', `${exp.category} · ${exp.description}`, `expense:${exp.id}`, [
        { account: expenseAccount(exp.category), debit: exp.amount - exp.taxAmount, credit: 0 },
        { account: '4452', debit: exp.taxAmount, credit: 0 },
        { account: '571', debit: 0, credit: exp.amount }
      ])
    );
  }
  for (const run of sources.payrolls) {
    out.push(
      entry(run.validatedAt, 'PA', `Paie ${run.period}`, `payroll:${run.id}`, [
        { account: '661', debit: run.gross, credit: 0 },
        { account: '664', debit: run.employerCharges, credit: 0 },
        { account: '422', debit: 0, credit: run.net },
        { account: '431', debit: 0, credit: run.cnss },
        { account: '447', debit: 0, credit: run.ipr },
        { account: '438', debit: 0, credit: run.others }
      ], run.period)
    );
    if (run.paidAt)
      out.push(
        entry(run.paidAt, 'BQ', `Virement des salaires ${run.period}`, `payroll-paid:${run.id}`, [
          { account: '422', debit: run.net, credit: 0 },
          { account: '521', debit: 0, credit: run.net }
        ], run.period)
      );
  }
  out.push(...sources.manual);
  return out.sort((a, b) => a.date.getTime() - b.date.getTime());
}

export function inPeriod(entries: LedgerEntry[], from?: Date, to?: Date) {
  return entries.filter((e) => (!from || e.date >= from) && (!to || e.date <= to));
}

export type AccountBalance = { account: string; label: string; debit: number; credit: number; balance: number };

/** Balance générale : totaux et solde (débit − crédit) par compte. */
export function trialBalance(entries: LedgerEntry[]): AccountBalance[] {
  const map = new Map<string, { debit: number; credit: number }>();
  for (const e of entries)
    for (const l of e.lines) {
      const row = map.get(l.account) ?? { debit: 0, credit: 0 };
      row.debit += cents(l.debit);
      row.credit += cents(l.credit);
      map.set(l.account, row);
    }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([account, row]) => ({ account, label: accountLabel(account), debit: row.debit / 100, credit: row.credit / 100, balance: (row.debit - row.credit) / 100 }));
}

/** Grand livre d'un compte (ou d'une racine de comptes) avec solde progressif. */
export function generalLedger(entries: LedgerEntry[], accountPrefix: string) {
  let running = 0;
  return entries.flatMap((e) =>
    e.lines
      .filter((l) => l.account.startsWith(accountPrefix))
      .map((l) => {
        running += cents(l.debit) - cents(l.credit);
        return { date: e.date, journal: e.journal, label: l.label ?? e.label, reference: e.reference, account: l.account, debit: l.debit, credit: l.credit, balance: running / 100 };
      })
  );
}

const sum = (rows: AccountBalance[], pick: (r: AccountBalance) => number) => cents(rows.reduce((s, r) => s + pick(r), 0)) / 100;

/** Compte de résultat (activités ordinaires et hors activités ordinaires). */
export function incomeStatement(balances: AccountBalance[]) {
  const products = balances.filter((b) => b.account.startsWith('7')).map((b) => ({ ...b, amount: -b.balance }));
  const charges = balances.filter((b) => b.account.startsWith('6')).map((b) => ({ ...b, amount: b.balance }));
  const hao = balances.filter((b) => b.account.startsWith('8')).map((b) => ({ ...b, amount: -b.balance }));
  const totalProducts = sum(products, (r) => -r.balance);
  const totalCharges = sum(charges, (r) => r.balance);
  const totalHao = sum(hao, (r) => -r.balance);
  return { products, charges, hao, totalProducts, totalCharges, totalHao, result: cents(totalProducts - totalCharges + totalHao) / 100 };
}

/** Bilan : actif (soldes débiteurs) et passif (soldes créditeurs + résultat). */
export function balanceSheet(balances: AccountBalance[]) {
  const { result } = incomeStatement(balances);
  const sheet = balances.filter((b) => /^[1-5]/.test(b.account) && cents(b.balance) !== 0);
  // Immobilisations et stocks à l'actif ; capitaux au passif ; tiers et trésorerie selon le sens du solde.
  const isAsset = (b: AccountBalance) => b.account[0] === '2' || b.account[0] === '3' || (b.account[0] !== '1' && b.balance > 0);
  const assets = sheet.filter(isAsset).map((b) => ({ ...b, amount: b.balance }));
  const liabilities = sheet.filter((b) => !isAsset(b)).map((b) => ({ ...b, amount: -b.balance }));
  const totalAssets = cents(assets.reduce((s, r) => s + r.amount, 0)) / 100;
  const totalLiabilities = cents(liabilities.reduce((s, r) => s + r.amount, 0) + result) / 100;
  return { assets, liabilities, result, totalAssets, totalLiabilities, balanced: cents(totalAssets) === cents(totalLiabilities) };
}

/** Déclaration de TVA : TVA facturée − TVA récupérable = TVA à payer (ou crédit). */
export function vatReturn(entries: LedgerEntry[]) {
  let collected = 0;
  let deductible = 0;
  let base = 0;
  for (const e of entries)
    for (const l of e.lines) {
      if (l.account === '4431') collected += cents(l.credit) - cents(l.debit);
      if (l.account === '4452') deductible += cents(l.debit) - cents(l.credit);
      if (/^70/.test(l.account) && e.journal === 'VT') base += cents(l.credit) - cents(l.debit);
    }
  const due = collected - deductible;
  return { taxableSales: base / 100, collected: collected / 100, deductible: deductible / 100, due: Math.max(0, due) / 100, credit: Math.max(0, -due) / 100 };
}

/** TVA incluse dans un montant TTC. */
export function vatIncluded(totalTtc: number, rate: number) {
  if (rate <= 0) return 0;
  return Math.round((totalTtc * rate) / (100 + rate) * 100) / 100;
}
