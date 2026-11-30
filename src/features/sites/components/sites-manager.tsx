'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { formatMoney, type CurrencyKey } from '@/lib/organization/catalog';
import { SITE_KINDS, type SiteKindKey } from '@/lib/sites/schemas';

type SiteRow = { id: string; name: string; code: string; kind: SiteKindKey; city: string; address: string; phone: string; active: boolean; users: number; employees: number; todaySales: number; todayTickets: number };
type UserRow = { id: string; name: string; role: string; siteId: string | null; isDg: boolean };
type Choice = { value: string; label: string };

const selectClass = 'border-input bg-background h-9 w-full rounded-md border px-3 text-sm';
const empty = (): Omit<SiteRow, 'id' | 'users' | 'employees' | 'todaySales' | 'todayTickets'> => ({ name: '', code: '', kind: 'POINT_OF_SALE', city: '', address: '', phone: '', active: true });

async function send(url: string, method: string, body: unknown) {
  const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(json.error ?? 'Opération refusée.');
  return json;
}

export function SitesManager({ sites, users, items, currency, inventory }: { sites: SiteRow[]; users: UserRow[]; items: Choice[]; currency: CurrencyKey; inventory: boolean }) {
  const router = useRouter();
  const [draft, setDraft] = useState<(ReturnType<typeof empty> & { id?: string }) | null>(null);
  const [transfer, setTransfer] = useState({ fromSiteId: '', toSiteId: '', item: '', quantity: '', note: '' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const activeSites = sites.filter((site) => site.active);

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
      setNotice(success);
      router.refresh();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveDraft() {
    if (!draft) return;
    const { id, ...body } = draft;
    const ok = await run(() => (id ? send(`/api/sites/${id}`, 'PATCH', body) : send('/api/sites', 'POST', body)), id ? 'Site modifié.' : 'Site créé.');
    if (ok) setDraft(null);
  }

  return (
    <div className='w-full min-w-0 space-y-6'>
      <section className='space-y-3'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <h2 className='text-lg font-semibold'>Vos sites</h2>
          <Button onClick={() => setDraft(empty())}>
            <Icons.add className='size-4' /> Nouveau site
          </Button>
        </div>
        {sites.length === 0 ? (
          <Card>
            <CardContent className='text-muted-foreground py-8 text-center text-sm'>
              Aucun site : toute l’entreprise fonctionne comme un seul lieu. Ajoutez vos usines, dépôts et points de vente pour suivre chacun séparément.
            </CardContent>
          </Card>
        ) : (
          <div className='af-stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-3'>
            {sites.map((site) => (
              <button key={site.id} type='button' className='text-left' onClick={() => setDraft({ ...site })}>
                <Card className={`af-metric h-full ${site.active ? '' : 'opacity-60'}`}>
                  <CardHeader>
                    <CardDescription>{SITE_KINDS[site.kind]}{site.city ? ` · ${site.city}` : ''}</CardDescription>
                    <CardTitle className='flex items-center justify-between gap-2'>
                      <span className='truncate'>{site.name}</span>
                      {site.active ? null : <span className='text-muted-foreground text-xs font-normal'>Fermé</span>}
                    </CardTitle>
                    <CardDescription className='text-xs'>
                      {site.users} compte{site.users > 1 ? 's' : ''} · {site.employees} employé{site.employees > 1 ? 's' : ''}
                      {site.todayTickets ? ` · aujourd’hui ${formatMoney(site.todaySales, currency)} (${site.todayTickets} ventes)` : ''}
                    </CardDescription>
                  </CardHeader>
                </Card>
              </button>
            ))}
          </div>
        )}
      </section>

      {sites.length ? (
        <section className='space-y-3'>
          <div>
            <h2 className='text-lg font-semibold'>Rattachement des comptes</h2>
            <p className='text-muted-foreground text-sm'>Un compte rattaché à un site ne voit et n’enregistre que les opérations de ce site. Sans site, il voit toute l’entreprise.</p>
          </div>
          <Card className='overflow-hidden p-0'>
            <div className='overflow-x-auto'>
              <table className='w-full text-sm'>
                <thead className='bg-muted/50 text-muted-foreground text-left text-xs uppercase'>
                  <tr>
                    <th className='px-4 py-2 font-medium'>Compte</th>
                    <th className='px-4 py-2 font-medium'>Poste</th>
                    <th className='px-4 py-2 font-medium'>Site</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id} className='border-t'>
                      <td className='px-4 py-2'>{u.name}</td>
                      <td className='text-muted-foreground px-4 py-2'>{u.role}</td>
                      <td className='px-4 py-1.5'>
                        <select
                          className={selectClass}
                          value={u.siteId ?? ''}
                          disabled={busy || u.isDg}
                          onChange={(e) => run(() => send(`/api/admin/users/${u.id}`, 'PATCH', { siteId: e.target.value || null }), `${u.name} : rattachement mis à jour.`)}
                        >
                          <option value=''>Toute l’entreprise</option>
                          {activeSites.map((site) => (
                            <option key={site.id} value={site.id}>
                              {site.name}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </section>
      ) : null}

      {inventory && activeSites.length >= 1 ? (
        <section className='space-y-3'>
          <h2 className='text-lg font-semibold'>Transfert de stock entre sites</h2>
          <Card>
            <CardContent className='grid gap-3 pt-6 sm:grid-cols-2 xl:grid-cols-5'>
              {(['fromSiteId', 'toSiteId'] as const).map((key) => (
                <div key={key} className='space-y-1.5'>
                  <Label>{key === 'fromSiteId' ? 'Depuis' : 'Vers'}</Label>
                  <select className={selectClass} value={transfer[key]} onChange={(e) => setTransfer({ ...transfer, [key]: e.target.value })}>
                    <option value=''>Choisir…</option>
                    <option value='__central'>Stock central (non affecté)</option>
                    {activeSites.map((site) => (
                      <option key={site.id} value={site.id}>
                        {site.name}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
              <div className='space-y-1.5 xl:col-span-2'>
                <Label>Article</Label>
                <select className={selectClass} value={transfer.item} onChange={(e) => setTransfer({ ...transfer, item: e.target.value })}>
                  <option value=''>Choisir…</option>
                  {items.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className='space-y-1.5'>
                <Label>Quantité</Label>
                <Input type='number' inputMode='decimal' min='0' step='any' value={transfer.quantity} onChange={(e) => setTransfer({ ...transfer, quantity: e.target.value })} />
              </div>
              <div className='flex items-end sm:col-span-2 xl:col-span-5'>
                <Button
                  disabled={busy}
                  onClick={async () => {
                    const ok = await run(
                      () =>
                        send('/api/sites/transfers', 'POST', {
                          fromSiteId: transfer.fromSiteId,
                          toSiteId: transfer.toSiteId,
                          quantity: Number(transfer.quantity),
                          ...(transfer.item.startsWith('p:') ? { productId: transfer.item.slice(2) } : { materialId: transfer.item.slice(2) })
                        }),
                      'Transfert enregistré.'
                    );
                    if (ok) setTransfer({ fromSiteId: '', toSiteId: '', item: '', quantity: '', note: '' });
                  }}
                >
                  Transférer
                </Button>
              </div>
            </CardContent>
          </Card>
        </section>
      ) : null}

      {error && !draft ? <p className='text-destructive text-sm'>{error}</p> : null}
      {notice ? <p className='text-sm text-emerald-600'>{notice}</p> : null}

      <Sheet open={draft !== null} onOpenChange={(next) => !next && setDraft(null)}>
        <SheetContent side='right' className='w-full overflow-y-auto sm:max-w-lg'>
          <SheetHeader>
            <SheetTitle>{draft?.id ? `Modifier « ${draft.name} »` : 'Nouveau site'}</SheetTitle>
            <SheetDescription>Usine, dépôt, point de vente, agence, chantier…</SheetDescription>
          </SheetHeader>
          {draft ? (
            <div className='grid gap-3 px-4'>
              <div className='space-y-1.5'>
                <Label htmlFor='site-name'>Nom</Label>
                <Input id='site-name' value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder='Boutique centre-ville' />
              </div>
              <div className='space-y-1.5'>
                <Label htmlFor='site-kind'>Type</Label>
                <select id='site-kind' className={selectClass} value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as SiteKindKey })}>
                  {Object.entries(SITE_KINDS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              {(
                [
                  ['code', 'Code (facultatif)'],
                  ['city', 'Ville'],
                  ['address', 'Adresse'],
                  ['phone', 'Téléphone']
                ] as const
              ).map(([key, label]) => (
                <div key={key} className='space-y-1.5'>
                  <Label htmlFor={`site-${key}`}>{label}</Label>
                  <Input id={`site-${key}`} value={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} />
                </div>
              ))}
              {draft.id ? (
                <label className='flex items-center gap-2 text-sm'>
                  <input type='checkbox' className='accent-primary size-4' checked={!draft.active} onChange={(e) => setDraft({ ...draft, active: !e.target.checked })} />
                  Site fermé (ses opérations sont conservées)
                </label>
              ) : null}
              {error ? <p className='text-destructive text-sm'>{error}</p> : null}
            </div>
          ) : null}
          <SheetFooter>
            <Button onClick={saveDraft} disabled={busy || !draft?.name.trim()}>
              {busy ? 'Enregistrement…' : 'Enregistrer'}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
