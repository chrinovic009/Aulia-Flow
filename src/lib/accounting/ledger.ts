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
  receipts: { id: string; date: Date; code: string; supplier: string; amount: number; stockable: boolean; taxAmount?: number }[];
  payrolls: { id: string; period: string; validatedAt: Date; paidAt?: Date | null; gross: number; employerCharges: number; cnss: number; ipr: number; others: number; net: number; advances?: number }[];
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

export function entry(date: Date, journal: string, label: string, source: string, lines: LedgerLine[], reference?: string): LedgerEntry {
  // Un montant négatif (avoir, remboursement) passe de l'autre côté du compte.
  const normalized = lines.map((l) => {
    const debit = (l.debit > 0 ? l.debit : 0) + (l.credit < 0 ? -l.credit : 0);
    const credit = (l.credit > 0 ? l.credit : 0) + (l.debit < 0 ? -l.debit : 0);
    return { ...l, debit, credit };
  });
  return { date, journal, label, source, reference, lines: normalized.filter((l) => cents(l.debit) !== 0 || cents(l.credit) !== 0).map((l) => ({ ...l, debit: money(l.debit), credit: money(l.credit) })) };
}

type Doc<K extends keyof Omit<Sources, 'manual' | 'producesGoods'>> = Sources[K][number];

export function invoiceEntry(inv: Doc<'invoices'>, producesGoods: boolean): LedgerEntry {
  const revenue = inv.kind === 'SERVICE' ? '706' : producesGoods ? '702' : '701';
  return entry(inv.issuedAt, 'VT', `Facture ${inv.invoiceNo} · ${inv.customer}`, `invoice:${inv.id}`, [
    { account: '411', debit: inv.total, credit: 0 },
    { account: revenue, debit: 0, credit: inv.total - inv.taxAmount },
    { account: '4431', debit: 0, credit: inv.taxAmount }
  ], inv.invoiceNo);
}

export function paymentEntry(pay: Doc<'payments'>): LedgerEntry {
  const treasury = treasuryAccount(pay.mode);
  return entry(pay.receivedAt, treasury === '521' ? 'BQ' : 'CA', `Encaissement · ${pay.customer}`, `payment:${pay.id}`, [
    { account: treasury, debit: pay.amount, credit: 0 },
    { account: '411', debit: 0, credit: pay.amount }
  ], pay.reference ?? undefined);
}

export function receiptEntry(rec: Doc<'receipts'>, source = `receipt:${rec.id}`): LedgerEntry {
  const tax = rec.taxAmount ?? 0;
  return entry(rec.date, 'AC', `Réception ${rec.code} · ${rec.supplier}`, source, [
    { account: rec.stockable ? '602' : '604', debit: rec.amount - tax, credit: 0 },
    { account: '4452', debit: tax, credit: 0 },
    { account: '401', debit: 0, credit: rec.amount }
  ].map((l) => (l.debit < 0 ? { ...l, debit: 0, credit: -l.debit } : l.credit < 0 ? { ...l, credit: 0, debit: -l.credit } : l)), rec.code);
}

export function expenseEntry(exp: Doc<'expenses'>): LedgerEntry {
  if (exp.purchaseOrderCode)
    // Règlement d'un fournisseur : la charge a été constatée à la réception.
    return entry(exp.spentAt, 'CA', `Règlement fournisseur ${exp.purchaseOrderCode}`, `expense:${exp.id}`, [
      { account: '401', debit: exp.amount, credit: 0 },
      { account: '571', debit: 0, credit: exp.amount }
    ], exp.purchaseOrderCode);
  return entry(exp.spentAt, 'CA', `${exp.category} · ${exp.description}`, `expense:${exp.id}`, [
    { account: expenseAccount(exp.category), debit: exp.amount - exp.taxAmount, credit: 0 },
    { account: '4452', debit: exp.taxAmount, credit: 0 },
    { account: '571', debit: 0, credit: exp.amount }
  ]);
}

export function payrollEntries(run: Doc<'payrolls'>): LedgerEntry[] {
  const out = [
    entry(run.validatedAt, 'PA', `Paie ${run.period}`, `payroll:${run.id}`, [
      { account: '661', debit: run.gross, credit: 0 },
      { account: '664', debit: run.employerCharges, credit: 0 },
      { account: '422', debit: 0, credit: run.net },
      { account: '431', debit: 0, credit: run.cnss },
      { account: '447', debit: 0, credit: run.ipr },
      { account: '438', debit: 0, credit: run.others },
      // Avances sur salaire retenues : elles soldent la créance sur le personnel.
      { account: '421', debit: 0, credit: run.advances ?? 0 }
    ], run.period)
  ];
  if (run.paidAt)
    out.push(
      entry(run.paidAt, 'BQ', `Virement des salaires ${run.period}`, `payroll-paid:${run.id}`, [
        { account: '422', debit: run.net, credit: 0 },
        { account: '521', debit: 0, credit: run.net }
      ], run.period)
    );
  return out;
}

/** Avance sur salaire versée au salarié (créance sur le personnel). */
export function advanceEntry(adv: { id: string; paidAt: Date; amount: number; employee: string }): LedgerEntry {
  return entry(adv.paidAt, 'CA', `Avance sur salaire · ${adv.employee}`, `advance:${adv.id}`, [
    { account: '421', debit: adv.amount, credit: 0 },
    { account: '571', debit: 0, credit: adv.amount }
  ]);
}

