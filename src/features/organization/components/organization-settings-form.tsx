'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  CURRENCIES,
  MODULE_KEYS,
  MODULES,
  normalizeModules,
  resolveVocabulary,
  SECTOR_KEYS,
  SECTORS,
  SIZE_LABELS,
  VOCABULARY_KEYS,
  VOCABULARY_LABELS,
  type CurrencyKey,
  type ModuleKey,
  type SectorKey,
  type SizeKey
} from '@/lib/organization/catalog';

export type OrganizationSettingsValues = {
  name: string;
  sector: SectorKey;
  size: SizeKey;
  modules: ModuleKey[];
  baseCurrency: CurrencyKey;
  city: string;
  vocabulary: Record<string, string>;
};

const selectClass = 'border-input bg-background h-9 w-full rounded-md border px-3 text-sm';

/**
 * Paramètres d'une entreprise : secteur, taille, modules, devise et vocabulaire.
 * Utilisé par le DG (son entreprise) et par la plateforme AULIA (toutes les entreprises).
 */
export function OrganizationSettingsForm({
  initial,
  endpoint,
  method = 'PATCH',
  submitLabel = 'Enregistrer les paramètres',
  extraFields,
  onSaved
}: {
  initial: OrganizationSettingsValues;
  endpoint: string;
  method?: 'PATCH' | 'POST';
  submitLabel?: string;
  extraFields?: React.ReactNode;
  onSaved?: (result: unknown) => void;
}) {
  const router = useRouter();
  const [values, setValues] = useState<OrganizationSettingsValues>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const effectiveModules = useMemo(() => normalizeModules(values.modules), [values.modules]);
  const preview = useMemo(() => resolveVocabulary(values.sector, values.vocabulary), [values.sector, values.vocabulary]);
  const sectorDefaults = useMemo(() => resolveVocabulary(values.sector, {}), [values.sector]);

  function chooseSector(sector: SectorKey) {
    // Changer de secteur propose ses modules par défaut ; le vocabulaire personnalisé est conservé.
    setValues((current) => ({ ...current, sector, modules: [...SECTORS[sector].modules] }));
  }

  function toggleModule(key: ModuleKey, enabled: boolean) {
    setValues((current) => ({
      ...current,
      modules: enabled ? [...new Set([...current.modules, key])] : current.modules.filter((item) => item !== key)
    }));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const extra = Object.fromEntries(new FormData(event.currentTarget).entries());
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...extra, ...values, modules: effectiveModules })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : 'Enregistrement impossible.');
      setMessage('Paramètres enregistrés.');
      onSaved?.(result);
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Enregistrement impossible.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className='space-y-4'>
      {extraFields}
      <Card>
        <CardHeader>
          <CardTitle>Identité et activité</CardTitle>
          <CardDescription>Le secteur propose des modules et un vocabulaire ; tout reste modifiable.</CardDescription>
        </CardHeader>
        <CardContent className='grid gap-4 sm:grid-cols-2 xl:grid-cols-4'>
          <div className='space-y-2'>
            <Label htmlFor='org-name'>Nom de l’entreprise</Label>
            <Input id='org-name' required minLength={2} maxLength={120} value={values.name} onChange={(e) => setValues({ ...values, name: e.target.value })} />
          </div>
          <div className='space-y-2'>
            <Label htmlFor='org-sector'>Secteur</Label>
            <select id='org-sector' className={selectClass} value={values.sector} onChange={(e) => chooseSector(e.target.value as SectorKey)}>
              {SECTOR_KEYS.map((key) => (
                <option key={key} value={key}>{SECTORS[key].label}</option>
              ))}
            </select>
            <p className='text-muted-foreground text-xs'>{SECTORS[values.sector].description}</p>
          </div>
          <div className='space-y-2'>
            <Label htmlFor='org-size'>Taille</Label>
            <select id='org-size' className={selectClass} value={values.size} onChange={(e) => setValues({ ...values, size: e.target.value as SizeKey })}>
              {(Object.keys(SIZE_LABELS) as SizeKey[]).map((key) => (
                <option key={key} value={key}>{SIZE_LABELS[key]}</option>
              ))}
            </select>
          </div>
          <div className='space-y-2'>
            <Label htmlFor='org-currency'>Devise de référence</Label>
            <select id='org-currency' className={selectClass} value={values.baseCurrency} onChange={(e) => setValues({ ...values, baseCurrency: e.target.value as CurrencyKey })}>
              {(Object.keys(CURRENCIES) as CurrencyKey[]).map((key) => (
                <option key={key} value={key}>{`${CURRENCIES[key].label} (${CURRENCIES[key].symbol})`}</option>
              ))}
            </select>
            <p className='text-muted-foreground text-xs'>Les montants déjà saisis ne sont pas convertis.</p>
          </div>
          <div className='space-y-2'>
            <Label htmlFor='org-city'>Ville</Label>
            <Input id='org-city' maxLength={120} value={values.city} onChange={(e) => setValues({ ...values, city: e.target.value })} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Modules</CardTitle>
          <CardDescription>Seuls les modules activés apparaissent dans les menus. Les modules requis s’ajoutent automatiquement.</CardDescription>
        </CardHeader>
        <CardContent className='grid gap-3 sm:grid-cols-2 xl:grid-cols-3'>
          {MODULE_KEYS.map((key) => {
            const implied = effectiveModules.includes(key) && !values.modules.includes(key);
            return (
              <label key={key} className='flex items-start gap-3 rounded-md border p-3 text-sm'>
                <input
                  type='checkbox'
                  className='mt-1'
                  checked={effectiveModules.includes(key)}
                  disabled={implied}
                  onChange={(e) => toggleModule(key, e.target.checked)}
                />
                <span>
                  <span className='font-medium'>{MODULES[key].label}</span>
                  <span className='text-muted-foreground block'>{MODULES[key].description}</span>
                  {implied && <span className='text-muted-foreground block text-xs'>Requis par un autre module activé.</span>}
                </span>
              </label>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Vocabulaire</CardTitle>
          <CardDescription>Laissez vide pour garder le terme du secteur (indiqué en grisé).</CardDescription>
        </CardHeader>
        <CardContent className='grid gap-4 sm:grid-cols-2 xl:grid-cols-3'>
          {VOCABULARY_KEYS.map((key) => (
            <div key={key} className='space-y-2'>
              <Label htmlFor={`vocabulary-${key}`}>{VOCABULARY_LABELS[key]}</Label>
              <Input
                id={`vocabulary-${key}`}
                maxLength={80}
                placeholder={sectorDefaults[key]}
                value={values.vocabulary[key] ?? ''}
                onChange={(e) => setValues({ ...values, vocabulary: { ...values.vocabulary, [key]: e.target.value } })}
              />
            </div>
          ))}
          <p className='text-muted-foreground text-xs sm:col-span-2 xl:col-span-3'>
            Aperçu : « {preview.lots} » · « {preview.line} » · « {preview.finishedGoods} » · « {preview.materials} » · espace « {preview.operationsTeam} ».
          </p>
        </CardContent>
      </Card>

      {error && <p role='alert' className='text-destructive text-sm'>{error}</p>}
      {message && <p role='status' className='text-sm'>{message}</p>}
      <Button type='submit' disabled={busy}>{busy ? 'Enregistrement…' : submitLabel}</Button>
    </form>
  );
}
