'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function CatalogError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <div className='mx-auto max-w-2xl p-6'>
    <Card>
      <CardHeader>
        <CardTitle>Références temporairement indisponibles</CardTitle>
        <CardDescription>La connexion à la base de données a été interrompue. Les références enregistrées restent en base; réessayez le chargement.</CardDescription>
      </CardHeader>
      <CardContent><Button onClick={reset}>Réessayer</Button></CardContent>
    </Card>
  </div>;
}
