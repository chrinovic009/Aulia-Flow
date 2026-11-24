'use client';
import { useState } from 'react';
import { AuthBrandPanel } from './auth-brand-panel';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function SignInViewPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError('');
    try {
      const response = await fetch('/api/auth/sign-in', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setError(
          data?.error ||
            `Connexion impossible (HTTP ${response.status}). Le serveur n’a pas renvoyé de réponse exploitable.`
        );
        return;
      }
      if (!data) throw new Error('Réponse de connexion invalide. Rechargez la page et réessayez.');
      router.push('/auth/after-sign-in');
      router.refresh();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : 'Le serveur ne répond pas. Vérifiez que l’adresse IP mène bien à l’ordinateur où Aulia Flow est lancé.'
      );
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
            <p className='text-xs font-medium tracking-[0.2em] text-[color:var(--gold)] uppercase'>Espace sécurisé</p>
            <h1 className='font-serif text-3xl font-semibold tracking-tight'>Connexion</h1>
            <span aria-hidden className='af-gold-rule block' />
            <p className='text-muted-foreground text-sm'>Identifiant et mot de passe personnel, ou PIN provisoire.</p>
          </div>
          <form className='space-y-4' onSubmit={submit}>
            <div className='space-y-2'>
              <Label htmlFor='username'>Nom d’utilisateur</Label>
              <Input id='username' className='h-11' autoComplete='username' required value={username} onChange={(e) => setUsername(e.target.value)} />
            </div>
            <div className='space-y-2'>
              <Label htmlFor='password'>Mot de passe ou PIN provisoire</Label>
              <Input id='password' className='h-11' type='password' autoComplete='current-password' required value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            {error && (
              <p role='alert' className='text-destructive bg-destructive/10 rounded-md px-3 py-2 text-sm'>
                {error}
              </p>
            )}
            <Button type='submit' className='h-11 w-full text-base' disabled={pending}>
              {pending ? 'Connexion…' : 'Se connecter'}
            </Button>
          </form>
          <p className='text-muted-foreground border-t pt-5 text-center text-xs leading-relaxed'>
            Pas encore de compte ? Votre entreprise est ouverte par AULIA, puis votre Directeur Général crée les comptes de son équipe.
          </p>
        </div>
      </section>
    </main>
  );
}
