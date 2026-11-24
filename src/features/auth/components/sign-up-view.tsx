'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
export default function SignUpViewPage() {
  const router = useRouter(); const [allowed, setAllowed] = useState(false); const [checked, setChecked] = useState(false); const [username, setUsername] = useState(''); const [fullName, setName] = useState(''); const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [error, setError] = useState(''); const [pending, setPending] = useState(false); const [organizationName, setOrganizationName] = useState(''); const [sector, setSector] = useState('OTHER'); const [sectors, setSectors] = useState<{ value: string; label: string }[]>([]);
  useEffect(() => { fetch('/api/auth/bootstrap').then((r) => r.json()).then((d) => { setAllowed(d.allowed); setSectors(d.sectors ?? []); }).finally(() => setChecked(true)); }, []);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError('');
    try {
      const response = await fetch('/api/auth/bootstrap', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, fullName, email, password, organizationName, sector }) });
      const data = await response.json();
      if (!response.ok) { setError(data.error || 'Création impossible.'); return; }
      router.push('/auth/after-sign-in');
      router.refresh();
    } catch {
      setError('Le serveur ne répond pas. Vérifiez PostgreSQL et réessayez.');
    } finally {
      setPending(false);
    }
  }
  return <main className='bg-background flex min-h-screen items-center justify-center px-4'><section className='w-full max-w-md space-y-6 rounded-xl border p-8 shadow-sm'><h1 className='text-2xl font-semibold'>Installer Aulia Flow</h1>{!checked ? <p>Vérification de la base locale…</p> : !allowed ? <p className='text-muted-foreground text-sm'>La création initiale est fermée car un compte existe déjà.<br/><Link className='text-primary underline' href='/auth/sign-in'>Retour à la connexion</Link></p> : <><p className='text-muted-foreground text-sm'>Créez la première entreprise et le compte de son Directeur Général. Ce compte pourra ensuite ajouter d’autres entreprises depuis l’espace AULIA.</p><form className='space-y-4' onSubmit={submit}><div className='space-y-2'><Label htmlFor='organizationName'>Nom de l’entreprise</Label><Input id='organizationName' required minLength={2} maxLength={120} value={organizationName} onChange={(e) => setOrganizationName(e.target.value)} /></div><div className='space-y-2'><Label htmlFor='sector'>Secteur d’activité</Label><select id='sector' className='border-input bg-background h-9 w-full rounded-md border px-3 text-sm' value={sector} onChange={(e) => setSector(e.target.value)}>{sectors.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select><p className='text-muted-foreground text-xs'>Il détermine les modules et le vocabulaire proposés ; tout reste modifiable ensuite.</p></div><div className='space-y-2'><Label htmlFor='username'>Nom d’utilisateur</Label><Input id='username' required minLength={3} maxLength={40} pattern='[A-Za-z0-9._\-]{3,40}' title='3 à 40 caractères : lettres, chiffres, point, tiret ou tiret bas.' value={username} onChange={(e) => setUsername(e.target.value)} /></div><div className='space-y-2'><Label htmlFor='fullName'>Nom complet</Label><Input id='fullName' required minLength={2} value={fullName} onChange={(e) => setName(e.target.value)} /></div><div className='space-y-2'><Label htmlFor='email'>Adresse e-mail</Label><Input id='email' type='email' required value={email} onChange={(e) => setEmail(e.target.value)} /></div><div className='space-y-2'><Label htmlFor='password'>Mot de passe (12 caractères minimum)</Label><Input id='password' type='password' autoComplete='new-password' minLength={12} required value={password} onChange={(e) => setPassword(e.target.value)} /></div>{error && <p role='alert' className='text-destructive text-sm'>{error}</p>}<Button type='submit' className='w-full' disabled={pending}>{pending ? 'Création…' : 'Créer l’entreprise et se connecter'}</Button></form></>}</section></main>;
}
