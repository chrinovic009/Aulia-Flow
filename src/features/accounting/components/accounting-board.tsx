'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { AccountBalance, balanceSheet, incomeStatement, vatReturn } from '@/lib/accounting/ledger';
import { accountLabel } from '@/lib/accounting/plan';
import { formatMoney, type CurrencyKey } from '@/lib/organization/catalog';

type Line = { account: string; debit: number; credit: number; label?: string };
type Entry = { date: string; journal: string; label: string; reference: string; auto?: boolean; lines: Line[] };
type AssetRow = { id: string; name: string; account: string; acquiredAt: string; cost: number; life: number; depreciated: number };
type Tab = 'journal' | 'balance' | 'ledger' | 'income' | 'sheet' | 'vat' | 'entry' | 'assets' | 'closing';

const TABS: [Tab, string][] = [
  ['journal', 'Journal'],
  ['ledger', 'Grand livre'],
  ['balance', 'Balance'],
  ['income', 'Compte de résultat'],
  ['sheet', 'Bilan'],
  ['vat', 'TVA'],
  ['entry', 'Écriture manuelle'],
  ['assets', 'Immobilisations'],
  ['closing', 'Clôture']
];
const JOURNALS: Record<string, string> = { VT: 'Ventes', AC: 'Achats', CA: 'Caisse', BQ: 'Banque', PA: 'Paie', OD: 'Opérations diverses', AN: 'À-nouveaux', CL: 'Clôture' };
const day = (iso: string) => new Intl.DateTimeFormat('fr-FR').format(new Date(iso));

