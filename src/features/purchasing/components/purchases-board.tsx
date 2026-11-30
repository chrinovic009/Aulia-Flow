'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { computeLines } from '@/lib/billing/lines';
import { formatMoney, type CurrencyKey } from '@/lib/organization/catalog';
import { submitOrQueue } from '@/lib/offline/client';

export type OrderRow = {
  id: string;
  code: string;
  supplier: string;
  status: 'DRAFT' | 'ORDERED' | 'PARTIALLY_RECEIVED' | 'RECEIVED' | 'CANCELLED';
  orderedAt: string;
  expectedAt: string | null;
  total: number;
  paid: number;
  note: string;
  lines: { id: string; description: string; quantity: number; receivedQty: number; unitPrice: number }[];
};
type SupplierRow = { id: string; name: string; category: string; phone: string; email: string; active: boolean };
type Choice = { value: string; label: string };
type Line = { description: string; quantity: string; unitPrice: string; item: string };

const STATUS: Record<OrderRow['status'], [string, string]> = {
  DRAFT: ['Brouillon', 'text-muted-foreground'],
  ORDERED: ['Commandé', 'text-sky-600'],
  PARTIALLY_RECEIVED: ['Reçu en partie', 'text-amber-600'],
  RECEIVED: ['Reçu', 'text-emerald-600'],
  CANCELLED: ['Annulé', 'text-muted-foreground line-through']
};
const selectClass = 'border-input bg-background h-9 w-full rounded-md border px-3 text-sm';
const newLine = (): Line => ({ description: '', quantity: '1', unitPrice: '', item: '' });
const can = {
  receive: (role: string) => ['DG', 'MANAGER', 'LOGISTICS'].includes(role),
  cancel: (role: string) => ['DG', 'MANAGER', 'FINANCE'].includes(role),
  pay: (role: string) => ['DG', 'FINANCE'].includes(role)
};

/** Envoie l'action ; sans réseau elle est gardée et rejouée sans doublon. */
async function send(url: string, method: string, body: unknown) {
  const result = await submitOrQueue({ url, method: method as 'POST' | 'PATCH', body, label: 'Achats : action', idempotencyKey: crypto.randomUUID() });
  if (result.status === 'queued') return { queued: true };
  if (!result.ok) throw new Error((result.json as { error?: string }).error ?? 'Opération refusée.');
  return result.json;
}

