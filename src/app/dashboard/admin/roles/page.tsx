import PageContainer from '@/components/layout/page-container';
import { assignablePages } from '@/config/workspaces';
import { requirePathAccess } from '@/lib/auth/app-access';
import { roleLabel } from '@/lib/organization/catalog';
import { RolesManager } from '@/features/roles/components/roles-manager';

export const metadata = { title: 'Rôles personnalisés' };
export const dynamic = 'force-dynamic';

export default async function RolesPage() {
  const { db, organization } = await requirePathAccess('/dashboard/admin/roles');
  const [roles, users] = await Promise.all([
    db.customRole.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { users: true } } } }),
    db.appUser.findMany({ where: { role: { notIn: ['AULIA', 'DG'] }, active: true }, select: { id: true, fullName: true, role: true, jobTitle: true, customRoleId: true }, orderBy: { fullName: 'asc' } })
  ]);
  return (
    <PageContainer
      pageTitle='Rôles personnalisés'
      pageDescription='Composez des rôles sur mesure (caissier, pharmacien, chef de chantier, comptable…) en choisissant précisément les pages accessibles.'
    >
      <RolesManager
        pages={assignablePages(organization)}
        roles={roles.map((role) => ({ id: role.id, name: role.name, description: role.description ?? '', pages: role.pages, restrictActions: role.restrictActions, actions: role.actions, users: role._count.users }))}
        users={users.map((u) => ({ id: u.id, name: u.fullName, base: u.jobTitle || roleLabel(u.role, organization.vocabulary), customRoleId: u.customRoleId }))}
      />
    </PageContainer>
  );
}