function downloadCsv(name: string, rows: (string | number)[][]) {
  const csv = '﻿' + rows.map((row) => row.map((cell) => (/[";\n]/.test(String(cell)) ? `"${String(cell).replace(/"/g, '""')}"` : String(cell))).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  link.click();
  URL.revokeObjectURL(url);
}

export function AccountingBoard({
  role,
  currency,
  from,
  to,
  lockedUntil,
  closedYears,
  journal,
  account: initialAccount,
  ledger,
  balances,
  income,
  sheet,
  vat,
  assets,
  accounts,
  hasVirtual
}: {
  role: string;
  currency: CurrencyKey;
  from: string;
  to: string;
  lockedUntil: string | null;
  closedYears: number[];
  journal: Entry[];
  account: string;
  ledger: { opening: number; rows: { date: string; journal: string; label: string; account: string; debit: number; credit: number; balance: number }[] };
  assets: AssetRow[];
  hasVirtual: boolean;
  balances: AccountBalance[];
  income: ReturnType<typeof incomeStatement>;
  sheet: ReturnType<typeof balanceSheet>;
  vat: ReturnType<typeof vatReturn>;
  accounts: { code: string; label: string }[];
}) {
  const router = useRouter();
  const money = (n: number) => formatMoney(n, currency);
  const amount = (n: number) => (n ? money(n) : '');
  const [tab, setTab] = useState<Tab>(initialAccount ? 'ledger' : 'journal');
  const [asset, setAsset] = useState({ name: '', accountCode: '241', acquiredAt: to, cost: '', usefulLifeYears: '5', paidFrom: '521' });
  const [closeYear, setCloseYear] = useState(String(new Date().getFullYear() - 1));
  const [range, setRange] = useState({ from, to });
  const account = initialAccount;
  const [entry, setEntry] = useState({ date: to, journal: 'OD', label: '', reference: '', lines: [{ accountCode: '', debit: '', credit: '' }, { accountCode: '', debit: '', credit: '' }] });
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const totalDebit = entry.lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
  const totalCredit = entry.lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);

  async function saveEntry() {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch('/api/accounting/entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...entry,
          lines: entry.lines.filter((l) => l.accountCode).map((l) => ({ accountCode: l.accountCode, debit: Number(l.debit) || 0, credit: Number(l.credit) || 0 }))
        })
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(json.error ?? 'Écriture refusée.');
      setMessage({ ok: true, text: 'Écriture enregistrée.' });
      setEntry({ ...entry, label: '', reference: '', lines: [{ accountCode: '', debit: '', credit: '' }, { accountCode: '', debit: '', credit: '' }] });
      router.refresh();
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const Table = ({ head, children }: { head: string[]; children: React.ReactNode }) => (
    <Card className='af-rise overflow-hidden p-0'>
      <div className='overflow-x-auto'>
        <table className='w-full text-sm'>
          <thead className='bg-muted/50 text-muted-foreground text-left text-xs uppercase'>
            <tr>
              {head.map((h, i) => (
                <th key={h} className={`px-3 py-2 font-medium whitespace-nowrap ${i >= head.length - 3 && /Débit|Crédit|Solde|Montant/.test(h) ? 'text-right' : ''}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </Card>
  );
  const num = 'px-3 py-1.5 text-right tabular-nums whitespace-nowrap';

  return (
    <div className='w-full min-w-0 space-y-4'>
      <div className='af-rise flex flex-wrap items-end gap-2'>
        <div className='space-y-1'>
          <Label htmlFor='acc-from'>Du</Label>
          <Input id='acc-from' type='date' value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
        </div>
        <div className='space-y-1'>
          <Label htmlFor='acc-to'>Au</Label>
          <Input id='acc-to' type='date' value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
        </div>
        <Button variant='outline' onClick={() => router.push(`?from=${range.from}&to=${range.to}`)}>
          Afficher
        </Button>
      </div>

      <div className='af-stagger grid grid-cols-2 gap-3 md:grid-cols-4'>
        {[
          ['Produits', money(income.totalProducts)],
          ['Charges', money(income.totalCharges)],
          ['Résultat', money(income.result)],
          ['TVA à payer', vat.credit ? `Crédit ${money(vat.credit)}` : money(vat.due)]
        ].map(([label, value]) => (
          <Card key={label} className='af-metric'>
            <CardHeader>
              <CardDescription>{label}</CardDescription>
              <CardTitle className='text-xl tabular-nums'>{value}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>

      <div className='bg-muted flex max-w-full gap-1 overflow-x-auto rounded-lg p-1 text-sm'>
        {TABS.map(([key, label]) => (
          <button key={key} type='button' onClick={() => setTab(key)} className={`rounded-md px-3 py-1.5 whitespace-nowrap ${tab === key ? 'bg-background shadow-sm' : 'text-muted-foreground'}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'journal' ? (
        <>
          <div className='flex justify-end'>
            <Button variant='outline' size='sm' onClick={() => downloadCsv(`journal-${from}-${to}.csv`, [['Date', 'Journal', 'Libellé', 'Pièce', 'Compte', 'Débit', 'Crédit'], ...journal.flatMap((e) => e.lines.map((l) => [day(e.date), e.journal, e.label, e.reference, l.account, l.debit, l.credit]))])}>
              <Icons.upload className='size-4' /> Exporter
            </Button>
          </div>
          <Table head={['Date', 'Journal', 'Libellé', 'Compte', 'Débit', 'Crédit']}>
            {journal.flatMap((e, i) =>
              e.lines.map((l, j) => (
                <tr key={`${i}-${j}`} className={j === 0 ? 'border-t' : ''}>
                  <td className='px-3 py-1.5 whitespace-nowrap'>{j === 0 ? day(e.date) : ''}</td>
                  <td className='px-3 py-1.5' title={JOURNALS[e.journal]}>{j === 0 ? e.journal : ''}</td>
                  <td className='max-w-72 truncate px-3 py-1.5'>{j === 0 ? e.label : ''}</td>
                  <td className='px-3 py-1.5 whitespace-nowrap'>{l.account} <span className='text-muted-foreground text-xs'>{accountLabel(l.account)}</span></td>
                  <td className={num}>{amount(l.debit)}</td>
                  <td className={num}>{amount(l.credit)}</td>
                </tr>
              ))
            )}
          </Table>
          {journal.length === 0 ? <p className='text-muted-foreground text-center text-sm'>Aucune écriture sur la période.</p> : null}
        </>
      ) : null}

      {tab === 'ledger' ? (
        <>
          <select
            className='border-input bg-background h-9 w-full max-w-md rounded-md border px-3 text-sm'
            value={account}
            onChange={(e) => router.push(`?from=${from}&to=${to}&account=${e.target.value}`)}
          >
            <option value=''>Choisir un compte…</option>
            {balances.map((b) => (
              <option key={b.account} value={b.account}>
                {b.account} — {b.label}
              </option>
            ))}
          </select>
          {account ? (
            <Table head={['Date', 'Journal', 'Libellé', 'Débit', 'Crédit', 'Solde']}>
              <tr className='border-t'>
                <td className='px-3 py-1.5' colSpan={5}>Solde au {day(`${from}T12:00:00`)}</td>
                <td className={num}>{money(ledger.opening)}</td>
              </tr>
              {ledger.rows.map((row, i) => (
                <tr key={i} className='border-t'>
                  <td className='px-3 py-1.5 whitespace-nowrap'>{day(row.date)}</td>
                  <td className='px-3 py-1.5'>{row.journal}</td>
                  <td className='max-w-80 truncate px-3 py-1.5'>{row.label}</td>
                  <td className={num}>{amount(row.debit)}</td>
                  <td className={num}>{amount(row.credit)}</td>
                  <td className={num}>{money(row.balance)}</td>
                </tr>
              ))}
            </Table>
          ) : null}
        </>
      ) : null}

      {tab === 'balance' ? (
        <>
          <div className='flex justify-end'>
            <Button variant='outline' size='sm' onClick={() => downloadCsv(`balance-${from}-${to}.csv`, [['Compte', 'Intitulé', 'Débit', 'Crédit', 'Solde'], ...balances.map((b) => [b.account, b.label, b.debit, b.credit, b.balance])])}>
              <Icons.upload className='size-4' /> Exporter
            </Button>
          </div>
          <Table head={['Compte', 'Intitulé', 'Débit', 'Crédit', 'Solde']}>
            {balances.map((b) => (
              <tr key={b.account} className='border-t'>
                <td className='px-3 py-1.5'>{b.account}</td>
                <td className='px-3 py-1.5'>{b.label}</td>
                <td className={num}>{money(b.debit)}</td>
                <td className={num}>{money(b.credit)}</td>
                <td className={num}>{b.balance >= 0 ? `${money(b.balance)} D` : `${money(-b.balance)} C`}</td>
              </tr>
            ))}
            <tr className='border-t-2 font-semibold'>
              <td className='px-3 py-2' colSpan={2}>Totaux</td>
              <td className={num}>{money(balances.reduce((s, b) => s + b.debit, 0))}</td>
              <td className={num}>{money(balances.reduce((s, b) => s + b.credit, 0))}</td>
              <td />
            </tr>
          </Table>
        </>
      ) : null}

      {tab === 'income' ? (
        <div className='grid gap-4 md:grid-cols-2'>
          {(
            [
              ['Charges', income.charges, income.totalCharges],
              ['Produits', income.products, income.totalProducts]
            ] as const
          ).map(([title, rows, total]) => (
            <Card key={title} className='af-rise'>
              <CardHeader>
                <CardTitle>{title}</CardTitle>
              </CardHeader>
              <CardContent className='space-y-1 text-sm'>
                {rows.map((r) => (
                  <div key={r.account} className='flex justify-between gap-3'>
                    <span className='truncate'>{r.account} {r.label}</span>
                    <span className='tabular-nums'>{money(r.amount)}</span>
                  </div>
                ))}
                <div className='flex justify-between border-t pt-1 font-semibold'>
                  <span>Total</span>
                  <span className='tabular-nums'>{money(total)}</span>
                </div>
              </CardContent>
            </Card>
          ))}
          <Card className='af-royal-panel md:col-span-2'>
            <CardContent className='flex justify-between py-4 text-lg font-semibold'>
              <span>{income.result >= 0 ? 'Bénéfice' : 'Perte'} de la période</span>
              <span className='tabular-nums'>{money(Math.abs(income.result))}</span>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {tab === 'sheet' ? (
        <>
          <div className='grid gap-4 md:grid-cols-2'>
            {(
              [
                ['Actif', sheet.assets, sheet.totalAssets, null],
                ['Passif', sheet.liabilities, sheet.totalLiabilities, sheet.result]
              ] as const
            ).map(([title, rows, total, result]) => (
              <Card key={title} className='af-rise'>
                <CardHeader>
                  <CardTitle>{title}</CardTitle>
                  <CardDescription>Au {day(`${to}T12:00:00`)}</CardDescription>
                </CardHeader>
                <CardContent className='space-y-1 text-sm'>
                  {rows.map((r) => (
                    <div key={r.account} className='flex justify-between gap-3'>
                      <span className='truncate'>{r.account} {r.label}</span>
                      <span className='tabular-nums'>{money(r.amount)}</span>
                    </div>
                  ))}
                  {result !== null ? (
                    <div className='flex justify-between gap-3'>
                      <span>Résultat de l’exercice</span>
                      <span className='tabular-nums'>{money(result)}</span>
                    </div>
                  ) : null}
                  <div className='flex justify-between border-t pt-1 font-semibold'>
                    <span>Total</span>
                    <span className='tabular-nums'>{money(total)}</span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
          <p className={`text-sm ${sheet.balanced ? 'text-emerald-600' : 'text-destructive'}`}>{sheet.balanced ? 'Bilan équilibré.' : 'Bilan déséquilibré : vérifiez les écritures manuelles.'}</p>
          {hasVirtual ? <p className='text-muted-foreground text-xs'>Arrêté en cours d’exercice : le stock et les amortissements à cette date sont calculés automatiquement ; ils seront enregistrés à la clôture.</p> : null}
        </>
      ) : null}

      {tab === 'vat' ? (
        <Card className='af-rise max-w-xl'>
          <CardHeader>
            <CardTitle>Déclaration de TVA</CardTitle>
            <CardDescription>Du {day(`${from}T12:00:00`)} au {day(`${to}T12:00:00`)}</CardDescription>
          </CardHeader>
          <CardContent className='space-y-1 text-sm'>
            {[
              ['Chiffre d’affaires hors taxes', vat.taxableSales],
              ['TVA facturée (collectée)', vat.collected],
              ['TVA récupérable (déductible)', vat.deductible]
            ].map(([label, value]) => (
              <div key={label as string} className='flex justify-between'>
                <span>{label}</span>
                <span className='tabular-nums'>{money(value as number)}</span>
              </div>
            ))}
            <div className='flex justify-between border-t pt-1 text-base font-semibold'>
              <span>{vat.credit ? 'Crédit de TVA' : 'TVA à payer'}</span>
              <span className='tabular-nums'>{money(vat.credit || vat.due)}</span>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {tab === 'entry' ? (
        <Card className='af-rise'>
          <CardHeader>
            <CardTitle>Écriture manuelle</CardTitle>
            <CardDescription>Apport en capital, à-nouveaux, amortissements, variation de stock, régularisations…</CardDescription>
          </CardHeader>
          <CardContent className='grid gap-3'>
            <div className='grid gap-3 sm:grid-cols-[10rem_10rem_1fr_10rem]'>
              <Input type='date' value={entry.date} onChange={(e) => setEntry({ ...entry, date: e.target.value })} />
              <select className='border-input bg-background h-9 rounded-md border px-3 text-sm' value={entry.journal} onChange={(e) => setEntry({ ...entry, journal: e.target.value })}>
                {['OD', 'AN', 'BQ', 'CA', 'VT', 'AC'].map((j) => (
                  <option key={j} value={j}>
                    {j} · {JOURNALS[j]}
                  </option>
                ))}
              </select>
              <Input placeholder='Libellé' value={entry.label} onChange={(e) => setEntry({ ...entry, label: e.target.value })} />
              <Input placeholder='Pièce' value={entry.reference} onChange={(e) => setEntry({ ...entry, reference: e.target.value })} />
            </div>
            <datalist id='accounts'>
              {accounts.map((a) => (
                <option key={a.code} value={a.code}>
                  {a.label}
                </option>
              ))}
            </datalist>
            {entry.lines.map((line, index) => (
              <div key={index} className='grid grid-cols-[1fr_8rem_8rem] gap-2'>
                <div>
                  <Input list='accounts' placeholder='Compte (ex. 521)' value={line.accountCode} onChange={(e) => setEntry({ ...entry, lines: entry.lines.map((l, i) => (i === index ? { ...l, accountCode: e.target.value.trim() } : l)) })} />
                  {line.accountCode ? <p className='text-muted-foreground mt-0.5 text-xs'>{accountLabel(line.accountCode)}</p> : null}
                </div>
                <Input type='number' min='0' step='any' placeholder='Débit' value={line.debit} onChange={(e) => setEntry({ ...entry, lines: entry.lines.map((l, i) => (i === index ? { ...l, debit: e.target.value, credit: e.target.value ? '' : l.credit } : l)) })} />
                <Input type='number' min='0' step='any' placeholder='Crédit' value={line.credit} onChange={(e) => setEntry({ ...entry, lines: entry.lines.map((l, i) => (i === index ? { ...l, credit: e.target.value, debit: e.target.value ? '' : l.debit } : l)) })} />
              </div>
            ))}
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <Button variant='outline' size='sm' onClick={() => setEntry({ ...entry, lines: [...entry.lines, { accountCode: '', debit: '', credit: '' }] })}>
                <Icons.add className='size-4' /> Ligne
              </Button>
              <span className={`text-sm tabular-nums ${Math.round(totalDebit * 100) === Math.round(totalCredit * 100) && totalDebit > 0 ? 'text-emerald-600' : 'text-muted-foreground'}`}>
                Débit {money(totalDebit)} · Crédit {money(totalCredit)}
              </span>
            </div>
            {message ? <p className={`text-sm ${message.ok ? 'text-emerald-600' : 'text-destructive'}`}>{message.text}</p> : null}
            <div>
              <Button onClick={saveEntry} disabled={busy}>
                {busy ? 'Enregistrement…' : 'Enregistrer l’écriture'}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {tab === 'assets' ? (
        <div className='grid gap-4 lg:grid-cols-[22rem_1fr]'>
          <Card className='af-rise'>
            <CardHeader>
              <CardTitle>Nouvelle immobilisation</CardTitle>
              <CardDescription>Amortie linéairement ; l’acquisition et les dotations sont comptabilisées automatiquement.</CardDescription>
            </CardHeader>
            <CardContent className='grid gap-3'>
              <Input placeholder='Désignation (ex. Groupe électrogène 60 kVA)' value={asset.name} onChange={(e) => setAsset({ ...asset, name: e.target.value })} />
              <select className='border-input bg-background h-9 rounded-md border px-3 text-sm' value={asset.accountCode} onChange={(e) => setAsset({ ...asset, accountCode: e.target.value })}>
                {[['213', 'Logiciels'], ['231', 'Bâtiments'], ['241', 'Matériel et outillage'], ['244', 'Matériel et mobilier de bureau'], ['245', 'Matériel de transport'], ['221', 'Terrains']].map(([code, label]) => (
                  <option key={code} value={code}>
                    {code} · {label}
                  </option>
                ))}
              </select>
              <div className='grid grid-cols-2 gap-2'>
                <Input type='date' value={asset.acquiredAt} onChange={(e) => setAsset({ ...asset, acquiredAt: e.target.value })} aria-label='Date d’acquisition' />
                <Input type='number' min='0' step='any' placeholder='Coût' value={asset.cost} onChange={(e) => setAsset({ ...asset, cost: e.target.value })} />
              </div>
              <div className='grid grid-cols-2 gap-2'>
                <Input type='number' min='0.5' step='0.5' placeholder='Durée (ans)' value={asset.usefulLifeYears} onChange={(e) => setAsset({ ...asset, usefulLifeYears: e.target.value })} aria-label='Durée en années' />
                <select className='border-input bg-background h-9 rounded-md border px-3 text-sm' value={asset.paidFrom} onChange={(e) => setAsset({ ...asset, paidFrom: e.target.value })} aria-label='Payé par'>
                  <option value='521'>Payé par banque</option>
                  <option value='571'>Payé en caisse</option>
                  <option value='552'>Payé par mobile money</option>
                  <option value='481'>À payer au fournisseur</option>
                </select>
              </div>
              {message ? <p className={`text-sm ${message.ok ? 'text-emerald-600' : 'text-destructive'}`}>{message.text}</p> : null}
              <Button
                disabled={busy || !asset.name.trim() || !(Number(asset.cost) > 0)}
                onClick={async () => {
                  setBusy(true);
                  setMessage(null);
                  const response = await fetch('/api/accounting/assets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(asset) });
                  const json = await response.json().catch(() => ({}));
                  setBusy(false);
                  if (!response.ok) return setMessage({ ok: false, text: json.error ?? 'Immobilisation refusée.' });
                  setMessage({ ok: true, text: 'Immobilisation enregistrée.' });
                  setAsset({ ...asset, name: '', cost: '' });
                  router.refresh();
                }}
              >
                Enregistrer
              </Button>
            </CardContent>
          </Card>
          <Table head={['Immobilisation', 'Compte', 'Acquise le', 'Coût', 'Amorti', 'Valeur nette']}>
            {assets.map((a) => (
              <tr key={a.id} className='border-t'>
                <td className='px-3 py-1.5'>{a.name}</td>
                <td className='text-muted-foreground px-3 py-1.5 text-xs'>{a.account}</td>
                <td className='px-3 py-1.5 whitespace-nowrap'>{day(a.acquiredAt)}</td>
                <td className={num}>{money(a.cost)}</td>
                <td className={num}>{money(a.depreciated)}</td>
                <td className={num}>{money(a.cost - a.depreciated)}</td>
              </tr>
            ))}
          </Table>
        </div>
      ) : null}

      {tab === 'closing' ? (
        <Card className='af-rise max-w-2xl'>
          <CardHeader>
            <CardTitle>Clôture d’exercice</CardTitle>
            <CardDescription>
              {lockedUntil ? `Comptes arrêtés jusqu’au ${day(`${lockedUntil}T12:00:00`)} : plus aucune saisie ni modification avant cette date.` : 'Aucun exercice clôturé.'}
            </CardDescription>
          </CardHeader>
          <CardContent className='space-y-3 text-sm'>
            <p>La clôture passe les dotations aux amortissements, l’inventaire des stocks (variation de stock), détermine le résultat (compte 131 ou 139) et verrouille l’exercice.</p>
            {role === 'DG' ? (
              <div className='flex flex-wrap items-end gap-2'>
                <Input type='number' className='w-28' value={closeYear} onChange={(e) => setCloseYear(e.target.value)} aria-label='Exercice' />
                <Button
                  disabled={busy}
                  onClick={async () => {
                    if (!window.confirm(`Clôturer l’exercice ${closeYear} ? Plus aucune opération ne pourra être saisie ou modifiée avant le 31/12/${closeYear}.`)) return;
                    setBusy(true);
                    setMessage(null);
                    const response = await fetch('/api/accounting/closing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ year: Number(closeYear) }) });
                    const json = await response.json().catch(() => ({}));
                    setBusy(false);
                    if (!response.ok) return setMessage({ ok: false, text: json.error ?? 'Clôture refusée.' });
                    setMessage({ ok: true, text: `Exercice ${closeYear} clôturé. Résultat : ${money(json.result ?? 0)}.` });
                    router.refresh();
                  }}
                >
                  Clôturer l’exercice
                </Button>
                {closedYears[0] ? (
                  <Button
                    variant='outline'
                    disabled={busy}
                    onClick={async () => {
                      if (!window.confirm(`Rouvrir l’exercice ${closedYears[0]} ? Les écritures de clôture seront annulées.`)) return;
                      setBusy(true);
                      const response = await fetch('/api/accounting/closing', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ year: closedYears[0] }) });
                      const json = await response.json().catch(() => ({}));
                      setBusy(false);
                      setMessage(response.ok ? { ok: true, text: `Exercice ${closedYears[0]} rouvert.` } : { ok: false, text: json.error ?? 'Réouverture refusée.' });
                      router.refresh();
                    }}
                  >
                    Rouvrir {closedYears[0]}
                  </Button>
                ) : null}
              </div>
            ) : (
              <p className='text-muted-foreground'>Seul le DG peut clôturer un exercice.</p>
            )}
            {message ? <p className={message.ok ? 'text-emerald-600' : 'text-destructive'}>{message.text}</p> : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