export function PurchasesBoard({ role, currency, orders, suppliers, items, vat = 0 }: { role: string; currency: CurrencyKey; orders: OrderRow[]; suppliers: SupplierRow[]; items: Choice[]; vat?: number }) {
  const router = useRouter();
  const money = (n: number) => formatMoney(n, currency);
  const [tab, setTab] = useState<'orders' | 'suppliers'>('orders');
  const [panel, setPanel] = useState<'order' | 'supplier' | OrderRow | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Nouveau bon
  const [supplierId, setSupplierId] = useState('');
  const [expectedAt, setExpectedAt] = useState('');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<Line[]>([newLine()]);
  const [applyVat, setApplyVat] = useState(false);
  // Nouveau fournisseur
  const [supplier, setSupplier] = useState({ name: '', category: '', phone: '', email: '' });
  // Bon ouvert
  const [receive, setReceive] = useState<Record<string, string>>({});
  const [payment, setPayment] = useState({ amount: '', reference: '' });

  const preview = computeLines(lines.map((line) => ({ quantity: Number(line.quantity) || 0, unitPrice: Number(line.unitPrice) || 0 })));

  function openPanel(next: typeof panel) {
    setError('');
    setReceive({});
    setPayment({ amount: '', reference: '' });
    setPanel(next);
  }

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try {
      await action();
      setPanel(null);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const createOrder = () =>
    run(async () => {
      if (!supplierId) throw new Error('Choisissez un fournisseur.');
      const result = await submitOrQueue({
        url: '/api/purchasing/orders',
        method: 'POST',
        label: `Bon de commande ${suppliers.find((s) => s.id === supplierId)?.name ?? ''}`,
        body: {
          clientId: crypto.randomUUID(),
          supplierId,
          expectedAt: expectedAt || undefined,
          note: note || undefined,
          applyVat,
          lines: lines.map((line) => ({
            description: line.description,
            quantity: Number(line.quantity),
            unitPrice: Number(line.unitPrice) || 0,
            ...(line.item.startsWith('m:') ? { materialId: line.item.slice(2) } : line.item.startsWith('p:') ? { productId: line.item.slice(2) } : {})
          }))
        }
      });
      if (result.status === 'sent' && !result.ok) throw new Error((result.json as { error?: string }).error ?? 'Bon refusé.');
      setSupplierId('');
      setExpectedAt('');
      setNote('');
      setLines([newLine()]);
    });

  const active = typeof panel === 'object' && panel !== null ? panel : null;

  return (
    <div className='space-y-3'>
      <div className='af-rise flex flex-wrap items-center justify-between gap-2'>
        <div className='bg-muted inline-flex rounded-lg p-1 text-sm'>
          {(['orders', 'suppliers'] as const).map((key) => (
            <button key={key} type='button' onClick={() => setTab(key)} className={`rounded-md px-3 py-1 ${tab === key ? 'bg-background shadow-sm' : 'text-muted-foreground'}`}>
              {key === 'orders' ? 'Bons de commande' : 'Fournisseurs'}
            </button>
          ))}
        </div>
        <div className='flex gap-2'>
          <Button variant='outline' onClick={() => openPanel('supplier')}>
            <Icons.add className='size-4' /> Fournisseur
          </Button>
          <Button onClick={() => openPanel('order')} disabled={!suppliers.some((s) => s.active)}>
            <Icons.add className='size-4' /> Bon de commande
          </Button>
        </div>
      </div>

      {tab === 'orders' ? (
        orders.length === 0 ? (
          <Card>
            <CardContent className='text-muted-foreground py-10 text-center text-sm'>
              {suppliers.length ? 'Aucun bon de commande.' : 'Ajoutez d’abord un fournisseur, puis passez votre première commande.'}
            </CardContent>
          </Card>
        ) : (
          <div className='af-stagger grid gap-2'>
            {orders.map((order) => {
              const late = order.expectedAt && new Date(order.expectedAt) < new Date() && (order.status === 'ORDERED' || order.status === 'PARTIALLY_RECEIVED');
              return (
                <button key={order.id} type='button' className='text-left' onClick={() => openPanel(order)}>
                  <Card className='af-metric'>
                    <CardContent className='flex flex-wrap items-center justify-between gap-3 py-3'>
                      <div className='min-w-0'>
                        <div className='font-medium'>
                          {order.code} · {order.supplier}
                        </div>
                        <div className='text-muted-foreground text-xs'>
                          {new Intl.DateTimeFormat('fr-FR').format(new Date(order.orderedAt))}
                          {order.expectedAt ? ` · attendu le ${new Intl.DateTimeFormat('fr-FR').format(new Date(order.expectedAt))}` : ''}
                          {late ? <span className='text-destructive'> · en retard</span> : null}
                        </div>
                      </div>
                      <div className='flex items-center gap-4 text-sm'>
                        <span className={STATUS[order.status][1]}>{STATUS[order.status][0]}</span>
                        <span className='tabular-nums'>{money(order.total)}</span>
                        <span className={`tabular-nums text-xs ${order.paid >= order.total ? 'text-emerald-600' : 'text-muted-foreground'}`}>
                          {order.paid >= order.total ? 'Réglé' : `Réglé ${money(order.paid)}`}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                </button>
              );
            })}
          </div>
        )
      ) : (
        <div className='af-stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-3'>
          {suppliers.map((s) => (
            <Card key={s.id} className={`af-metric ${s.active ? '' : 'opacity-60'}`}>
              <CardHeader>
                <CardTitle className='flex items-center justify-between gap-2'>
                  <span className='truncate'>{s.name}</span>
                  <button
                    type='button'
                    className='text-muted-foreground text-xs font-normal underline-offset-2 hover:underline'
                    onClick={() => run(() => send(`/api/purchasing/suppliers/${s.id}`, 'PATCH', { active: !s.active }))}
                  >
                    {s.active ? 'Désactiver' : 'Réactiver'}
                  </button>
                </CardTitle>
                <CardDescription>{[s.category, s.phone, s.email].filter(Boolean).join(' · ') || 'Aucune coordonnée'}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      )}
      {error && panel === null ? <p className='text-destructive text-sm'>{error}</p> : null}

      <Sheet open={panel !== null} onOpenChange={(next) => !next && setPanel(null)}>
        <SheetContent side='right' className='w-full overflow-y-auto sm:max-w-2xl'>
          {panel === 'supplier' ? (
            <>
              <SheetHeader>
                <SheetTitle>Nouveau fournisseur</SheetTitle>
                <SheetDescription>Grossiste, prestataire, transporteur, bailleur… tout partenaire qui vous facture.</SheetDescription>
              </SheetHeader>
              <div className='grid gap-3 px-4'>
                {(
                  [
                    ['name', 'Nom', 'text'],
                    ['category', 'Catégorie (ex. Carburant, Fournitures)', 'text'],
                    ['phone', 'Téléphone', 'tel'],
                    ['email', 'E-mail', 'email']
                  ] as const
                ).map(([key, label, type]) => (
                  <div key={key} className='space-y-1.5'>
                    <Label htmlFor={`supplier-${key}`}>{label}</Label>
                    <Input id={`supplier-${key}`} type={type} value={supplier[key]} onChange={(e) => setSupplier({ ...supplier, [key]: e.target.value })} />
                  </div>
                ))}
                {error ? <p className='text-destructive text-sm'>{error}</p> : null}
              </div>
              <SheetFooter>
                <Button
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await send('/api/purchasing/suppliers', 'POST', supplier);
                      setSupplier({ name: '', category: '', phone: '', email: '' });
                    })
                  }
                >
                  Enregistrer le fournisseur
                </Button>
              </SheetFooter>
            </>
          ) : panel === 'order' ? (
            <>
              <SheetHeader>
                <SheetTitle>Nouveau bon de commande</SheetTitle>
                <SheetDescription>Matières, marchandises, fournitures, services : décrivez ce que vous commandez.</SheetDescription>
              </SheetHeader>
              <div className='grid gap-4 px-4'>
                <div className='grid gap-3 sm:grid-cols-[1fr_11rem]'>
                  <div className='space-y-1.5'>
                    <Label htmlFor='po-supplier'>Fournisseur</Label>
                    <select id='po-supplier' className={selectClass} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                      <option value=''>Choisir…</option>
                      {suppliers
                        .filter((s) => s.active)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className='space-y-1.5'>
                    <Label htmlFor='po-expected'>Livraison attendue</Label>
                    <Input id='po-expected' type='date' value={expectedAt} onChange={(e) => setExpectedAt(e.target.value)} />
                  </div>
                </div>
                <div className='space-y-2'>
                  <Label>Lignes</Label>
                  {lines.map((line, index) => (
                    <div key={index} className='bg-muted/30 grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_6rem_8rem_auto]'>
                      <div className='space-y-2'>
                        <Input placeholder='Désignation' value={line.description} onChange={(e) => setLines(lines.map((l, i) => (i === index ? { ...l, description: e.target.value } : l)))} />
                        {items.length ? (
                          <select
                            className={selectClass}
                            value={line.item}
                            onChange={(e) => {
                              const item = items.find((it) => it.value === e.target.value);
                              setLines(lines.map((l, i) => (i === index ? { ...l, item: e.target.value, description: l.description || item?.label || '' } : l)));
                            }}
                          >
                            <option value=''>Article suivi en stock (facultatif)</option>
                            {items.map((item) => (
                              <option key={item.value} value={item.value}>
                                {item.label}
                              </option>
                            ))}
                          </select>
                        ) : null}
                      </div>
                      <Input type='number' inputMode='decimal' step='any' min='0' aria-label='Quantité' value={line.quantity} onChange={(e) => setLines(lines.map((l, i) => (i === index ? { ...l, quantity: e.target.value } : l)))} />
                      <Input type='number' inputMode='decimal' step='any' min='0' placeholder='Prix unitaire' value={line.unitPrice} onChange={(e) => setLines(lines.map((l, i) => (i === index ? { ...l, unitPrice: e.target.value } : l)))} />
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
                <div className='space-y-1.5'>
                  <Label htmlFor='po-note'>Note</Label>
                  <Input id='po-note' value={note} onChange={(e) => setNote(e.target.value)} />
                </div>
                <div className='af-gold-rule' />
                {vat > 0 ? (
                  <label className='flex items-center justify-between text-sm'>
                    <span className='flex items-center gap-2'>
                      <input type='checkbox' className='accent-primary' checked={applyVat} onChange={(e) => setApplyVat(e.target.checked)} />
                      Facture fournisseur avec TVA récupérable ({vat} %)
                    </span>
                    <span className='tabular-nums'>{money(applyVat ? Math.round(preview.total * vat) / 100 : 0)}</span>
                  </label>
                ) : null}
                <div className='flex items-center justify-between text-lg font-semibold'>
                  <span>Total{applyVat && vat ? ' TTC' : ''}</span>
                  <span className='tabular-nums'>{money(preview.total + (applyVat ? Math.round(preview.total * vat) / 100 : 0))}</span>
                </div>
                {error ? <p className='text-destructive text-sm'>{error}</p> : null}
              </div>
              <SheetFooter>
                <Button onClick={createOrder} disabled={busy}>
                  {busy ? 'Envoi…' : 'Passer la commande'}
                </Button>
              </SheetFooter>
            </>
          ) : active ? (
            <>
              <SheetHeader>
                <SheetTitle>
                  {active.code} · {active.supplier}
                </SheetTitle>
                <SheetDescription>
                  {STATUS[active.status][0]} · {money(active.total)} · réglé {money(active.paid)}
                  {active.note ? ` · ${active.note}` : ''} ·{' '}
                  <a className='text-primary underline' href={`/print/purchase-order/${active.id}`} target='_blank' rel='noopener'>
                    Imprimer / PDF
                  </a>
                </SheetDescription>
              </SheetHeader>
              <div className='grid gap-4 px-4'>
                <div className='overflow-hidden rounded-lg border'>
                  <table className='w-full text-sm'>
                    <thead className='bg-muted/50 text-muted-foreground text-xs'>
                      <tr>
                        <th className='px-3 py-2 text-left font-medium'>Article</th>
                        <th className='px-3 py-2 text-right font-medium'>Commandé</th>
                        <th className='px-3 py-2 text-right font-medium'>Reçu</th>
                        {can.receive(role) && (active.status === 'ORDERED' || active.status === 'PARTIALLY_RECEIVED') ? (
                          <th className='px-3 py-2 text-right font-medium'>Reçu maintenant</th>
                        ) : null}
                      </tr>
                    </thead>
                    <tbody>
                      {active.lines.map((line) => (
                        <tr key={line.id} className='border-t'>
                          <td className='px-3 py-2'>{line.description}</td>
                          <td className='px-3 py-2 text-right tabular-nums'>{line.quantity}</td>
                          <td className='px-3 py-2 text-right tabular-nums'>{line.receivedQty}</td>
                          {can.receive(role) && (active.status === 'ORDERED' || active.status === 'PARTIALLY_RECEIVED') ? (
                            <td className='px-3 py-1.5 text-right'>
                              <Input
                                className='ml-auto h-8 w-24 text-right'
                                type='number'
                                inputMode='decimal'
                                step='any'
                                min='0'
                                max={line.quantity - line.receivedQty}
                                placeholder={String(Math.max(0, line.quantity - line.receivedQty))}
                                value={receive[line.id] ?? ''}
                                onChange={(e) => setReceive({ ...receive, [line.id]: e.target.value })}
                              />
                            </td>
                          ) : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {can.receive(role) && (active.status === 'ORDERED' || active.status === 'PARTIALLY_RECEIVED') ? (
                  <div className='flex flex-wrap gap-2'>
                    <Button
                      disabled={busy}
                      onClick={() =>
                        run(() =>
                          send(`/api/purchasing/orders/${active.id}`, 'PATCH', {
                            action: 'receive',
                            lines: Object.entries(receive)
                              .filter(([, value]) => Number(value) > 0)
                              .map(([lineId, value]) => ({ lineId, quantity: Number(value) }))
                          })
                        )
                      }
                    >
                      Enregistrer la réception
                    </Button>
                    <Button
                      variant='outline'
                      disabled={busy}
                      onClick={() =>
                        run(() =>
                          send(`/api/purchasing/orders/${active.id}`, 'PATCH', {
                            action: 'receive',
                            lines: active.lines.filter((l) => l.quantity > l.receivedQty).map((l) => ({ lineId: l.id, quantity: l.quantity - l.receivedQty }))
                          })
                        )
                      }
                    >
                      Tout reçu
                    </Button>
                  </div>
                ) : null}

                {can.pay(role) && active.status !== 'CANCELLED' && active.paid < active.total ? (
                  <div className='space-y-2 rounded-lg border p-3'>
                    <Label>Règlement au fournisseur</Label>
                    <div className='grid gap-2 sm:grid-cols-[1fr_1fr_auto]'>
                      <Input
                        type='number'
                        inputMode='decimal'
                        step='any'
                        min='0'
                        placeholder={`Reste ${money(active.total - active.paid)}`}
                        value={payment.amount}
                        onChange={(e) => setPayment({ ...payment, amount: e.target.value })}
                      />
                      <Input placeholder='Référence (facultatif)' value={payment.reference} onChange={(e) => setPayment({ ...payment, reference: e.target.value })} />
                      <Button
                        disabled={busy}
                        onClick={() =>
                          run(() =>
                            send(`/api/purchasing/orders/${active.id}`, 'PATCH', {
                              action: 'pay',
                              amount: Number(payment.amount || active.total - active.paid),
                              reference: payment.reference || undefined
                            })
                          )
                        }
                      >
                        Régler
                      </Button>
                    </div>
                  </div>
                ) : null}
                {error ? <p className='text-destructive text-sm'>{error}</p> : null}
              </div>
              <SheetFooter>
                {can.cancel(role) && active.status === 'ORDERED' && active.lines.every((l) => l.receivedQty === 0) ? (
                  <Button
                    variant='ghost'
                    className='text-destructive'
                    disabled={busy}
                    onClick={() => window.confirm('Annuler ce bon de commande ?') && run(() => send(`/api/purchasing/orders/${active.id}`, 'PATCH', { action: 'cancel' }))}
                  >
                    Annuler le bon
                  </Button>
                ) : null}
              </SheetFooter>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}
