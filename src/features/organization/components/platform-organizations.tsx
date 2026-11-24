'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ToggleForm } from '@/components/forms/toggle-form';
import { MODULES, SECTORS, SIZE_LABELS, type ModuleKey, type SectorKey, type SizeKey } from '@/lib/organization/catalog';
import { OrganizationSettingsForm } from './organization-settings-form';

export type PlatformOrganization = {
  id: string;
  name: string;
  slug: string;
  sector: SectorKey;
  size: SizeKey;
  modules: ModuleKey[];
  baseCurrency: string;
  city: string | null;
  active: boolean;
  createdAt: string;
  users: number;
  products: number;
  shipments: number;
  isCurrent: boolean;
};

export function PlatformOrganizations({ organizations }: { organizations: PlatformOrganization[] }) {
  const router = useRouter();
  const [created, setCreated] = useState<{ message: string; temporaryPin: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function toggle(organization: PlatformOrganization) {
    if (organization.active && !window.confirm(`Suspendre « ${organization.name} » ? Ses utilisateurs ne pourront plus se connecter ; aucune donnée n’est supprimée.`)) return;
    setBusyId(organization.id);
    setError('');
    try {
      const response = await fetch(`/api/platform/organizations/${organization.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !organization.active })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error ?? 'Action impossible.');
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Action impossible.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className='space-y-4'>
      <ToggleForm title='Créer une entreprise cliente'>
        <OrganizationSettingsForm
          endpoint='/api/platform/organizations'
          method='POST'
          submitLabel='Créer l’entreprise et son DG'
          initial={{ name: '', sector: 'OTHER', size: 'SME', modules: [...SECTORS.OTHER.modules], baseCurrency: 'CDF', city: '', vocabulary: {} }}
          onSaved={(result) => {
            const value = result as { message?: string; temporaryPin?: string };
            if (value.temporaryPin) setCreated({ message: value.message ?? 'Entreprise créée.', temporaryPin: value.temporaryPin });
          }}
          extraFields={
            <Card>
              <CardHeader>
                <CardTitle>Directeur Général de l’entreprise</CardTitle>
                <CardDescription>Il reçoit un PIN provisoire et choisira son mot de passe à la première connexion. Il crée ensuite ses propres équipes.</CardDescription>
              </CardHeader>
              <CardContent className='grid gap-4 sm:grid-cols-3'>
                <div className='space-y-2'>
                  <Label htmlFor='dg-fullname'>Nom complet</Label>
                  <Input id='dg-fullname' name='dgFullName' required minLength={2} maxLength={120} />
                </div>
                <div className='space-y-2'>
                  <Label htmlFor='dg-username'>Identifiant</Label>
                  <Input id='dg-username' name='dgUsername' required minLength={3} maxLength={40} pattern='[A-Za-z0-9._\-]{3,40}' />
                </div>
                <div className='space-y-2'>
                  <Label htmlFor='dg-email'>E-mail</Label>
                  <Input id='dg-email' name='dgEmail' type='email' required />
                </div>
              </CardContent>
            </Card>
          }
        />
      </ToggleForm>

      {created && (
        <Card className='border-primary'>
          <CardHeader>
            <CardTitle>Entreprise créée</CardTitle>
            <CardDescription>{created.message}</CardDescription>
          </CardHeader>
          <CardContent>
            <p className='text-sm'>
              PIN provisoire : <span className='font-mono text-lg font-semibold tracking-widest'>{created.temporaryPin}</span>
            </p>
            <p className='text-muted-foreground mt-1 text-xs'>Il ne sera plus affiché. Transmettez-le par un canal sûr.</p>
          </CardContent>
        </Card>
      )}

      {error && <p role='alert' className='text-destructive text-sm'>{error}</p>}

      <div className='af-stagger grid gap-4 lg:grid-cols-2'>
        {organizations.map((organization) => (
          <Card key={organization.id} className={organization.active ? '' : 'opacity-70'}>
            <CardHeader>
              <div className='flex flex-wrap items-center gap-2'>
                <CardTitle className='font-serif text-xl break-words'>{organization.name}</CardTitle>
                {organization.isCurrent && <Badge variant='secondary'>Votre entreprise</Badge>}
                {!organization.active && <Badge variant='destructive'>Suspendue</Badge>}
              </div>
              <CardDescription>
                {SECTORS[organization.sector]?.label ?? organization.sector} · {SIZE_LABELS[organization.size] ?? organization.size}
                {organization.city ? ` · ${organization.city}` : ''} · {organization.baseCurrency}
              </CardDescription>
            </CardHeader>
            <CardContent className='space-y-3 text-sm'>
              <div className='flex flex-wrap gap-1'>
                {organization.modules.map((key) => (
                  <Badge key={key} variant='outline'>{MODULES[key]?.label ?? key}</Badge>
                ))}
              </div>
              <p className='text-muted-foreground'>
                {organization.users} compte(s) · {organization.products} référence(s) · {organization.shipments} bon(s) de sortie · créée le{' '}
                {new Date(organization.createdAt).toLocaleDateString('fr-FR')}
              </p>
              {!organization.isCurrent && (
                <Button type='button' size='sm' variant={organization.active ? 'outline' : 'default'} disabled={busyId === organization.id} onClick={() => void toggle(organization)}>
                  {organization.active ? 'Suspendre l’accès' : 'Réactiver l’accès'}
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
      <p className='text-muted-foreground text-xs'>
        Par confidentialité, la plateforme n’affiche que des compteurs : les données métier de chaque entreprise restent visibles uniquement par ses propres comptes.
      </p>
    </div>
  );
}
