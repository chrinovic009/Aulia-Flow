import PageContainer from '@/components/layout/page-container';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireTenant } from '@/lib/auth/app-access';
import { GUIDE, GUIDE_EN } from '@/lib/guide';
import { getLocale } from '@/lib/i18n/server';

export const metadata = { title: 'Guide d’utilisation' };

export default async function GuidePage() {
  await requireTenant();
  const guide = (await getLocale()) === 'en' ? GUIDE_EN : GUIDE;
  return (
    <PageContainer pageTitle='Guide d’utilisation' pageDescription='Les gestes essentiels, poste par poste.'>
      <div className='w-full min-w-0 space-y-4' data-no-translate>
        <nav className='af-rise flex flex-wrap gap-2 text-sm'>
          {guide.map((section) => (
            <a key={section.id} href={`#${section.id}`} className='bg-muted hover:bg-accent rounded-full px-3 py-1'>
              {section.title}
            </a>
          ))}
        </nav>
        <div className='af-stagger grid gap-4 lg:grid-cols-2'>
          {guide.map((section) => (
            <Card key={section.id} id={section.id} className='scroll-mt-20'>
              <CardHeader>
                <CardTitle>{section.title}</CardTitle>
                <CardDescription>{section.audience}</CardDescription>
              </CardHeader>
              <CardContent>
                <ol className='list-decimal space-y-2 pl-5 text-sm'>
                  {section.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </PageContainer>
  );
}