/** Écart de caisse constaté à la clôture : manquant (658) ou excédent (758). */
export function cashDifferenceEntry(closing: { id: string; date: Date; difference: number; site: string }): LedgerEntry {
  const missing = closing.difference < 0;
  const amount = Math.abs(closing.difference);
  return entry(closing.date, 'CA', `${missing ? 'Manquant' : 'Excédent'} de caisse · ${closing.site}`, `pos-closing:${closing.id}`, [
    { account: missing ? '658' : '571', debit: amount, credit: 0 },
    { account: missing ? '571' : '758', debit: 0, credit: amount }
  ]);
}

/** Écritures automatiques + manuelles, triées par date. */
export function buildJournal(sources: Sources): LedgerEntry[] {
  const out: LedgerEntry[] = [
    ...sources.invoices.map((inv) => invoiceEntry(inv, sources.producesGoods)),
    ...sources.payments.map(paymentEntry),
    ...sources.receipts.map((rec) => receiptEntry(rec)),
    ...sources.expenses.map(expenseEntry),
    ...sources.payrolls.flatMap(payrollEntries),
    ...sources.manual
  ];
  return out.sort((a, b) => a.date.getTime() - b.date.getTime());
}

/* ---------- Immobilisations et amortissements ---------- */

export type Asset = { id: string; name: string; accountCode: string; acquiredAt: Date; cost: number; usefulLifeYears: number; paidFrom: string; disposedAt?: Date | null };

/** Compte d'amortissement d'une immobilisation (241 → 2841, 213 → 2813…). */
export function depreciationAccount(accountCode: string) {
  return `28${accountCode.slice(1, 3)}`;
}

export function assetEntry(asset: Asset): LedgerEntry {
  return entry(asset.acquiredAt, 'OD', `Acquisition · ${asset.name}`, `asset:${asset.id}`, [
    { account: asset.accountCode, debit: asset.cost, credit: 0 },
    { account: asset.paidFrom, debit: 0, credit: asset.cost }
  ]);
}

const DAY = 86_400_000;

/** Amortissement linéaire cumulé au prorata temporis jusqu'à une date. */
export function accumulatedDepreciation(asset: Asset, until: Date) {
  const end = asset.disposedAt && asset.disposedAt < until ? asset.disposedAt : until;
  const days = Math.max(0, (end.getTime() - asset.acquiredAt.getTime()) / DAY);
  const annual = asset.cost / asset.usefulLifeYears;
  return Math.min(asset.cost, Math.round((annual * days) / 365 * 100) / 100);
}

/** Dotation d'une période [from, to]. */
export function depreciationBetween(asset: Asset, from: Date, to: Date) {
  return Math.round((accumulatedDepreciation(asset, to) - accumulatedDepreciation(asset, new Date(from.getTime() - 1))) * 100) / 100;
}

export function depreciationEntry(asset: Asset, amount: number, date: Date, source: string): LedgerEntry {
  return entry(date, 'OD', `Dotation aux amortissements · ${asset.name}`, source, [
    { account: '681', debit: amount, credit: 0 },
    { account: depreciationAccount(asset.accountCode), debit: 0, credit: amount }
  ]);
}

/* ---------- Stocks (inventaire intermittent) ---------- */

export type StockValues = { goods: number; materials: number; finished: number };

/** Constatation du stock final et annulation du stock initial, à la clôture. */
export function inventoryEntry(initial: StockValues, final: StockValues, date: Date, source: string): LedgerEntry {
  const lines: LedgerLine[] = [];
  const pairs: [keyof StockValues, string, string][] = [
    ['goods', '311', '6031'],
    ['materials', '321', '6032'],
    ['finished', '361', '736']
  ];
  for (const [key, stock, variation] of pairs) {
    const delta = Math.round((final[key] - initial[key]) * 100) / 100;
    lines.push({ account: stock, debit: final[key], credit: 0 }, { account: stock, debit: 0, credit: initial[key] });
    if (delta > 0) lines.push({ account: variation, debit: 0, credit: delta });
    if (delta < 0) lines.push({ account: variation, debit: -delta, credit: 0 });
  }
  return entry(date, 'OD', 'Inventaire : variation des stocks', source, lines);
}

/** Détermination du résultat : solde les comptes 6, 7 et 8 vers 131 (bénéfice) ou 139 (perte). */
export function closingEntry(balances: AccountBalance[], date: Date, source: string): LedgerEntry {
  const lines: LedgerLine[] = [];
  let result = 0;
  for (const b of balances) {
    if (!/^[678]/.test(b.account) || cents(b.balance) === 0) continue;
    result -= cents(b.balance);
    lines.push(b.balance > 0 ? { account: b.account, debit: 0, credit: b.balance } : { account: b.account, debit: -b.balance, credit: 0 });
  }
  const value = result / 100;
  if (value > 0) lines.push({ account: '131', debit: 0, credit: value });
  if (value < 0) lines.push({ account: '139', debit: -value, credit: 0 });
  return entry(date, 'CL', 'Détermination du résultat de l’exercice', source, lines);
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
