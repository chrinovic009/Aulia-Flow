'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { computeLines } from '@/lib/billing/lines';
import { formatMoney, type CurrencyKey } from '@/lib/organization/catalog';
import { submitOrQueue } from '@/lib/offline/client';

export type InvoiceRow = {
  id: string;
  invoiceNo: string;
  kind: 'SHIPMENT' | 'SERVICE' | 'POS';
  customer: string;
  description: string;
  issuedAt: string;
  dueAt: string | null;
  total: number;
  paid: number;
};
type Choice = { value: string; label: string };
type Line = { description: string; quantity: string; unitPrice: string; productId: string };

const selectClass = 'border-input bg-background h-9 w-full rounded-md border px-3 text-sm';
const newLine = (): Line => ({ description: '', quantity: '1', unitPrice: '', productId: '' });

export function InvoiceComposer({ invoices, customers, products, currency, vat = 0 }: { invoices: InvoiceRow[]; customers: Choice[]; products: Choice[]; currency: CurrencyKey; vat?: number }) {
  const router = useRouter();
  const money = (n: number) => formatMoney(n, currency);
  const [open, setOpen] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [newCustomer, setNewCustomer] = useState({ name: '', phone: '' });
  const [description, setDescription] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [lines, setLines] = useState<Line[]>([newLine()]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<'all' | 'due'>('all');
  const [applyVat, setApplyVat] = useState(vat > 0);

  const numeric = lines.map((line) => ({ quantity: Number(line.quantity) || 0, unitPrice: Number(line.unitPrice) || 0 }));
  const preview = computeLines(numeric);
  const tax = applyVat ? Math.round(preview.total * vat) / 100 : 0;
  const shown = filter === 'due' ? invoices.filter((invoice) => invoice.total > invoice.paid) : invoices;

  function reset() {
    setCustomerId('');
    setNewCustomer({ name: '', phone: '' });
    setDescription('');
    setDueAt('');
    setLines([newLine()]);
    setError('');
  }

  async function submit() {
    setError('');
    if (!customerId && newCustomer.name.trim().length < 2) return setError('Choisissez un client ou saisissez son nom.');
    if (lines.some((line) => !line.description.trim() || !(Number(line.quantity) > 0))) return setError('Chaque ligne doit avoir une désignation et une quantité.');
    setBusy(true);
    try {
      const result = await submitOrQueue({
        url: '/api/finance/invoices',
        method: 'POST',
        label: `Facture ${customerId ? customers.find((c) => c.value === customerId)?.label : newCustomer.name}`,
        body: {
          clientId: crypto.randomUUID(),
          ...(customerId ? { customerId } : { newCustomer: { name: newCustomer.name, phone: newCustomer.phone || undefined } }),
          description: description || undefined,
          dueAt: dueAt || undefined,
          applyVat,
          lines: lines.map((line) => ({
            description: line.description,
            quantity: Number(line.quantity),
            unitPrice: Number(line.unitPrice) || 0,
            ...(line.productId ? { productId: line.productId } : {})
          }))
        }
      });
      if (result.status === 'queued') {
        setNotice('Pas de réseau : la facture est gardée sur cet appareil et sera envoyée automatiquement.');
      } else if (!result.ok) {
        return setError((result.json as { error?: string }).error ?? 'Facture refusée.');
      } else setNotice('Facture créée.');
      setOpen(false);
      reset();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className='space-y-3'>
      <div className='af-rise flex flex-wrap items-center justify-between gap-2'>
        <div className='bg-muted inline-flex rounded-lg p-1 text-sm'>
          {(['all', 'due'] as const).map((key) => (
            <button key={key} type='button' onClick={() => setFilter(key)} className={`rounded-md px-3 py-1 ${filter === key ? 'bg-background shadow-sm' : 'text-muted-foreground'}`}>
              {key === 'all' ? 'Toutes' : 'Avec solde dû'}
            </button>
          ))}
        </div>
        <Button onClick={() => setOpen(true)}>
          <Icons.add className='size-4' /> Nouvelle facture
        </Button>
      </div>
      {notice ? <p className='text-sm text-emerald-600'>{notice}</p> : null}

      {shown.length === 0 ? (
        <Card>
          <CardContent className='text-muted-foreground py-10 text-center text-sm'>Aucune facture.</CardContent>
        </Card>
      ) : (
        <Card className='af-rise overflow-hidden p-0'>
          <div className='overflow-x-auto'>
            <table className='w-full text-sm'>
              <thead className='bg-muted/50 text-muted-foreground text-left text-xs uppercase'>
                <tr>
                  <th className='px-4 py-3 font-medium'>Facture</th>
                  <th className='px-4 py-3 font-medium'>Client</th>
                  <th className='hidden px-4 py-3 font-medium md:table-cell'>Objet</th>
                  <th className='hidden px-4 py-3 font-medium sm:table-cell'>Échéance</th>
                  <th className='px-4 py-3 text-right font-medium'>Total</th>
                  <th className='px-4 py-3 text-right font-medium'>Solde</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((invoice) => {
                  const balance = Math.max(0, invoice.total - invoice.paid);
                  const late = balance > 0 && invoice.dueAt && new Date(invoice.dueAt) < new Date();
                  return (
                    <tr key={invoice.id} className='border-t'>
                      <td className='px-4 py-2.5 whitespace-nowrap'>
                        <a className='font-medium hover:underline' href={`/print/${invoice.kind === 'POS' ? 'receipt' : 'invoice'}/${invoice.id}`} target='_blank' rel='noopener'>
                          {invoice.invoiceNo}
                        </a>
                        <div className='text-muted-foreground text-xs'>
                          {invoice.kind === 'SERVICE' ? 'Prestation' : invoice.kind === 'POS' ? 'Caisse' : 'Vente'} · {new Intl.DateTimeFormat('fr-FR').format(new Date(invoice.issuedAt))}
                        </div>
                      </td>
                      <td className='max-w-40 truncate px-4 py-2.5'>{invoice.customer}</td>
                      <td className='text-muted-foreground hidden max-w-64 truncate px-4 py-2.5 md:table-cell'>{invoice.description || '—'}</td>
                      <td className={`hidden px-4 py-2.5 whitespace-nowrap sm:table-cell ${late ? 'text-destructive font-medium' : ''}`}>
                        {invoice.dueAt ? new Intl.DateTimeFormat('fr-FR').format(new Date(invoice.dueAt)) : '—'}
                      </td>
                      <td className='px-4 py-2.5 text-right tabular-nums whitespace-nowrap'>{money(invoice.total)}</td>
                      <td className={`px-4 py-2.5 text-right tabular-nums whitespace-nowrap ${balance > 0 ? 'font-medium' : 'text-emerald-600'}`}>
                        {balance > 0 ? money(balance) : 'Soldée'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side='right' className='w-full overflow-y-auto sm:max-w-2xl'>
          <SheetHeader>
            <SheetTitle>Nouvelle facture</SheetTitle>
            <SheetDescription>Prestation, abonnement, frais, honoraires, loyer, consultation… tout ce qui se facture.</SheetDescription>
          </SheetHeader>
          <div className='grid gap-4 px-4'>
            <div className='space-y-1.5'>
              <Label htmlFor='invoice-customer'>Client</Label>
              <select id='invoice-customer' className={selectClass} value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value=''>Nouveau client…</option>
                {customers.map((customer) => (
                  <option key={customer.value} value={customer.value}>
                    {customer.label}
                  </option>
                ))}
              </select>
            </div>
            {customerId ? null : (
              <div className='grid gap-3 sm:grid-cols-2'>
                <Input placeholder='Nom du nouveau client' value={newCustomer.name} onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })} />
                <Input placeholder='Téléphone (facultatif)' type='tel' value={newCustomer.phone} onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })} />
              </div>
            )}
            <div className='grid gap-3 sm:grid-cols-[1fr_11rem]'>
              <div className='space-y-1.5'>
                <Label htmlFor='invoice-description'>Objet</Label>
                <Input id='invoice-description' placeholder='Ex. Honoraires de novembre' value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
              <div className='space-y-1.5'>
                <Label htmlFor='invoice-due'>Échéance</Label>
                <Input id='invoice-due' type='date' value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
              </div>
            </div>
            <div className='space-y-2'>
              <Label>Lignes</Label>
              {lines.map((line, index) => (
                <div key={index} className='bg-muted/30 grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_6rem_8rem_auto]'>
                  <div className='space-y-2'>
                    <Input
                      placeholder='Désignation'
                      value={line.description}
                      onChange={(e) => setLines(lines.map((l, i) => (i === index ? { ...l, description: e.target.value } : l)))}
                    />
                    {products.length ? (
                      <select
                        className={selectClass}
                        value={line.productId}
                        onChange={(e) => {
                          const product = products.find((p) => p.value === e.target.value);
                          setLines(lines.map((l, i) => (i === index ? { ...l, productId: e.target.value, description: l.description || product?.label || '' } : l)));
                        }}
                      >
                        <option value=''>Article du catalogue (facultatif)</option>
                        {products.map((product) => (
                          <option key={product.value} value={product.value}>
                            {product.label}
                          </option>
                        ))}
                      </select>
                    ) : null}
                  </div>
                  <Input
                    type='number'
                    inputMode='decimal'
                    step='any'
                    min='0'
                    aria-label='Quantité'
                    value={line.quantity}
                    onChange={(e) => setLines(lines.map((l, i) => (i === index ? { ...l, quantity: e.target.value } : l)))}
                  />
                  <Input
                    type='number'
                    inputMode='decimal'
                    step='any'
                    min='0'
                    placeholder='Prix unitaire'
                    value={line.unitPrice}
                    onChange={(e) => setLines(lines.map((l, i) => (i === index ? { ...l, unitPrice: e.target.value } : l)))}
                  />
                  <div className='flex items-start justify-between gap-2 sm:flex-col sm:items-end'>
                    <span className='text-sm tabular-nums'>{money(preview.lines[index]?.amount ?? 0)}</span>
                    <Button variant='ghost' size='icon' aria-label='Retirer la ligne' disabled={lines.length <= 1} onClick={() => setLines(lines.filter((_, i) => i !== index))}>
                      <Icons.trash className='size-4' />
                    </Button>
                  </div>
                </div>
              ))}
              <Button variant='outline' size='sm' onClick={() => setLines([...lines, newLine()])}>
                <Icons.add className='size-4' /> Ajouter une ligne
              </Button>
            </div>
            <div className='af-gold-rule' />
            {vat > 0 ? (
              <label className='flex items-center justify-between text-sm'>
                <span className='flex items-center gap-2'>
                  <input type='checkbox' className='accent-primary' checked={applyVat} onChange={(e) => setApplyVat(e.target.checked)} />
                  Ajouter la TVA ({vat} %) aux prix hors taxes
                </span>
                <span className='tabular-nums'>{money(tax)}</span>
              </label>
            ) : null}
            <div className='flex items-center justify-between text-lg font-semibold'>
              <span>Total{tax ? ' TTC' : ''}</span>
              <span className='tabular-nums'>{money(preview.total + tax)}</span>
            </div>
            {error ? <p className='text-destructive text-sm'>{error}</p> : null}
          </div>
          <SheetFooter>
            <Button onClick={submit} disabled={busy}>
              {busy ? 'Création…' : 'Créer la facture'}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
