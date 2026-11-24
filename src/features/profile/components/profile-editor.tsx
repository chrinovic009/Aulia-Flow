'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { AppRole } from '@/lib/auth/app-access';
import { ToggleForm } from '@/components/forms/toggle-form';

interface ProfileEditorProps {
  initialFullName: string;
  initialEmail: string;
  role: AppRole;
  username: string;
}

const roleLabels: Record<AppRole, string> = {
  AULIA: 'Équipe AULIA', DG: 'Directeur Général', MANAGER: 'Manager', FINANCE: 'Finance', LOGISTICS: 'Logistique',
  PRODUCTION: 'Responsable production', MARKETING: 'Marketing', DEPOT: 'Responsable dépôt'
};

export function ProfileEditor({ initialFullName, initialEmail, role, username }: ProfileEditorProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: form.get('fullName'), email: form.get('email'),
          currentPassword: form.get('currentPassword'), newPassword: form.get('newPassword'),
          confirmation: form.get('confirmation')
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'La mise à jour du profil a échoué.');
      setMessage('Profil mis à jour. Le DG et le Manager verront ces informations dans leur liste des utilisateurs.');
      formElement.reset();
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'La mise à jour du profil a échoué.');
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setSigningOut(true);
    setError('');
    try {
      const response = await fetch('/api/auth/sign-out', { method: 'POST' });
      if (!response.ok) throw new Error('La déconnexion a échoué. Réessayez.');
      router.replace('/auth/sign-in');
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'La déconnexion a échoué.');
      setSigningOut(false);
    }
  }

  return (
    <div className='mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 md:p-6'>
      <header className='space-y-1'>
        <h1 className='text-2xl font-semibold tracking-tight'>Mon profil</h1>
        <p className='text-muted-foreground text-sm'>Modifiez vos coordonnées ou votre mot de passe.</p>
      </header>

      <ToggleForm title='Modifier mes informations personnelles'><Card>
        <CardHeader>
          <CardTitle>Informations personnelles</CardTitle>
          <CardDescription>Votre identifiant et votre rôle sont gérés par votre responsable et ne peuvent pas être modifiés ici.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={saveProfile} className='space-y-5'>
            <div className='grid gap-4 sm:grid-cols-2'>
              <div className='space-y-2'>
                <Label htmlFor='fullName'>Nom complet</Label>
                <Input id='fullName' name='fullName' defaultValue={initialFullName} minLength={2} maxLength={120} required />
              </div>
              <div className='space-y-2'>
                <Label htmlFor='email'>Adresse e-mail</Label>
                <Input id='email' name='email' type='email' defaultValue={initialEmail} maxLength={254} required />
              </div>
              <div className='space-y-2'>
                <Label htmlFor='username'>Nom d’utilisateur</Label>
                <Input id='username' value={username} readOnly aria-readonly='true' />
              </div>
              <div className='space-y-2'>
                <Label htmlFor='role'>Rôle</Label>
                <Input id='role' value={roleLabels[role]} readOnly aria-readonly='true' />
              </div>
            </div>

            <div className='space-y-4 rounded-lg border p-4'>
              <div>
                <h2 className='font-medium'>Changer le mot de passe</h2>
                <p className='text-muted-foreground mt-1 text-sm'>Laissez ces champs vides si vous souhaitez uniquement modifier vos coordonnées. Votre mot de passe actuel est requis.</p>
              </div>
              <div className='grid gap-4 sm:grid-cols-3'>
                <div className='space-y-2'>
                  <Label htmlFor='currentPassword'>Mot de passe actuel</Label>
                  <Input id='currentPassword' name='currentPassword' type='password' autoComplete='current-password' />
                </div>
                <div className='space-y-2'>
                  <Label htmlFor='newPassword'>Nouveau mot de passe</Label>
                  <Input id='newPassword' name='newPassword' type='password' autoComplete='new-password' minLength={12} />
                </div>
                <div className='space-y-2'>
                  <Label htmlFor='confirmation'>Confirmer le mot de passe</Label>
                  <Input id='confirmation' name='confirmation' type='password' autoComplete='new-password' minLength={12} />
                </div>
              </div>
            </div>

            {error && <p role='alert' className='text-destructive text-sm'>{error}</p>}
            {message && <p role='status' className='text-sm'>{message}</p>}
            <Button type='submit' disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer les modifications'}</Button>
          </form>
        </CardContent>
      </Card></ToggleForm>

      <Card>
        <CardHeader><CardTitle>Session</CardTitle><CardDescription>Fermez votre session sur cet appareil.</CardDescription></CardHeader>
        <CardContent><Button type='button' variant='outline' disabled={signingOut} onClick={signOut}>{signingOut ? 'Déconnexion…' : 'Se déconnecter'}</Button></CardContent>
      </Card>
    </div>
  );
}
