import PageContainer from '@/components/layout/page-container';
export default function WorkspacesPage() {
  return <PageContainer pageTitle='Espaces de travail' pageDescription='Configuration de l’espace local Aulia Flow.'><p className='text-muted-foreground'>Aulia Flow utilise une base PostgreSQL locale et un espace usine unique. La gestion des comptes et des rôles est disponible dans Administration &gt; Utilisateurs.</p></PageContainer>;
}
