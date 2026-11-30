'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import type { AssignablePage } from '@/config/workspaces';
import { ACTIONS, type ActionKey } from '@/config/actions';

type RoleRow = { id: string; name: string; description: string; pages: string[]; restrictActions: boolean; actions: string[]; users: number };
type UserRow = { id: string; name: string; base: string; customRoleId: string | null };

const selectClass = 'border-input bg-background h-9 w-full rounded-md border px-3 text-sm';

async function send(url: string, method: string, body?: unknown) {
  const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(json.error ?? 'Opération refusée.');
  return json;
}

export function RolesManager({ pages, roles, users }: { pages: AssignablePage[]; roles: RoleRow[]; users: UserRow[] }) {
  const router = useRouter();
  const [draft, setDraft] = useState<{ id?: string; name: string; description: string; pages: string[]; restrictActions: boolean; actions: string[] } | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const groups = useMemo(() => {
    const map = new Map<string, AssignablePage[]>();
    for (const page of pages) map.set(page.group, [...(map.get(page.group) ?? []), page]);
    return [...map.entries()];
  }, [pages]);
  const titleOf = (url: string) => pages.find((page) => page.url === url)?.title ?? url;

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

  function toggle(url: string) {
    setDraft((current) => current && { ...current, pages: current.pages.includes(url) ? current.pages.filter((p) => p !== url) : [...current.pages, url] });
  }

  return (
    <div className='w-full min-w-0 space-y-6'>
      <section className='space-y-3'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <h2 className='text-lg font-semibold'>Rôles de l’entreprise</h2>
          <Button onClick={() => { setError(''); setDraft({ name: '', description: '', pages: [], restrictActions: false, actions: [] }); }}>
            <Icons.add className='size-4' /> Nouveau rôle
          </Button>
        </div>
        {roles.length === 0 ? (
          <Card>
            <CardContent className='text-muted-foreground py-8 text-center text-sm'>
              Aucun rôle personnalisé : chacun garde les pages de son rôle de base. Créez par exemple « Caissier » (caisse seulement) ou « Comptable » (comptabilité et dépenses).
            </CardContent>
          </Card>
        ) : (
          <div className='af-stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-3'>
            {roles.map((role) => (
              <button key={role.id} type='button' className='text-left' onClick={() => { setError(''); setDraft({ id: role.id, name: role.name, description: role.description, pages: role.pages, restrictActions: role.restrictActions, actions: role.actions }); }}>
                <Card className='af-metric h-full'>
                  <CardHeader>
                    <CardTitle>{role.name}</CardTitle>
                    <CardDescription>{role.description || `${role.pages.length} page${role.pages.length > 1 ? 's' : ''}`} · {role.users} compte{role.users > 1 ? 's' : ''}</CardDescription>
                    <CardDescription className='text-xs'>{role.pages.slice(0, 4).map(titleOf).join(' · ')}{role.pages.length > 4 ? '…' : ''}</CardDescription>
                  </CardHeader>
                </Card>
              </button>
            ))}
          </div>
        )}
      </section>

      {roles.length ? (
        <section className='space-y-3'>
          <div>
            <h2 className='text-lg font-semibold'>Attribution</h2>
            <p className='text-muted-foreground text-sm'>Un compte qui reçoit un rôle personnalisé n’accède plus qu’aux pages de ce rôle.</p>
          </div>
          <Card className='overflow-hidden p-0'>
            <div className='overflow-x-auto'>
              <table className='w-full text-sm'>
                <thead className='bg-muted/50 text-muted-foreground text-left text-xs uppercase'>
                  <tr>
                    <th className='px-4 py-2 font-medium'>Compte</th>
                    <th className='px-4 py-2 font-medium'>Rôle de base</th>
                    <th className='px-4 py-2 font-medium'>Rôle personnalisé</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id} className='border-t'>
                      <td className='px-4 py-2'>{u.name}</td>
                      <td className='text-muted-foreground px-4 py-2'>{u.base}</td>
                      <td className='px-4 py-1.5'>
                        <select
                          className={selectClass}
                          value={u.customRoleId ?? ''}
                          disabled={busy}
                          onChange={(e) => run(() => send(`/api/admin/users/${u.id}`, 'PATCH', { customRoleId: e.target.value || null }), `${u.name} : rôle mis à jour.`)}
                        >
                          <option value=''>Rôle de base</option>
                          {roles.map((role) => (
                            <option key={role.id} value={role.id}>
                              {role.name}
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
      {error && !draft ? <p className='text-destructive text-sm'>{error}</p> : null}
      {notice ? <p className='text-sm text-emerald-600'>{notice}</p> : null}

      <Sheet open={draft !== null} onOpenChange={(next) => !next && setDraft(null)}>
        <SheetContent side='right' className='w-full overflow-y-auto sm:max-w-xl'>
          <SheetHeader>
            <SheetTitle>{draft?.id ? `Modifier « ${draft.name} »` : 'Nouveau rôle'}</SheetTitle>
            <SheetDescription>Cochez les pages accessibles. La gestion des comptes et les paramètres restent réservés au DG.</SheetDescription>
          </SheetHeader>
          {draft ? (
            <div className='grid gap-4 px-4'>
              <div className='space-y-1.5'>
                <Label htmlFor='role-name'>Nom du rôle</Label>
                <Input id='role-name' placeholder='Caissier, Pharmacien, Comptable…' value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              </div>
              <div className='space-y-1.5'>
                <Label htmlFor='role-description'>Description</Label>
                <Input id='role-description' value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
              </div>
              {groups.map(([group, items]) => (
                <fieldset key={group} className='rounded-lg border p-3'>
                  <legend className='px-1 text-sm font-medium'>{group}</legend>
                  <div className='grid gap-2 sm:grid-cols-2'>
                    {items.map((page) => (
                      <label key={page.url} className='flex items-center gap-2 text-sm'>
                        <input type='checkbox' className='accent-primary size-4' checked={draft.pages.includes(page.url)} onChange={() => toggle(page.url)} />
                        {page.title}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
              <fieldset className='rounded-lg border p-3'>
                <legend className='px-1 text-sm font-medium'>Actions sensibles</legend>
                <label className='mb-2 flex items-center gap-2 text-sm'>
                  <input type='checkbox' className='accent-primary size-4' checked={draft.restrictActions} onChange={(e) => setDraft({ ...draft, restrictActions: e.target.checked })} />
                  Limiter aux actions cochées (sinon toutes les actions des pages choisies)
                </label>
                {draft.restrictActions ? (
                  <div className='grid gap-2 sm:grid-cols-2'>
                    {(Object.entries(ACTIONS) as [ActionKey, { group: string; label: string }][]).map(([key, action]) => (
                      <label key={key} className='flex items-center gap-2 text-sm'>
                        <input
                          type='checkbox'
                          className='accent-primary size-4'
                          checked={draft.actions.includes(key)}
                          onChange={() => setDraft({ ...draft, actions: draft.actions.includes(key) ? draft.actions.filter((a) => a !== key) : [...draft.actions, key] })}
                        />
                        <span>
                          <span className='text-muted-foreground'>{action.group} · </span>
                          {action.label}
                        </span>
                      </label>
                    ))}
                  </div>
                ) : null}
              </fieldset>
              {error ? <p className='text-destructive text-sm'>{error}</p> : null}
            </div>
          ) : null}
          <SheetFooter className='flex-row justify-between gap-2'>
            {draft?.id ? (
              <Button
                variant='ghost'
                className='text-destructive'
                disabled={busy}
                onClick={async () => {
                  if (!window.confirm('Supprimer ce rôle ? Les comptes concernés reprennent leur rôle de base.')) return;
                  if (await run(() => send(`/api/admin/roles/${draft.id}`, 'DELETE'), 'Rôle supprimé.')) setDraft(null);
                }}
              >
                Supprimer
              </Button>
            ) : (
              <span />
            )}
            <Button
              disabled={busy || !draft?.name.trim() || !draft?.pages.length}
              onClick={async () => {
                if (!draft) return;
                const body = { name: draft.name, description: draft.description, pages: draft.pages, restrictActions: draft.restrictActions, actions: draft.actions };
                if (await run(() => (draft.id ? send(`/api/admin/roles/${draft.id}`, 'PATCH', body) : send('/api/admin/roles', 'POST', body)), 'Rôle enregistré.')) setDraft(null);
              }}
            >
              Enregistrer ({draft?.pages.length ?? 0} pages)
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
