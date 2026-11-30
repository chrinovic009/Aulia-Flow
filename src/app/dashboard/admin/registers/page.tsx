import PageContainer from '@/components/layout/page-container';
import { requirePathAccess } from '@/lib/auth/app-access';
import { readFields } from '@/lib/registers/access';
import { REGISTER_TEMPLATES, templatesForSector } from '@/lib/registers/templates';
import { RegisterBuilder } from '@/features/registers/components/register-builder';

export const metadata = { title: 'Concevoir les registres' };
export const dynamic = 'force-dynamic';

export default async function RegisterBuilderPage() {
  const { db, organization } = await requirePathAccess('/dashboard/admin/registers');
  const types = await db.recordType.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { entries: true } } } });
  const suggested = new Set(templatesForSector(organization.sector).map((template) => template.key));
  return (
    <PageContainer
      pageTitle='Concevoir les registres'
      pageDescription='Décrivez les fiches propres à votre activité et choisissez quels postes peuvent les consulter ou les remplir.'
    >
      <RegisterBuilder
        registers={types.map((type) => ({
          id: type.id,
          slug: type.slug,
          name: type.name,
          description: type.description ?? '',
          icon: type.icon,
          fields: readFields(type.fields),
          viewRoles: type.viewRoles,
          editRoles: type.editRoles,
          active: type.active,
          entries: type._count.entries
        }))}
        templates={[...REGISTER_TEMPLATES]
          .sort((a, b) => Number(suggested.has(b.key)) - Number(suggested.has(a.key)))
          .map((template) => ({ key: template.key, name: template.name, description: template.description, suggested: suggested.has(template.key), fieldCount: template.fields.length }))}
        vocabulary={organization.vocabulary}
      />
    </PageContainer>
  );
}
