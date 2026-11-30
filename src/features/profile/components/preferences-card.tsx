'use client';

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

/** Langue de l'interface et alertes par e-mail. */
export function PreferencesCard({ initial }: { initial: { emailAlerts: boolean; locale: 'fr' | 'en' } }) {
  const [values, setValues] = useState(initial);
  const [message, setMessage] = useState('');

  async function save(next: typeof values) {
    setValues(next);
    setMessage('');
    const response = await fetch('/api/profile/preferences', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next) });
    if (!response.ok) return setMessage('Enregistrement impossible.');
    if (next.locale !== values.locale) window.location.reload();
    else setMessage('Préférences enregistrées.');
  }

  return (
    <Card className='af-rise'>
      <CardHeader>
        <CardTitle>Préférences</CardTitle>
        <CardDescription>Langue de l’interface et alertes par e-mail.</CardDescription>
      </CardHeader>
      <CardContent className='grid gap-4 text-sm'>
        <div className='flex flex-wrap items-center gap-3'>
          <span className='w-40 font-medium'>Langue</span>
          <div className='bg-muted inline-flex rounded-lg p-1'>
            {(
              [
                ['fr', 'Français'],
                ['en', 'English']
              ] as const
            ).map(([key, label]) => (
              <button key={key} type='button' onClick={() => save({ ...values, locale: key })} className={`rounded-md px-3 py-1 ${values.locale === key ? 'bg-background shadow-sm' : 'text-muted-foreground'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <label className='flex items-center gap-3'>
          <span className='w-40 font-medium'>Alertes par e-mail</span>
          <input type='checkbox' className='accent-primary size-4' checked={values.emailAlerts} onChange={(e) => save({ ...values, emailAlerts: e.target.checked })} />
          <span className='text-muted-foreground'>Recevoir mes notifications par e-mail</span>
        </label>
        {message ? <p className='text-emerald-600'>{message}</p> : null}
      </CardContent>
    </Card>
  );
}
