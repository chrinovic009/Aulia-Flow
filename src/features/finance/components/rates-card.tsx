'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { CURRENCIES, type CurrencyKey } from '@/lib/organization/catalog';

/** Taux de change du jour, utilisés à la caisse et pour les encaissements en devises. */
export function RatesCard({ base, rates, canEdit }: { base: CurrencyKey; rates: { currency: CurrencyKey; rate: number; validFrom: string }[]; canEdit: boolean }) {
  const router = useRouter();
  const others = (Object.keys(CURRENCIES) as CurrencyKey[]).filter((c) => c !== base);
  const [currency, setCurrency] = useState<CurrencyKey>(base === 'CDF' ? 'USD' : 'CDF');
  const [rate, setRate] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <Card className='af-rise'>
      <CardHeader>
        <CardTitle>Taux de change</CardTitle>
        <CardDescription>1 unité de devise = combien de {CURRENCIES[base].label.toLowerCase()} ({CURRENCIES[base].symbol}).</CardDescription>
      </CardHeader>
      <CardContent className='space-y-3 text-sm'>
        {rates.length ? (
          <div className='flex flex-wrap gap-2'>
            {rates.map((r) => (
              <span key={r.currency} className='bg-muted rounded-full px-3 py-1 tabular-nums'>
                1 {CURRENCIES[r.currency].symbol} = {new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 4 }).format(r.rate)} {CURRENCIES[base].symbol}
                <span className='text-muted-foreground'> · {new Intl.DateTimeFormat('fr-FR').format(new Date(r.validFrom))}</span>
              </span>
            ))}
          </div>
        ) : (
          <p className='text-muted-foreground'>Aucun taux saisi : les encaissements en devise sont désactivés.</p>
        )}
        {canEdit ? (
          <div className='flex flex-wrap items-center gap-2'>
            <span>1</span>
            <select className='border-input bg-background h-9 rounded-md border px-2' value={currency} onChange={(e) => setCurrency(e.target.value as CurrencyKey)}>
              {others.map((c) => (
                <option key={c} value={c}>
                  {CURRENCIES[c].symbol}
                </option>
              ))}
            </select>
            <span>=</span>
            <Input type='number' min='0' step='any' className='w-36' value={rate} onChange={(e) => setRate(e.target.value)} />
            <span>{CURRENCIES[base].symbol}</span>
            <Button
              size='sm'
              disabled={!(Number(rate) > 0)}
              onClick={async () => {
                const response = await fetch('/api/finance/rates', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ currency, rate: Number(rate) }) });
                const json = await response.json().catch(() => ({}));
                setMessage(response.ok ? { ok: true, text: 'Taux enregistré.' } : { ok: false, text: json.error ?? 'Taux refusé.' });
                if (response.ok) {
                  setRate('');
                  router.refresh();
                }
              }}
            >
              Mettre à jour
            </Button>
          </div>
        ) : null}
        {message ? <p className={message.ok ? 'text-emerald-600' : 'text-destructive'}>{message.text}</p> : null}
      </CardContent>
    </Card>
  );
}
