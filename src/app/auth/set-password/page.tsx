'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function SetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError('');
    try {
      const response = await fetch('/api/auth/set-password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password, confirmation })
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || 'Modification impossible.');
        return;
      }
      router.replace('/auth/after-sign-in');
      router.refresh();
    } catch {
      setError('Le serveur ne répond pas. Vérifiez PostgreSQL et réessayez.');
    } finally {
      setPending(false);
    }
  }
  return <main className='bg-background flex min-h-screen items-center justify-center px-4'><section className='w-full max-w-md space-y-6 rounded-xl border p-8 shadow-sm'><div><h1 className='text-2xl font-semibold'>Créer votre mot de passe</h1><p className='text-muted-foreground mt-2 text-sm'>Le PIN provisoire est à usage unique. Choisissez votre mot de passe personnel pour continuer.</p></div><form className='space-y-4' onSubmit={submit}><div className='space-y-2'><Label htmlFor='password'>Nouveau mot de passe</Label><Input id='password' type='password' autoComplete='new-password' minLength={12} required value={password} onChange={(e) => setPassword(e.target.value)} /></div><div className='space-y-2'><Label htmlFor='confirmation'>Confirmer le mot de passe</Label><Input id='confirmation' type='password' autoComplete='new-password' minLength={12} required value={confirmation} onChange={(e) => setConfirmation(e.target.value)} /></div>{error && <p role='alert' className='text-destructive text-sm'>{error}</p>}<Button type='submit' className='w-full' disabled={pending}>{pending ? 'Enregistrement…' : 'Enregistrer et continuer'}</Button></form></section></main>;
}
