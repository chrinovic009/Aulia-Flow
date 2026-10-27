import PageContainer from '@/components/layout/page-container';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function ChatViewPage() {
  return <PageContainer pageTitle='Messagerie' pageDescription='Échanges enregistrés pour les utilisateurs autorisés.'>
    <Card><CardHeader><CardTitle>Aucune conversation</CardTitle><CardDescription>Aucune conversation enregistrée n’est disponible.</CardDescription></CardHeader><CardContent className='text-muted-foreground text-sm'>Les anciens échanges de démonstration ont été retirés. Aucun message fictif ne sera affiché.</CardContent></Card>
  </PageContainer>;
}
