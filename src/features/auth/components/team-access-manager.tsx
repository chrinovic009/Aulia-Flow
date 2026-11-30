'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { AppRole } from '@/lib/auth/app-access';
import { ToggleForm } from '@/components/forms/toggle-form';

interface TeamUser {
  id: string;
  username: string;
  email: string;
  fullName: string;
  jobTitle?: string | null;
  role: AppRole;
  active: boolean;
  mustChangePassword: boolean;
  createdAt: string;
}

export type RoleOption = { value: AppRole; label: string };

export function TeamAccessManager({ appRole, roles }: { appRole: 'DG' | 'MANAGER'; roles: RoleOption[] }) {
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [temporaryPin, setTemporaryPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [editingUser, setEditingUser] = useState<TeamUser | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editEmail, setEditEmail] = useState('');

  const usersQuery = useQuery({
    queryKey: ['admin-invitations'],
    queryFn: async () => {
      const response = await fetch('/api/admin/invitations', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'Chargement impossible.');
      return data.users as TeamUser[];
    },
    refetchInterval: 30_000,
    refetchOnWindowFocus: true
  });
  const users = usersQuery.data ?? [];

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setBusy(true);
    setError('');
    setMessage('');
    setTemporaryPin('');
    const form = new FormData(formElement);
    try {
      const response = await fetch('/api/admin/invitations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: form.get('username'),
          email: form.get('email'),
          fullName: form.get('fullName'),
          jobTitle: form.get('jobTitle') || undefined,
          role: form.get('role')
        })
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? 'Création du compte impossible.');
        return;
      }
      setMessage(data.message);
      setTemporaryPin(data.temporaryPin ?? '');
      formElement.reset();
      await usersQuery.refetch();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Création du compte impossible.');
    } finally {
      setBusy(false);
    }
  }

  const availableRoles = roles.filter((item) =>
    appRole === 'MANAGER' ? item.value !== 'MANAGER' : item.value === 'MANAGER'
  );

  async function saveUser(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingUser) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch(`/api/admin/invitations/${editingUser.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName: editFullName, email: editEmail })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'Modification impossible.');
      setEditingUser(null);
      setMessage('Utilisateur modifié.');
      await usersQuery.refetch();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Modification impossible.');
    } finally {
      setBusy(false);
    }
  }

  async function deleteUser(user: TeamUser) {
    if (!window.confirm(`Supprimer définitivement le compte de ${user.fullName} (${user.role}) ?`))
      return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch(`/api/admin/invitations/${user.id}`, { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'Suppression impossible.');
      if (editingUser?.id === user.id) setEditingUser(null);
      setMessage('Compte supprimé définitivement.');
      await usersQuery.refetch();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Suppression impossible.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className='mx-auto w-full max-w-6xl space-y-8 p-6'>
      <header className='space-y-2'>
        <h1 className='text-3xl font-semibold tracking-tight'>Accès et membres de l’usine</h1>
        <p className='text-muted-foreground'>
          Le compte est créé immédiatement. Communiquez l’identifiant et le PIN provisoire en privé.
        </p>
      </header>
      <ToggleForm title='Créer un compte utilisateur'>
        <form onSubmit={submit} className='grid gap-4 rounded-xl border p-5 md:grid-cols-4'>
          <label className='grid gap-2 text-sm'>
            Nom complet
            <input
              name='fullName'
              required
              minLength={2}
              maxLength={120}
              className='bg-background h-10 rounded-md border px-3'
            />
          </label>
          <label className='grid gap-2 text-sm'>
            Intitulé du poste
            <input
              name='jobTitle'
              maxLength={80}
              placeholder='Infirmière, Enseignant, Caissier…'
              className='bg-background h-10 rounded-md border px-3'
            />
          </label>
          <label className='grid gap-2 text-sm'>
            Nom d’utilisateur
            <input
              name='username'
              required
              minLength={3}
              pattern='[a-zA-Z0-9._-]+'
              className='bg-background h-10 rounded-md border px-3'
            />
          </label>
          <label className='grid gap-2 text-sm'>
            Adresse e-mail
            <input
              name='email'
              required
              type='email'
              className='bg-background h-10 rounded-md border px-3'
            />
          </label>
          <label className='grid gap-2 text-sm'>
            Rôle
            <select name='role' required className='bg-background h-10 rounded-md border px-3'>
              {availableRoles.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <button
            disabled={busy}
            className='bg-primary text-primary-foreground mt-auto h-10 rounded-md px-4 text-sm font-medium disabled:opacity-50'
          >
            {busy ? 'Création…' : 'Créer le compte'}
          </button>
          {(error || (usersQuery.error instanceof Error ? usersQuery.error.message : '')) && (
            <p role='alert' className='text-destructive md:col-span-4'>
              {error || (usersQuery.error instanceof Error ? usersQuery.error.message : '')}
            </p>
          )}
          {message && (
            <p role='status' className='text-sm md:col-span-4'>
              {message}
            </p>
          )}
          {temporaryPin && (
            <div role='alert' className='bg-muted rounded-lg border p-4 md:col-span-4'>
              <p className='text-sm font-medium'>
                PIN provisoire à communiquer avec l’identifiant :
              </p>
              <p className='mt-2 font-mono text-3xl font-bold tracking-[0.35em]'>{temporaryPin}</p>
              <p className='text-muted-foreground mt-2 text-xs'>
                Affiché une seule fois. À la première connexion, la personne devra choisir son
                propre mot de passe. Après cinq tentatives erronées, le PIN est bloqué.
              </p>
            </div>
          )}
        </form>
      </ToggleForm>
      <section className='space-y-3'>
        <h2 className='text-xl font-semibold'>Utilisateurs actifs</h2>
        {error && (
          <p role='alert' className='text-destructive text-sm'>
            {error}
          </p>
        )}
        {message && (
          <p role='status' className='text-sm'>
            {message}
          </p>
        )}
        <div className='overflow-x-auto rounded-xl border'>
          <table className='w-full text-left text-sm'>
            <thead className='bg-muted/50'>
              <tr>
                <th className='p-3'>Nom</th>
                <th className='p-3'>Identifiant</th>
                <th className='p-3'>E-mail</th>
                <th className='p-3'>Rôle</th>
                <th className='p-3'>Statut</th>
                <th className='p-3'>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => {
                const canManage = appRole === 'MANAGER' || user.role === 'MANAGER';
                return (
                  <tr key={user.id} className='border-t align-top'>
                    <td className='p-3'>{user.fullName}</td>
                    <td className='p-3'>{user.username}</td>
                    <td className='p-3'>{user.email}</td>
                    <td className='p-3'>
                      {user.jobTitle ? (
                        <>
                          {user.jobTitle}
                          <span className='text-muted-foreground block text-xs'>{user.role}</span>
                        </>
                      ) : (
                        user.role
                      )}
                    </td>
                    <td className='p-3'>
                      {user.mustChangePassword
                        ? 'PIN à utiliser'
                        : user.active
                          ? 'Actif'
                          : 'Désactivé'}
                    </td>
                    <td className='p-3'>
                      {canManage ? (
                        <div className='flex flex-wrap gap-2'>
                          <button
                            type='button'
                            className='rounded-md border px-3 py-1.5 text-xs'
                            aria-expanded={editingUser?.id === user.id}
                            onClick={() => {
                              if (editingUser?.id === user.id) {
                                setEditingUser(null);
                                return;
                              }
                              setEditingUser(user);
                              setEditFullName(user.fullName);
                              setEditEmail(user.email);
                            }}
                          >
                            Modifier
                          </button>
                          <button
                            type='button'
                            className='text-destructive rounded-md border px-3 py-1.5 text-xs'
                            disabled={busy}
                            onClick={() => deleteUser(user)}
                          >
                            Supprimer
                          </button>
                        </div>
                      ) : (
                        <span className='text-muted-foreground'>Lecture seule</span>
                      )}
                      {editingUser?.id === user.id && (
                        <form onSubmit={saveUser} className='mt-3 grid min-w-64 gap-2'>
                          <label className='grid gap-1 text-xs'>
                            Nom complet
                            <input
                              value={editFullName}
                              onChange={(event) => setEditFullName(event.target.value)}
                              required
                              minLength={2}
                              maxLength={120}
                              className='bg-background h-9 rounded-md border px-2 text-sm'
                            />
                          </label>
                          <label className='grid gap-1 text-xs'>
                            Adresse e-mail
                            <input
                              type='email'
                              value={editEmail}
                              onChange={(event) => setEditEmail(event.target.value)}
                              required
                              className='bg-background h-9 rounded-md border px-2 text-sm'
                            />
                          </label>
                          <button
                            type='submit'
                            disabled={busy}
                            className='bg-primary text-primary-foreground h-9 rounded-md px-3 text-sm disabled:opacity-50'
                          >
                            {busy ? 'Enregistrement…' : 'Enregistrer'}
                          </button>
                        </form>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {users.length === 0 && (
            <p className='text-muted-foreground p-4 text-sm'>Aucun compte enregistré.</p>
          )}
        </div>
      </section>
    </div>
  );
}
