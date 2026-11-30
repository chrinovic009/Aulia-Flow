'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatMoney, type CurrencyKey } from '@/lib/organization/catalog';

type Product = { id: string; name: string; general: number | null };

/** Prix propres à chaque point de vente ; vide = prix général. */
export function PricesEditor({ sites, products, prices, currency }: { sites: { id: string; name: string }[]; products: Product[]; prices: Record<string, Record<string, number>>; currency: CurrencyKey }) {
  const router = useRouter();
  const [siteId, setSiteId] = useState(sites[0]?.id ?? '');
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  if (!sites.length || !products.length) return null;

  async function save(productId: string, value: string) {
    setMessage('');
    const response = await fetch('/api/sites/prices', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ siteId, productId, unitPrice: value === '' ? null : Number(value) }) });
    setMessage(response.ok ? 'Prix enregistré.' : 'Prix refusé.');
    if (response.ok) router.refresh();
  }

  return (
    <Card className='af-rise'>
      <CardHeader>
        <CardTitle>Prix par point de vente</CardTitle>
        <CardDescription>Laissez vide pour appliquer le prix général. La caisse applique automatiquement le prix du point de vente.</CardDescription>
      </CardHeader>
      <CardContent className='space-y-3'>
        <select className='border-input bg-background h-9 rounded-md border px-3 text-sm' value={siteId} onChange={(e) => { setSiteId(e.target.value); setDraft({}); }}>
          {sites.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <div className='divide-y rounded-lg border text-sm'>
          {products.map((p) => {
            const current = prices[siteId]?.[p.id];
            const key = `${siteId}:${p.id}`;
            return (
              <div key={p.id} className='flex flex-wrap items-center justify-between gap-2 px-3 py-2'>
                <span className='min-w-0 flex-1 truncate'>{p.name}</span>
                <span className='text-muted-foreground text-xs'>Général : {p.general !== null ? formatMoney(p.general, currency) : '—'}</span>
                <Input
                  type='number'
                  min='0'
                  step='any'
                  className='h-8 w-32'
                  placeholder='Prix général'
                  value={draft[key] ?? (current !== undefined ? String(current) : '')}
                  onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                  onBlur={(e) => {
                    const value = e.target.value;
                    if (value !== (current !== undefined ? String(current) : '')) void save(p.id, value);
                  }}
                />
              </div>
            );
          })}
        </div>
        {message ? <p className='text-sm text-emerald-600'>{message}</p> : null}
      </CardContent>
    </Card>
  );
}
