'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AuthBrandPanel } from '@/features/auth/components/auth-brand-panel';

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
  return (
    <main className='bg-background grid min-h-dvh lg:grid-cols-[1.05fr_1fr]'>
      <AuthBrandPanel />
      <section className='flex items-center justify-center px-4 py-8 sm:px-8'>
        <div className='af-rise w-full max-w-md space-y-7 rounded-2xl border bg-card p-6 shadow-xl sm:p-8'>
          <div className='space-y-2'>
            <p className='text-xs font-medium tracking-[0.2em] text-[color:var(--gold)] uppercase'>Première connexion</p>
            <h1 className='font-serif text-3xl font-semibold tracking-tight'>Créer votre mot de passe</h1>
            <span aria-hidden className='af-gold-rule block' />
            <p className='text-muted-foreground text-sm'>Le PIN provisoire est à usage unique. Choisissez un mot de passe personnel d’au moins 12 caractères.</p>
          </div>
          <form className='space-y-4' onSubmit={submit}>
            <div className='space-y-2'>
              <Label htmlFor='password'>Nouveau mot de passe</Label>
              <Input id='password' className='h-11' type='password' autoComplete='new-password' minLength={12} required value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <div className='space-y-2'>
              <Label htmlFor='confirmation'>Confirmer le mot de passe</Label>
              <Input id='confirmation' className='h-11' type='password' autoComplete='new-password' minLength={12} required value={confirmation} onChange={(e) => setConfirmation(e.target.value)} />
            </div>
            {error && <p role='alert' className='text-destructive bg-destructive/10 rounded-md px-3 py-2 text-sm'>{error}</p>}
            <Button type='submit' className='h-11 w-full text-base' disabled={pending}>{pending ? 'Enregistrement…' : 'Enregistrer et continuer'}</Button>
          </form>
        </div>
      </section>
    </main>
  );
}
