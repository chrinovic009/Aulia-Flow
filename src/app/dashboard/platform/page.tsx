import PageContainer from '@/components/layout/page-container';
import { requirePlatformAdmin } from '@/lib/auth/app-access';
import { rootDb } from '@/lib/db';
import { buildOrganizationProfile } from '@/lib/organization/catalog';
import { PlatformOrganizations } from '@/features/organization/components/platform-organizations';

export const metadata = { title: 'Entreprises clientes · AULIA' };

export default async function PlatformPage() {
  const { organization: current } = await requirePlatformAdmin();
  const organizations = await rootDb.organization.findMany({
    where: { isPlatform: false },
    orderBy: { createdAt: 'asc' },
    include: { _count: { select: { appUsers: true, products: true, shipments: true } } }
  });
  return (
    <PageContainer
      pageTitle='Entreprises clientes'
      pageDescription='Plateforme AULIA : créez les entreprises qui utilisent Aulia Flow, choisissez leurs modules et gérez leur accès.'
    >
      <PlatformOrganizations
        organizations={organizations.map((item) => {
          const profile = buildOrganizationProfile(item);
          return {
            id: item.id,
            name: item.name,
            slug: item.slug,
            sector: profile.sector,
            size: profile.size,
            modules: profile.modules,
            baseCurrency: item.baseCurrency,
            city: item.city,
            active: item.active,
            createdAt: item.createdAt.toISOString(),
            users: item._count.appUsers,
            products: item._count.products,
            shipments: item._count.shipments,
            isCurrent: item.id === current.id
          };
        })}
      />
    </PageContainer>
  );
}
