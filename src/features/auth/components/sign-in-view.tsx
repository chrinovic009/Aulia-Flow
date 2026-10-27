'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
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
  const [bootstrapStatus, setBootstrapStatus] = useState<'checking' | 'dg-missing' | 'dg-exists'>(
    'checking'
  );
  useEffect(() => {
    let active = true;
    fetch('/api/auth/bootstrap', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Impossible de vérifier le compte DG.');
        return response.json() as Promise<{ allowed: boolean; dgExists: boolean }>;
      })
      .then((data) => {
        if (!active) return;
        setBootstrapStatus(data.dgExists ? 'dg-exists' : 'dg-missing');
        if (data.allowed) router.replace('/auth/sign-up');
      })
      .catch(() => {
        if (active) setBootstrapStatus('dg-exists');
      });
    return () => {
      active = false;
    };
  }, [router]);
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
    <main className='bg-background flex min-h-screen items-center justify-center px-4'>
      <section className='w-full max-w-md space-y-6 rounded-xl border p-8 shadow-sm'>
        <div>
          <h1 className='text-2xl font-semibold'>Connexion à Aulia Flow</h1>
          <p className='text-muted-foreground mt-2 text-sm'>
            Identifiant et mot de passe personnel ou PIN provisoire.
          </p>
        </div>
        <form className='space-y-4' onSubmit={submit}>
          <div className='space-y-2'>
            <Label htmlFor='username'>Nom d’utilisateur</Label>
            <Input
              id='username'
              autoComplete='username'
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>
          <div className='space-y-2'>
            <Label htmlFor='password'>Mot de passe ou PIN provisoire</Label>
            <Input
              id='password'
              type='password'
              autoComplete='current-password'
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {error && (
            <p role='alert' className='text-destructive text-sm'>
              {error}
            </p>
          )}
          <Button type='submit' className='w-full' disabled={pending}>
            {pending ? 'Connexion…' : 'Se connecter'}
          </Button>
        </form>
        {bootstrapStatus === 'dg-missing' && (
          <div className='flex flex-col gap-2 text-sm'>
            <Link
              className='text-muted-foreground underline underline-offset-4'
              href='/auth/sign-up'
            >
              Première installation : créer le compte DG
            </Link>
          </div>
        )}
      </section>
    </main>
  );
}
