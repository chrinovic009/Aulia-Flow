import { notFound } from 'next/navigation';
import PageContainer from '@/components/layout/page-container';
import { requireTenant } from '@/lib/auth/app-access';
import { canEditRegister, canViewRegister, readFields } from '@/lib/registers/access';
import { RegisterBoard } from '@/features/registers/components/register-board';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps) {
  return { title: `Registre · ${(await params).slug}` };
}

export default async function RegisterPage({ params }: PageProps) {
  const { slug } = await params;
  const { db, organization, user } = await requireTenant();
  if (!organization.modules.includes('registers') || user.role === 'AULIA') notFound();
  const type = await db.recordType.findFirst({ where: { slug } });
  if (!type || !canViewRegister(user.role, type)) notFound();
  const entries = await db.recordEntry.findMany({ where: { typeId: type.id }, orderBy: { createdAt: 'desc' }, take: 500 });
  return (
    <PageContainer pageTitle={type.name} pageDescription={type.description ?? 'Registre sur mesure de votre entreprise.'}>
      <RegisterBoard
        register={{ id: type.id, slug: type.slug, name: type.name, active: type.active, fields: readFields(type.fields) }}
        currency={organization.currency}
        canEdit={canEditRegister(user.role, type)}
        initialEntries={entries.map((entry) => ({
          id: entry.id,
          title: entry.title,
          data: entry.data as Record<string, unknown>,
          createdAt: entry.createdAt.toISOString(),
          updatedAt: entry.updatedAt.toISOString()
        }))}
      />
    </PageContainer>
  );
}
