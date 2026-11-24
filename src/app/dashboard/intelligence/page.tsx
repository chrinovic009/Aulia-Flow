import PageContainer from '@/components/layout/page-container';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireTenant } from '@/lib/auth/app-access';
import { withDatabaseReadRetry } from '@/lib/db';
import { insightsForRole, type Role } from '@/lib/intelligence/engine';
import { buildIntelligenceReport, publishInsightNotifications } from '@/lib/intelligence/load';
import { ForecastTable, InsightList } from '@/features/intelligence/components/intelligence-view';

export const metadata = { title: 'Intelligence' };
export const dynamic = 'force-dynamic';

export default async function IntelligencePage() {
  const { db, organization, user } = await requireTenant();
  const report = await withDatabaseReadRetry(() => buildIntelligenceReport(db, organization));
  // Les alertes importantes deviennent aussi des notifications (une fois par jour et par situation).
  await publishInsightNotifications(db, report).catch(() => 0);
  const role = user.role as Role;
  const insights = role === 'DG' ? report.insights : insightsForRole(report, role);
  const counts = {
    critical: insights.filter((item) => item.severity === 'critical').length,
    warning: insights.filter((item) => item.severity === 'warning').length,
    info: insights.filter((item) => item.severity === 'info').length
  };
  return (
    <PageContainer
      pageTitle='Intelligence'
      pageDescription={`Alertes, anomalies et prévisions calculées sur les données de ${organization.name}. Chaque alerte explique ce qui a été observé et quoi faire.`}
    >
      <div className='w-full min-w-0 space-y-4'>
        <div className='af-stagger grid grid-cols-3 gap-2 sm:gap-3'>
          <Card className='af-metric'>
            <CardHeader>
              <CardDescription>Critiques</CardDescription>
              <CardTitle className='font-serif text-2xl font-semibold tabular-nums sm:text-3xl'>{counts.critical}</CardTitle>
            </CardHeader>
          </Card>
          <Card className='af-metric'>
            <CardHeader>
              <CardDescription>À surveiller</CardDescription>
              <CardTitle className='font-serif text-2xl font-semibold tabular-nums sm:text-3xl'>{counts.warning}</CardTitle>
            </CardHeader>
          </Card>
          <Card className='af-metric'>
            <CardHeader>
              <CardDescription>Informations</CardDescription>
              <CardTitle className='font-serif text-2xl font-semibold tabular-nums sm:text-3xl'>{counts.info}</CardTitle>
            </CardHeader>
          </Card>
        </div>
        <InsightList insights={insights} vocabulary={organization.vocabulary} />
        {(role === 'DG' || role === 'MANAGER' || role === 'MARKETING' || role === 'PRODUCTION' || role === 'LOGISTICS') && (
          <ForecastTable forecasts={report.forecasts} vocabulary={organization.vocabulary} />
        )}
        {report.limits.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className='text-base'>Limites de l’analyse</CardTitle>
              <CardDescription>
                <ul className='list-disc space-y-1 pl-5'>
                  {report.limits.map((limit) => (
                    <li key={limit}>{limit}</li>
                  ))}
                </ul>
              </CardDescription>
            </CardHeader>
          </Card>
        )}
        <p className='text-muted-foreground text-xs'>
          Analyse générée le {new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short' }).format(report.generatedAt)}. Les
          seuils utilisés sont volontairement prudents ; une alerte est une invitation à vérifier, pas une décision automatique.
        </p>
      </div>
    </PageContainer>
  );
}
