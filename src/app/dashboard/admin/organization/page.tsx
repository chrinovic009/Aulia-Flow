import PageContainer from '@/components/layout/page-container';
import { requireAppRole } from '@/lib/auth/app-access';
import { rootDb } from '@/lib/db';
import { OrganizationSettingsForm } from '@/features/organization/components/organization-settings-form';
import { OrganizationIdentityForm } from '@/features/organization/components/organization-identity-form';

export const metadata = { title: 'Paramètres de l’entreprise' };

export default async function OrganizationSettingsPage() {
  const { organization } = await requireAppRole('DG');
  const record = await rootDb.organization.findUniqueOrThrow({ where: { id: organization.id } });
  return (
    <PageContainer
      pageTitle='Paramètres de l’entreprise'
      pageDescription='Secteur, modules, devise et vocabulaire : Aulia Flow s’adapte à votre activité.'
    >
      <div className='w-full min-w-0 space-y-6'>
      <OrganizationIdentityForm
        initial={{
          legalName: record.legalName ?? '',
          taxId: record.taxId ?? '',
          rccm: record.rccm ?? '',
          idNat: record.idNat ?? '',
          address: record.address ?? '',
          phone: record.phone ?? '',
          email: record.email ?? '',
          logo: record.logo ?? '',
          vatRegistered: record.vatRegistered,
          vatRate: Number(record.vatRate)
        }}
      />
      <OrganizationSettingsForm
        endpoint='/api/organization'
        initial={{
          name: organization.name,
          sector: organization.sector,
          size: organization.size,
          modules: organization.modules,
          baseCurrency: organization.currency,
          city: record.city ?? '',
          vocabulary: (record.vocabulary && typeof record.vocabulary === 'object' ? record.vocabulary : {}) as Record<string, string>
        }}
      />
      </div>
    </PageContainer>
  );
}
