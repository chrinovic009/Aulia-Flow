'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { CURRENCIES, formatMoney, type CurrencyKey } from '@/lib/organization/catalog';
import { submitOrQueue } from '@/lib/offline/client';

type Product = { id: string; name: string; format: string; price: number };
type CartLine = { key: string; productId?: string; description: string; quantity: number; unitPrice: number };
type Ticket = { id: string; no: string; total: number; at: string };

const MODES = [
  ['CASH', 'Espèces'],
  ['MPESA', 'M-Pesa'],
  ['ORANGE_MONEY', 'Orange Money'],
  ['AIRTEL_MONEY', 'Airtel Money'],
  ['BANK_TRANSFER', 'Carte / virement']
] as const;

const round = (n: number) => Math.round(n * 100) / 100;

export function PosTerminal({
  currency,
  products,
  stockBySite,
  fixedSite,
  sites,
  vat,
  tickets,
  sitePrices = {},
  rates = []
}: {
  sitePrices?: Record<string, Record<string, number>>;
  rates?: { currency: CurrencyKey; rate: number }[];
  currency: CurrencyKey;
  products: Product[];
  stockBySite: Record<string, Record<string, number>> | null;
  fixedSite: string | null;
  sites: { id: string; name: string }[];
  vat: number;
  tickets: Ticket[];
}) {
  const router = useRouter();
  const money = (n: number) => formatMoney(n, currency);
  const [siteId, setSiteId] = useState(fixedSite ?? sites[0]?.id ?? '');
  const [query, setQuery] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [mode, setMode] = useState<(typeof MODES)[number][0]>('CASH');
  const [received, setReceived] = useState('');
  const [applyVat, setApplyVat] = useState(vat > 0);
  const [free, setFree] = useState({ description: '', price: '' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'warn' | 'error'; text: string } | null>(null);

  const stock = stockBySite ? (stockBySite[siteId] ?? {}) : null;
  const priceOf = (product: Product) => sitePrices[siteId]?.[product.id] ?? product.price;
  const [payCurrency, setPayCurrency] = useState<CurrencyKey>(currency);
  const payRate = payCurrency === currency ? 1 : (rates.find((r) => r.currency === payCurrency)?.rate ?? 1);
  const inPay = (n: number) => Math.round((n / payRate) * 100) / 100;
  const payMoney = (n: number) => formatMoney(n, payCurrency);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? products.filter((p) => `${p.name} ${p.format}`.toLowerCase().includes(q)) : products;
  }, [products, query]);
  const net = round(cart.reduce((s, l) => s + l.quantity * l.unitPrice, 0));
  const tax = applyVat ? round((net * vat) / 100) : 0;
  const total = round(net + tax);
  const change = mode === 'CASH' && Number(received) > inPay(total) ? round(Number(received) - inPay(total)) : 0;

  function add(product: Product) {
    setMessage(null);
    setCart((lines) => {
      const existing = lines.find((l) => l.productId === product.id);
      if (existing) return lines.map((l) => (l === existing ? { ...l, quantity: l.quantity + 1 } : l));
      return [...lines, { key: product.id, productId: product.id, description: `${product.name} — ${product.format}`, quantity: 1, unitPrice: priceOf(product) }];
    });
  }

  function setQty(key: string, quantity: number) {
    setCart((lines) => (quantity <= 0 ? lines.filter((l) => l.key !== key) : lines.map((l) => (l.key === key ? { ...l, quantity } : l))));
  }

  async function checkout() {
    if (!cart.length) return;
    if (mode === 'CASH' && received && Number(received) < inPay(total)) return setMessage({ tone: 'error', text: 'Montant reçu inférieur au total.' });
    setBusy(true);
    setMessage(null);
    const clientId = crypto.randomUUID();
    try {
      const result = await submitOrQueue({
        url: '/api/pos/sales',
        method: 'POST',
        label: `Ticket ${money(total)}`,
        body: {
          clientId,
          ...(siteId && !fixedSite ? { siteId } : {}),
          mode,
          applyVat,
          ...(payCurrency !== currency ? { payCurrency } : {}),
          lines: cart.map((l) => ({ description: l.description, quantity: l.quantity, unitPrice: l.unitPrice, ...(l.productId ? { productId: l.productId } : {}) }))
        }
      });
      if (result.status === 'queued') {
        setMessage({ tone: 'warn', text: `Pas de réseau : vente de ${money(total)} gardée sur l’appareil, elle sera envoyée automatiquement.` });
      } else if (!result.ok) {
        return setMessage({ tone: 'error', text: (result.json as { error?: string }).error ?? 'Vente refusée.' });
      } else {
        setMessage({ tone: 'ok', text: `Vente enregistrée${change ? ` · rendre ${payMoney(change)}` : ''}.` });
        window.open(`/print/receipt/${clientId}?auto=1`, '_blank', 'noopener,width=420,height=640');
        router.refresh();
      }
      setCart([]);
      setReceived('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className='grid w-full min-w-0 gap-4 lg:grid-cols-[1fr_24rem]'>
      <div className='min-w-0 space-y-3'>
        <div className='af-rise flex flex-col gap-2 sm:flex-row'>
          <div className='relative flex-1'>
            <Icons.search className='text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2' />
            <Input className='pl-9' placeholder='Rechercher un article…' value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          {!fixedSite && sites.length ? (
            <select className='border-input bg-background h-9 rounded-md border px-3 text-sm' value={siteId} onChange={(e) => setSiteId(e.target.value)} aria-label='Point de vente'>
              <option value=''>Stock central</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          ) : null}
        </div>
        <div className='af-stagger grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4'>
          {visible.map((product) => {
            const available = stock ? (stock[product.id] ?? 0) : null;
            return (
              <button
                key={product.id}
                type='button'
                onClick={() => add(product)}
                disabled={available !== null && available <= 0}
                className='af-metric bg-card hover:border-primary active:scale-[0.98] rounded-xl border p-3 text-left transition disabled:opacity-40'
              >
                <div className='line-clamp-2 text-sm font-medium'>{product.name}</div>
                <div className='text-muted-foreground text-xs'>{product.format}</div>
                <div className='mt-2 flex items-end justify-between gap-2'>
                  <span className='font-semibold tabular-nums'>{priceOf(product) ? money(priceOf(product)) : 'Prix libre'}</span>
                  {available !== null ? <span className='text-muted-foreground text-xs tabular-nums'>{available} en stock</span> : null}
                </div>
              </button>
            );
          })}
        </div>
        <Card>
          <CardContent className='flex flex-col gap-2 py-3 sm:flex-row'>
            <Input placeholder='Article ou service hors catalogue' value={free.description} onChange={(e) => setFree({ ...free, description: e.target.value })} />
            <Input type='number' inputMode='decimal' min='0' step='any' placeholder='Prix' className='sm:w-36' value={free.price} onChange={(e) => setFree({ ...free, price: e.target.value })} />
            <Button
              variant='outline'
              disabled={!free.description.trim() || !(Number(free.price) > 0)}
              onClick={() => {
                setCart((lines) => [...lines, { key: crypto.randomUUID(), description: free.description.trim(), quantity: 1, unitPrice: Number(free.price) }]);
                setFree({ description: '', price: '' });
              }}
            >
              <Icons.add className='size-4' /> Ajouter
            </Button>
          </CardContent>
        </Card>
      </div>

      <div className='space-y-3 lg:sticky lg:top-20 lg:self-start'>
        <Card className='af-royal-panel'>
          <CardContent className='space-y-3 py-4'>
            <div className='flex items-center justify-between'>
              <span className='font-semibold'>Ticket</span>
              {cart.length ? (
                <button type='button' className='text-muted-foreground text-xs underline' onClick={() => setCart([])}>
                  Vider
                </button>
              ) : null}
            </div>
            {cart.length === 0 ? <p className='text-muted-foreground py-6 text-center text-sm'>Touchez un article pour l’ajouter.</p> : null}
            <div className='max-h-72 space-y-2 overflow-y-auto'>
              {cart.map((line) => (
                <div key={line.key} className='flex items-center gap-2 text-sm'>
                  <div className='min-w-0 flex-1'>
                    <div className='truncate'>{line.description}</div>
                    <div className='text-muted-foreground text-xs tabular-nums'>{money(line.unitPrice)}</div>
                  </div>
                  <div className='flex items-center gap-1'>
                    <Button variant='outline' size='icon' className='size-7' aria-label='Retirer un' onClick={() => setQty(line.key, line.quantity - 1)}>−</Button>
                    <span className='w-7 text-center tabular-nums'>{line.quantity}</span>
                    <Button variant='outline' size='icon' className='size-7' aria-label='Ajouter un' onClick={() => setQty(line.key, line.quantity + 1)}>+</Button>
                  </div>
                  <span className='w-24 text-right tabular-nums'>{money(line.quantity * line.unitPrice)}</span>
                </div>
              ))}
            </div>
            <div className='af-gold-rule' />
            {vat > 0 ? (
              <label className='flex items-center justify-between text-sm'>
                <span className='flex items-center gap-2'>
                  <input type='checkbox' className='accent-primary' checked={applyVat} onChange={(e) => setApplyVat(e.target.checked)} />
                  TVA {vat} %
                </span>
                <span className='tabular-nums'>{money(tax)}</span>
              </label>
            ) : null}
            <div className='flex items-center justify-between text-2xl font-semibold'>
              <span>Total</span>
              <span className='tabular-nums'>{money(total)}</span>
            </div>
            {rates.length ? (
              <div className='flex items-center justify-between gap-2 text-sm'>
                <select className='border-input bg-background h-8 rounded-md border px-2' value={payCurrency} onChange={(e) => setPayCurrency(e.target.value as CurrencyKey)} aria-label='Devise de paiement'>
                  <option value={currency}>Payé en {CURRENCIES[currency].symbol}</option>
                  {rates.map((r) => (
                    <option key={r.currency} value={r.currency}>
                      Payé en {CURRENCIES[r.currency].symbol} (1 = {r.rate} {CURRENCIES[currency].symbol})
                    </option>
                  ))}
                </select>
                {payCurrency !== currency ? <span className='font-semibold tabular-nums'>{payMoney(inPay(total))}</span> : null}
              </div>
            ) : null}
            <div className='grid grid-cols-2 gap-1.5'>
              {MODES.map(([key, label]) => (
                <button key={key} type='button' onClick={() => setMode(key)} className={`rounded-md border px-2 py-1.5 text-xs ${mode === key ? 'border-primary bg-primary/10 text-primary font-medium' : ''}`}>
                  {label}
                </button>
              ))}
            </div>
            {mode === 'CASH' ? (
              <div className='flex items-center gap-2'>
                <Input type='number' inputMode='decimal' min='0' step='any' placeholder='Montant reçu' value={received} onChange={(e) => setReceived(e.target.value)} />
                <span className='text-sm whitespace-nowrap'>Rendu : <b className='tabular-nums'>{payMoney(change)}</b></span>
              </div>
            ) : null}
            <Button className='h-12 w-full text-base' disabled={busy || !cart.length} onClick={checkout}>
              {busy ? 'Encaissement…' : `Encaisser ${cart.length ? money(total) : ''}`}
            </Button>
            {message ? (
              <p className={`text-sm ${message.tone === 'ok' ? 'text-emerald-600' : message.tone === 'warn' ? 'text-amber-600' : 'text-destructive'}`}>{message.text}</p>
            ) : null}
          </CardContent>
        </Card>
        {tickets.length ? (
          <Card>
            <CardContent className='space-y-1 py-3 text-sm'>
              <div className='mb-1 font-medium'>Ventes du jour · {money(tickets.reduce((s, t) => s + t.total, 0))}</div>
              {tickets.slice(0, 8).map((t) => (
                <a key={t.id} href={`/print/receipt/${t.id}`} target='_blank' rel='noopener' className='hover:bg-muted flex justify-between rounded px-1 py-0.5'>
                  <span className='text-muted-foreground'>{new Intl.DateTimeFormat('fr-FR', { timeStyle: 'short' }).format(new Date(t.at))} · {t.no}</span>
                  <span className='tabular-nums'>{money(t.total)}</span>
                </a>
              ))}
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
