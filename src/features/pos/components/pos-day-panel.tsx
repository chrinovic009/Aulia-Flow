'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatMoney, type CurrencyKey } from '@/lib/organization/catalog';

type Ticket = { id: string; no: string; total: number; at: string; siteId: string | null; refunded: boolean; isRefund: boolean };
type Summary = { byMode: Record<string, number>; tickets: number; refunds: number; total: number; expectedCash: number };
type Closing = { id: string; countedCash: string | number; difference: string | number; total: string | number } | null;

const MODES: Record<string, string> = { CASH: 'Espèces', MPESA: 'M-Pesa', ORANGE_MONEY: 'Orange Money', AIRTEL_MONEY: 'Airtel Money', BANK_TRANSFER: 'Carte / virement' };

/** Ventes du jour, annulation de ticket et clôture de caisse (rapport Z). */
export function PosDayPanel({ currency, tickets, siteId, canRefund, canClose }: { currency: CurrencyKey; tickets: Ticket[]; siteId: string; canRefund: boolean; canClose: boolean }) {
  const router = useRouter();
  const money = (n: number) => formatMoney(n, currency);
  const today = new Date().toISOString().slice(0, 10);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [closing, setClosing] = useState<Closing>(null);
  const [counted, setCounted] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const shown = tickets.filter((t) => (t.siteId ?? '') === siteId);

  useEffect(() => {
    if (!canClose) return;
    const params = new URLSearchParams({ date: today, ...(siteId ? { siteId } : {}) });
    fetch(`/api/pos/closing?${params}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!json) return;
        setSummary(json.summary);
        setClosing(json.closing);
      })
      .catch(() => undefined);
  }, [canClose, siteId, today, tickets.length]);

  async function post(url: string, body: unknown, success: string) {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(json.error ?? 'Opération refusée.');
      setMessage({ ok: true, text: success });
      router.refresh();
      return json;
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function refund(ticket: Ticket) {
    const reason = window.prompt(`Motif de l’annulation du ticket ${ticket.no} (${money(ticket.total)}) :`);
    if (!reason) return;
    const restock = window.confirm('Remettre les articles en stock ? (Annuler = marchandise perdue ou abîmée)');
    await post(`/api/pos/sales/${ticket.id}/refund`, { reason, restock }, `Ticket ${ticket.no} annulé : rendez ${money(ticket.total)} au client.`);
  }

  async function close() {
    if (counted === '') return setMessage({ ok: false, text: 'Saisissez les espèces comptées dans la caisse.' });
    const json = await post('/api/pos/closing', { date: today, countedCash: Number(counted), ...(siteId ? { siteId } : {}) }, 'Caisse clôturée.');
    if (json?.closing) {
      setClosing(json.closing);
      window.open(`/print/pos-closing/${json.closing.id}`, '_blank', 'noopener');
    }
  }

  const difference = summary && counted !== '' ? Math.round((Number(counted) - summary.expectedCash) * 100) / 100 : null;

  return (
    <Card>
      <CardContent className='space-y-3 py-3 text-sm'>
        <div className='font-medium'>Ventes du jour · {money(shown.reduce((s, t) => s + t.total, 0))}</div>
        <div className='max-h-64 space-y-0.5 overflow-y-auto'>
          {shown.length === 0 ? <p className='text-muted-foreground'>Aucune vente aujourd’hui.</p> : null}
          {shown.map((t) => (
            <div key={t.id} className='hover:bg-muted flex items-center justify-between gap-2 rounded px-1 py-0.5'>
              <a href={`/print/receipt/${t.id}`} target='_blank' rel='noopener' className={`min-w-0 flex-1 truncate ${t.refunded ? 'line-through opacity-60' : ''}`}>
                <span className='text-muted-foreground'>{new Intl.DateTimeFormat('fr-FR', { timeStyle: 'short' }).format(new Date(t.at))} · </span>
                {t.isRefund ? 'Avoir ' : ''}
                {t.no}
              </a>
              <span className='tabular-nums'>{money(t.total)}</span>
              {canRefund && !closing && !t.refunded && !t.isRefund ? (
                <button type='button' className='text-destructive text-xs underline' disabled={busy} onClick={() => refund(t)}>
                  Annuler
                </button>
              ) : null}
            </div>
          ))}
        </div>

        {canClose ? (
          <div className='space-y-2 border-t pt-3'>
            <div className='font-medium'>Clôture de caisse</div>
            {closing ? (
              <p className='text-muted-foreground'>
                Caisse clôturée : comptée {money(Number(closing.countedCash))}, écart {money(Number(closing.difference))}.{' '}
                <a className='text-primary underline' href={`/print/pos-closing/${closing.id}`} target='_blank' rel='noopener'>
                  Rapport Z
                </a>
              </p>
            ) : summary ? (
              <>
                {Object.entries(summary.byMode).map(([mode, amount]) => (
                  <div key={mode} className='flex justify-between'>
                    <span>{MODES[mode] ?? mode}</span>
                    <span className='tabular-nums'>{money(amount)}</span>
                  </div>
                ))}
                <div className='flex justify-between font-medium'>
                  <span>Espèces attendues</span>
                  <span className='tabular-nums'>{money(summary.expectedCash)}</span>
                </div>
                <div className='flex items-center gap-2'>
                  <Input type='number' inputMode='decimal' min='0' step='any' placeholder='Espèces comptées' value={counted} onChange={(e) => setCounted(e.target.value)} />
                  <Button variant='outline' disabled={busy} onClick={close}>
                    Clôturer
                  </Button>
                </div>
                {difference !== null && difference !== 0 ? (
                  <p className={difference < 0 ? 'text-destructive' : 'text-amber-600'}>{difference < 0 ? `Manquant de ${money(-difference)}` : `Excédent de ${money(difference)}`}</p>
                ) : null}
              </>
            ) : (
              <p className='text-muted-foreground'>Chargement du récapitulatif…</p>
            )}
          </div>
        ) : null}
        {message ? <p className={message.ok ? 'text-emerald-600' : 'text-destructive'}>{message.text}</p> : null}
      </CardContent>
    </Card>
  );
}
