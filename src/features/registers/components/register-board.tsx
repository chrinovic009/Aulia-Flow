'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { CURRENCIES, formatMoney, type CurrencyKey } from '@/lib/organization/catalog';
import { formatFieldValue, validateEntry, type FieldDefinition } from '@/lib/registers/fields';
import { submitOrQueue } from '@/lib/offline/client';
import { RegisterFieldInput } from './register-field-input';

export type RegisterEntryRow = { id: string; title: string; data: Record<string, unknown>; createdAt: string; updatedAt: string; pending?: boolean };

type Props = {
  register: { id: string; slug: string; name: string; active: boolean; fields: FieldDefinition[] };
  currency: CurrencyKey;
  canEdit: boolean;
  initialEntries: RegisterEntryRow[];
};

/** Tableau (cartes sur mobile) des fiches d'un registre, avec recherche, saisie, modification et export. */
export function RegisterBoard({ register, currency, canEdit, initialEntries }: Props) {
  const router = useRouter();
  const [entries, setEntries] = useState(initialEntries);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<RegisterEntryRow | 'new' | null>(null);
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const money = (n: number) => formatMoney(n, currency);
  const columns = register.fields.slice(0, 5);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((entry) => JSON.stringify(entry.data).toLowerCase().includes(q) || entry.title.toLowerCase().includes(q));
  }, [entries, query]);

  function open(entry: RegisterEntryRow | 'new') {
    setEditing(entry);
    setValues(entry === 'new' ? {} : { ...entry.data });
    setErrors({});
    setMessage('');
  }

  async function save() {
    const local = validateEntry(register.fields, values);
    if (!local.success) return setErrors(local.errors);
    setBusy(true);
    setMessage('');
    try {
      if (editing === 'new') {
        const clientId = crypto.randomUUID();
        const result = await submitOrQueue({
          url: `/api/registers/${register.id}/entries`,
          method: 'POST',
          body: { data: local.data, clientId },
          label: `${register.name} : nouvelle fiche`
        });
        if (result.status === 'queued') {
          setEntries((rows) => [
            { id: clientId, title: 'Fiche en attente de synchronisation', data: local.data, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), pending: true },
            ...rows
          ]);
        } else if (result.ok) {
          const { entry } = result.json as { entry: RegisterEntryRow };
          setEntries((rows) => [entry, ...rows.filter((row) => row.id !== entry.id)]);
        } else return showServerError(result.json);
      } else if (editing) {
        const result = await submitOrQueue({ url: `/api/registers/entries/${editing.id}`, method: 'PATCH', body: { data: local.data }, label: `${register.name} : modification` });
        if (result.status === 'queued') {
          setEntries((rows) => rows.map((row) => (row.id === editing.id ? { ...row, data: local.data, pending: true } : row)));
        } else if (!result.ok) return showServerError(result.json);
        else {
          const { entry } = result.json as { entry: RegisterEntryRow };
          setEntries((rows) => rows.map((row) => (row.id === entry.id ? entry : row)));
        }
      }
      setEditing(null);
      router.refresh();
    } catch {
      setMessage('Connexion impossible. Réessayez dans un instant.');
    } finally {
      setBusy(false);
    }
  }

  function showServerError(json: unknown) {
    const body = json as { error?: string; fieldErrors?: Record<string, string> };
    setErrors(body.fieldErrors ?? {});
    setMessage(body.error ?? 'Enregistrement refusé.');
  }

  async function remove(entry: RegisterEntryRow) {
    if (!window.confirm(`Supprimer définitivement « ${entry.title} » ?`)) return;
    const result = await submitOrQueue({ url: `/api/registers/entries/${entry.id}`, method: 'DELETE', body: {}, label: `${register.name} : suppression` });
    if (result.status === 'queued' || result.ok) {
      setEntries((rows) => rows.filter((row) => row.id !== entry.id));
      setEditing(null);
    } else setMessage('Suppression refusée.');
  }

  return (
    <div className='w-full min-w-0 space-y-4'>
      <div className='af-rise flex flex-col gap-2 sm:flex-row sm:items-center'>
        <div className='relative flex-1'>
          <Icons.search className='text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2' />
          <Input className='pl-9' placeholder='Rechercher une fiche…' value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className='flex gap-2'>
          <a className='border-input hover:bg-accent inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm' href={`/api/registers/${register.id}/entries?format=csv`}>
            <Icons.upload className='size-4' /> Exporter
          </a>
          {canEdit && register.active ? (
            <Button onClick={() => open('new')} className='flex-1 sm:flex-none'>
              <Icons.add className='size-4' /> Nouvelle fiche
            </Button>
          ) : null}
        </div>
      </div>

      <p className='text-muted-foreground text-sm'>
        {filtered.length} fiche{filtered.length > 1 ? 's' : ''}
        {query ? ` sur ${entries.length}` : ''}
        {canEdit ? '' : ' · consultation seule'}
      </p>

      {filtered.length === 0 ? (
        <Card className='af-rise'>
          <CardContent className='text-muted-foreground py-10 text-center text-sm'>
            {query ? 'Aucune fiche ne correspond à cette recherche.' : 'Aucune fiche pour le moment.'}
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Mobile : cartes */}
          <div className='af-stagger grid gap-2 md:hidden'>
            {filtered.map((entry) => (
              <button key={entry.id} type='button' className='text-left' onClick={() => canEdit && !entry.pending && open(entry)}>
                <Card className='af-metric'>
                  <CardContent className='space-y-1 py-3'>
                    <div className='flex items-center justify-between gap-2'>
                      <span className='truncate font-medium'>{entry.title}</span>
                      {entry.pending ? <span className='text-xs text-amber-600'>En attente</span> : null}
                    </div>
                    {columns.slice(1, 4).map((field) => (
                      <div key={field.key} className='text-muted-foreground flex justify-between gap-3 text-xs'>
                        <span>{field.label}</span>
                        <span className='text-foreground truncate'>{formatFieldValue(field, entry.data[field.key], money)}</span>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </button>
            ))}
          </div>
          {/* Écran large : tableau */}
          <Card className='af-rise hidden overflow-hidden p-0 md:block'>
            <div className='overflow-x-auto'>
              <table className='w-full text-sm'>
                <thead className='bg-muted/50 text-muted-foreground text-left text-xs uppercase'>
                  <tr>
                    {columns.map((field) => (
                      <th key={field.key} className='px-4 py-3 font-medium whitespace-nowrap'>
                        {field.label}
                      </th>
                    ))}
                    <th className='px-4 py-3 font-medium'>Créée le</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((entry) => (
                    <tr
                      key={entry.id}
                      className={`border-t transition-colors ${canEdit && !entry.pending ? 'hover:bg-muted/40 cursor-pointer' : ''}`}
                      onClick={() => canEdit && !entry.pending && open(entry)}
                    >
                      {columns.map((field) => (
                        <td key={field.key} className='max-w-56 truncate px-4 py-2.5'>
                          {formatFieldValue(field, entry.data[field.key], money)}
                        </td>
                      ))}
                      <td className='text-muted-foreground px-4 py-2.5 whitespace-nowrap'>
                        {entry.pending ? 'En attente de réseau' : new Intl.DateTimeFormat('fr-FR').format(new Date(entry.createdAt))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      <Sheet open={editing !== null} onOpenChange={(next) => !next && setEditing(null)}>
        <SheetContent side='right' className='w-full overflow-y-auto sm:max-w-lg'>
          <SheetHeader>
            <SheetTitle>{editing === 'new' ? `Nouvelle fiche · ${register.name}` : editing ? editing.title : ''}</SheetTitle>
            <SheetDescription>Les champs marqués * sont obligatoires.</SheetDescription>
          </SheetHeader>
          <div className='grid gap-4 px-4'>
            {register.fields.map((field) => (
              <RegisterFieldInput
                key={field.key}
                field={field}
                value={values[field.key]}
                error={errors[field.key]}
                currencySymbol={CURRENCIES[currency].symbol}
                onChange={(value) => setValues((current) => ({ ...current, [field.key]: value }))}
              />
            ))}
            {message ? <p className='text-destructive text-sm'>{message}</p> : null}
          </div>
          <SheetFooter className='flex-row justify-between gap-2'>
            {editing && editing !== 'new' ? (
              <Button variant='ghost' className='text-destructive' onClick={() => remove(editing)}>
                <Icons.trash className='size-4' /> Supprimer
              </Button>
            ) : (
              <span />
            )}
            <Button onClick={save} disabled={busy}>
              {busy ? 'Enregistrement…' : 'Enregistrer'}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
