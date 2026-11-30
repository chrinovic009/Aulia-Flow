'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { roleLabel, type Vocabulary } from '@/lib/organization/catalog';
import { TENANT_ROLES } from '@/lib/registers/access';
import { FIELD_TYPES, REGISTER_ICONS, slugifyKey, type FieldDefinition, type FieldType } from '@/lib/registers/fields';

type RegisterRow = {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon: string;
  fields: FieldDefinition[];
  viewRoles: string[];
  editRoles: string[];
  active: boolean;
  entries: number;
};
type TemplateRow = { key: string; name: string; description: string; suggested: boolean; fieldCount: number };
type Draft = Omit<RegisterRow, 'id' | 'slug' | 'entries'> & { id?: string; optionsText: Record<number, string> };

const selectClass = 'border-input bg-background h-9 w-full rounded-md border px-3 text-sm';
const OTHER_ROLES = TENANT_ROLES.filter((role) => role !== 'DG');

const emptyDraft = (): Draft => ({
  name: '',
  description: '',
  icon: 'forms',
  fields: [{ key: 'nom', label: 'Nom', type: 'text', required: true }],
  viewRoles: [],
  editRoles: [],
  active: true,
  optionsText: {}
});

/** Atelier du DG : modèles prêts à l'emploi, registres sur mesure et droits par poste. */
export function RegisterBuilder({ registers, templates, vocabulary }: { registers: RegisterRow[]; templates: TemplateRow[]; vocabulary: Vocabulary }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const installed = new Set(registers.map((register) => register.name));

  async function call(url: string, method: string, body?: unknown) {
    const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(json.error ?? 'Opération refusée.');
    return json;
  }

  async function install(key: string) {
    setBusy(key);
    setError('');
    try {
      await call('/api/registers/types', 'POST', { templateKey: key });
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  }

  function edit(register: RegisterRow) {
    setError('');
    setDraft({
      ...register,
      optionsText: Object.fromEntries(register.fields.map((field, index) => [index, (field.options ?? []).join(', ')]))
    });
  }

  function patchField(index: number, patch: Partial<FieldDefinition>) {
    setDraft((current) => current && { ...current, fields: current.fields.map((field, i) => (i === index ? { ...field, ...patch } : field)) });
  }

  function moveField(index: number, delta: number) {
    setDraft((current) => {
      if (!current) return current;
      const fields = [...current.fields];
      const target = index + delta;
      if (target < 0 || target >= fields.length) return current;
      [fields[index], fields[target]] = [fields[target], fields[index]];
      return { ...current, fields };
    });
  }

  function toggleRole(list: 'viewRoles' | 'editRoles', role: string) {
    setDraft((current) => {
      if (!current) return current;
      const viewing = current.viewRoles.includes(role) || current.editRoles.includes(role);
      if (list === 'viewRoles' && viewing)
        return { ...current, viewRoles: current.viewRoles.filter((r) => r !== role), editRoles: current.editRoles.filter((r) => r !== role) };
      const has = current[list].includes(role);
      return { ...current, [list]: has ? current[list].filter((r) => r !== role) : [...current[list], role] };
    });
  }

  async function saveDraft() {
    if (!draft) return;
    const fields = draft.fields.map((field, index) => {
      const options = field.type === 'select' ? (draft.optionsText[index] ?? '').split(',').map((o) => o.trim()).filter(Boolean) : undefined;
      const cleaned: FieldDefinition = { key: field.key || slugifyKey(field.label), label: field.label.trim(), type: field.type, required: Boolean(field.required) };
      if (options?.length) cleaned.options = options;
      if (field.unit) cleaned.unit = field.unit;
      if (field.help) cleaned.help = field.help;
      return cleaned;
    });
    const body = { name: draft.name, description: draft.description, icon: draft.icon, fields, viewRoles: draft.viewRoles, editRoles: draft.editRoles, active: draft.active };
    setBusy('draft');
    setError('');
    try {
      if (draft.id) await call(`/api/registers/types/${draft.id}`, 'PATCH', body);
      else await call('/api/registers/types', 'POST', body);
      setDraft(null);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  }

  async function removeDraft() {
    if (!draft?.id || !window.confirm(`Supprimer le registre « ${draft.name} » ?`)) return;
    try {
      await call(`/api/registers/types/${draft.id}`, 'DELETE');
      setDraft(null);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className='w-full min-w-0 space-y-6'>
      <section className='space-y-3'>
        <div className='flex items-center justify-between gap-3'>
          <h2 className='text-lg font-semibold'>Vos registres</h2>
          <Button onClick={() => setDraft(emptyDraft())}>
            <Icons.add className='size-4' /> Registre sur mesure
          </Button>
        </div>
        {registers.length === 0 ? (
          <Card className='af-rise'>
            <CardContent className='text-muted-foreground py-8 text-center text-sm'>
              Aucun registre. Installez un modèle ci-dessous ou créez le vôtre : chaque entreprise décrit ses propres fiches.
            </CardContent>
          </Card>
        ) : (
          <div className='af-stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-3'>
            {registers.map((register) => (
              <button key={register.id} type='button' className='text-left' onClick={() => edit(register)}>
                <Card className={`af-metric h-full ${register.active ? '' : 'opacity-60'}`}>
                  <CardHeader>
                    <CardTitle className='flex items-center justify-between gap-2'>
                      <span className='truncate'>{register.name}</span>
                      {register.active ? null : <span className='text-muted-foreground text-xs font-normal'>Archivé</span>}
                    </CardTitle>
                    <CardDescription>
                      {register.fields.length} champs · {register.entries} fiche{register.entries > 1 ? 's' : ''}
                    </CardDescription>
                    <CardDescription className='text-xs'>
                      {register.editRoles.length || register.viewRoles.length
                        ? `Partagé avec : ${[...new Set([...register.editRoles, ...register.viewRoles])].map((role) => roleLabel(role, vocabulary)).join(', ')}`
                        : 'Visible uniquement par la direction'}
                    </CardDescription>
                  </CardHeader>
                </Card>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className='space-y-3'>
        <div>
          <h2 className='text-lg font-semibold'>Modèles prêts à l’emploi</h2>
          <p className='text-muted-foreground text-sm'>Installez en un geste, puis adaptez les champs à votre façon de travailler.</p>
        </div>
        <div className='af-stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-3'>
          {templates.map((template) => (
            <Card key={template.key} className='af-metric'>
              <CardHeader>
                <CardTitle className='flex items-center justify-between gap-2'>
                  <span>{template.name}</span>
                  {template.suggested ? <span className='af-shimmer-gold text-xs font-medium'>Pour votre secteur</span> : null}
                </CardTitle>
                <CardDescription>
                  {template.description} · {template.fieldCount} champs
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button variant='outline' size='sm' disabled={busy === template.key || installed.has(template.name)} onClick={() => install(template.key)}>
                  {installed.has(template.name) ? 'Déjà installé' : busy === template.key ? 'Installation…' : 'Installer'}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
      {error && !draft ? <p className='text-destructive text-sm'>{error}</p> : null}

      <Sheet open={draft !== null} onOpenChange={(next) => !next && setDraft(null)}>
        <SheetContent side='right' className='w-full overflow-y-auto sm:max-w-2xl'>
          <SheetHeader>
            <SheetTitle>{draft?.id ? `Modifier « ${draft.name} »` : 'Nouveau registre'}</SheetTitle>
            <SheetDescription>Les champs déjà remplis dans les fiches existantes sont conservés si vous renommez un champ sans changer son identifiant.</SheetDescription>
          </SheetHeader>
          {draft ? (
            <div className='grid gap-5 px-4'>
              <div className='grid gap-3 sm:grid-cols-[1fr_10rem]'>
                <div className='space-y-1.5'>
                  <Label htmlFor='register-name'>Nom du registre</Label>
                  <Input id='register-name' placeholder='Patients, Élèves, Chambres, Dossiers…' value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                </div>
                <div className='space-y-1.5'>
                  <Label htmlFor='register-icon'>Icône</Label>
                  <select id='register-icon' className={selectClass} value={draft.icon} onChange={(e) => setDraft({ ...draft, icon: e.target.value })}>
                    {Object.entries(REGISTER_ICONS).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className='space-y-1.5'>
                <Label htmlFor='register-description'>Description</Label>
                <Input id='register-description' value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
              </div>

              <div className='space-y-2'>
                <div className='flex items-center justify-between'>
                  <Label>Champs</Label>
                  <Button
                    variant='outline'
                    size='sm'
                    onClick={() => setDraft({ ...draft, fields: [...draft.fields, { key: '', label: '', type: 'text' }] })}
                    disabled={draft.fields.length >= 40}
                  >
                    <Icons.add className='size-4' /> Ajouter un champ
                  </Button>
                </div>
                {draft.fields.map((field, index) => (
                  <div key={index} className='bg-muted/30 grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_9rem_auto]'>
                    <Input
                      placeholder='Libellé (ex. Date de naissance)'
                      value={field.label}
                      onChange={(e) => patchField(index, { label: e.target.value, ...(draft.id && field.key ? {} : { key: slugifyKey(e.target.value) }) })}
                    />
                    <select className={selectClass} value={field.type} onChange={(e) => patchField(index, { type: e.target.value as FieldType })}>
                      {Object.entries(FIELD_TYPES).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <div className='flex items-center gap-1'>
                      <label className='flex items-center gap-1 text-xs whitespace-nowrap'>
                        <input type='checkbox' className='accent-primary' checked={Boolean(field.required)} onChange={(e) => patchField(index, { required: e.target.checked })} />
                        Obligatoire
                      </label>
                      <Button variant='ghost' size='icon' aria-label='Monter' onClick={() => moveField(index, -1)}>
                        <Icons.chevronUp className='size-4' />
                      </Button>
                      <Button variant='ghost' size='icon' aria-label='Descendre' onClick={() => moveField(index, 1)}>
                        <Icons.chevronDown className='size-4' />
                      </Button>
                      <Button
                        variant='ghost'
                        size='icon'
                        aria-label='Retirer'
                        disabled={draft.fields.length <= 1}
                        onClick={() => setDraft({ ...draft, fields: draft.fields.filter((_, i) => i !== index) })}
                      >
                        <Icons.trash className='size-4' />
                      </Button>
                    </div>
                    {field.type === 'select' ? (
                      <Input
                        className='sm:col-span-3'
                        placeholder='Choix séparés par des virgules (ex. Libre, Occupée, Hors service)'
                        value={draft.optionsText[index] ?? ''}
                        onChange={(e) => setDraft({ ...draft, optionsText: { ...draft.optionsText, [index]: e.target.value } })}
                      />
                    ) : null}
                    {field.type === 'number' ? (
                      <Input className='sm:col-span-3' placeholder='Unité (ex. kg, km, %)' value={field.unit ?? ''} onChange={(e) => patchField(index, { unit: e.target.value })} />
                    ) : null}
                  </div>
                ))}
              </div>

              <div className='space-y-2'>
                <Label>Accès par poste</Label>
                <p className='text-muted-foreground text-xs'>La direction générale voit et modifie toujours tout.</p>
                <div className='overflow-hidden rounded-lg border'>
                  <table className='w-full text-sm'>
                    <thead className='bg-muted/50 text-muted-foreground text-xs'>
                      <tr>
                        <th className='px-3 py-2 text-left font-medium'>Poste</th>
                        <th className='px-3 py-2 font-medium'>Consulter</th>
                        <th className='px-3 py-2 font-medium'>Remplir</th>
                      </tr>
                    </thead>
                    <tbody>
                      {OTHER_ROLES.map((role) => (
                        <tr key={role} className='border-t'>
                          <td className='px-3 py-2'>{roleLabel(role, vocabulary)}</td>
                          <td className='px-3 py-2 text-center'>
                            <input type='checkbox' className='accent-primary size-4' checked={draft.viewRoles.includes(role) || draft.editRoles.includes(role)} onChange={() => toggleRole('viewRoles', role)} />
                          </td>
                          <td className='px-3 py-2 text-center'>
                            <input type='checkbox' className='accent-primary size-4' checked={draft.editRoles.includes(role)} onChange={() => toggleRole('editRoles', role)} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {draft.id ? (
                <label className='flex items-center gap-2 text-sm'>
                  <input type='checkbox' className='accent-primary size-4' checked={!draft.active} onChange={(e) => setDraft({ ...draft, active: !e.target.checked })} />
                  Archiver ce registre (il disparaît des menus, ses fiches sont conservées)
                </label>
              ) : null}
              {error ? <p className='text-destructive text-sm'>{error}</p> : null}
            </div>
          ) : null}
          <SheetFooter className='flex-row justify-between gap-2'>
            {draft?.id ? (
              <Button variant='ghost' className='text-destructive' onClick={removeDraft}>
                <Icons.trash className='size-4' /> Supprimer
              </Button>
            ) : (
              <span />
            )}
            <Button onClick={saveDraft} disabled={busy === 'draft' || !draft?.name.trim()}>
              {busy === 'draft' ? 'Enregistrement…' : 'Enregistrer le registre'}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
