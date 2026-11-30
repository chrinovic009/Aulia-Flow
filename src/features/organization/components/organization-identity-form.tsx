'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export type IdentityValues = {
  legalName: string;
  taxId: string;
  rccm: string;
  idNat: string;
  address: string;
  phone: string;
  email: string;
  logo: string;
  vatRegistered: boolean;
  vatRate: number;
};

const FIELDS: [keyof IdentityValues, string, string][] = [
  ['legalName', 'Raison sociale', 'SARL Exemple'],
  ['rccm', 'RCCM', 'CD/LSH/RCCM/24-B-00000'],
  ['idNat', 'Identification nationale', '01-000-N00000X'],
  ['taxId', 'Numéro impôt (NIF)', 'A0000000X'],
  ['address', 'Adresse', 'Avenue, numéro, commune'],
  ['phone', 'Téléphone', '+243 …'],
  ['email', 'E-mail', 'contact@…']
];

/** Identité imprimée sur les factures, bons et bulletins ; logo et TVA. */
export function OrganizationIdentityForm({ initial }: { initial: IdentityValues }) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function pickLogo(file: File | undefined) {
    if (!file) return;
    if (file.size > 300_000) return setError('Logo trop lourd : 300 Ko maximum. Réduisez l’image puis réessayez.');
    const reader = new FileReader();
    reader.onload = () => {
      setError('');
      setValues((current) => ({ ...current, logo: String(reader.result) }));
    };
    reader.readAsDataURL(file);
  }

  async function save() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/organization/identity', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values) });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(json.error ?? 'Enregistrement refusé.');
      setMessage('Identité enregistrée : elle figure désormais sur vos documents.');
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className='af-rise'>
      <CardHeader>
        <CardTitle>Identité légale, logo et TVA</CardTitle>
        <CardDescription>Ces informations apparaissent sur les factures, tickets, bons de commande et bulletins de paie.</CardDescription>
      </CardHeader>
      <CardContent className='grid gap-4'>
        <div className='flex flex-wrap items-center gap-4'>
          <div className='bg-muted flex size-20 items-center justify-center overflow-hidden rounded-xl border'>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {values.logo ? <img src={values.logo} alt='Logo' className='max-h-full max-w-full object-contain' /> : <span className='text-muted-foreground text-xs'>Logo</span>}
          </div>
          <div className='space-y-2'>
            <Input type='file' accept='image/png,image/jpeg,image/webp,image/svg+xml' onChange={(e) => pickLogo(e.target.files?.[0])} className='max-w-xs' />
            {values.logo ? (
              <Button variant='ghost' size='sm' onClick={() => setValues({ ...values, logo: '' })}>
                Retirer le logo
              </Button>
            ) : null}
          </div>
        </div>
        <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-3'>
          {FIELDS.map(([key, label, placeholder]) => (
            <div key={key} className='space-y-1.5'>
              <Label htmlFor={`identity-${key}`}>{label}</Label>
              <Input id={`identity-${key}`} placeholder={placeholder} value={String(values[key] ?? '')} onChange={(e) => setValues({ ...values, [key]: e.target.value })} />
            </div>
          ))}
        </div>
        <div className='flex flex-wrap items-end gap-4 rounded-lg border p-3'>
          <label className='flex items-center gap-2 text-sm'>
            <input type='checkbox' className='accent-primary size-4' checked={values.vatRegistered} onChange={(e) => setValues({ ...values, vatRegistered: e.target.checked })} />
            Entreprise assujettie à la TVA
          </label>
          <div className='space-y-1.5'>
            <Label htmlFor='identity-vat'>Taux de TVA (%)</Label>
            <Input id='identity-vat' type='number' step='0.01' min='0' max='50' className='w-28' value={values.vatRate} onChange={(e) => setValues({ ...values, vatRate: Number(e.target.value) })} />
          </div>
          <p className='text-muted-foreground text-xs'>Taux standard en RDC : 16 %.</p>
        </div>
        {error ? <p className='text-destructive text-sm'>{error}</p> : null}
        {message ? <p className='text-sm text-emerald-600'>{message}</p> : null}
        <div>
          <Button onClick={save} disabled={busy}>
            {busy ? 'Enregistrement…' : 'Enregistrer l’identité'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
