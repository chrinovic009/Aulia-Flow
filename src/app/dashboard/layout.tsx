import KBar from '@/components/kbar';
import AppSidebar from '@/components/layout/app-sidebar';
import Header from '@/components/layout/header';
import { InfoSidebar } from '@/components/layout/info-sidebar';
import { InfobarProvider } from '@/components/ui/infobar';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { requirePathAccess } from '@/lib/auth/app-access';
import { buildNavGroups, notificationsPathForRole, profilePathForRole, type WorkspaceRole } from '@/config/workspaces';
import { roleLabel, SECTORS } from '@/lib/organization/catalog';
import { canViewRegister } from '@/lib/registers/access';
import { AnimaFlow } from '@/features/anima/components/anima-flow';
import { animaEnabled } from '@/lib/anima/scope';

export const metadata: Metadata = {
  title: 'Aulia Flow · Intelligence organisationnelle',
  description: 'Pilotage des opérations, des stocks, des ventes et des finances de l’entreprise',
  robots: {
    index: false,
    follow: false
  }
};

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const requestHeaders = await headers();
  const { user: authenticated, organization, db, grants } = await requirePathAccess(requestHeaders.get('x-aulia-pathname') ?? '/dashboard');
  const role = authenticated.role as WorkspaceRole;
  const registers =
    role !== 'AULIA' && organization.modules.includes('registers')
      ? (await db.recordType.findMany({ where: { active: true }, orderBy: { name: 'asc' }, select: { slug: true, name: true, icon: true, viewRoles: true, editRoles: true } })).filter(
          (register) => canViewRegister(role, register)
        )
      : [];
  const navGroups = buildNavGroups(role, organization, { isPlatformAdmin: authenticated.isPlatformAdmin, registers, customPages: grants.pages });
  const user = { fullName: authenticated.fullName, email: authenticated.email, role: authenticated.role };
  const workspace = {
    organizationName: organization.name,
    subtitle:
      role === 'AULIA'
        ? 'Plateforme AULIA'
        : `${grants.pages && authenticated.customRole ? authenticated.customRole.name : roleLabel(role, organization.vocabulary)} · ${authenticated.site?.name ?? SECTORS[organization.sector].label}`,
    profilePath: profilePathForRole(role),
    notificationsPath: notificationsPathForRole(role)
  };
  // Persisting the sidebar state in the cookie.
  const cookieStore = await cookies();
  const defaultOpen = cookieStore.get('sidebar_state')?.value === 'true';
  return (
    <KBar navGroups={navGroups}>
      <SidebarProvider defaultOpen={defaultOpen}>
        <a
          href='#main-content'
          className='bg-background ring-ring sr-only rounded-md px-3 py-2 text-sm font-medium shadow focus:not-sr-only focus:absolute focus:top-2 focus:start-2 focus:z-50 focus:ring-2'
        >
          Aller au contenu
        </a>
        <AppSidebar user={user} navGroups={navGroups} workspace={workspace} />
        <SidebarInset id='main-content' tabIndex={-1} className='scroll-mt-16'>
          <Header userId={authenticated.id} />
          <InfobarProvider defaultOpen={false}>
            {children}
            <InfoSidebar side='right' />
          </InfobarProvider>
          {animaEnabled(role, organization.modules) && (
            <AnimaFlow
              userId={authenticated.id}
              firstName={authenticated.fullName.split(' ')[0] ?? ''}
              role={role}
              organizationName={organization.name}
              modules={organization.modules}
            />
          )}
        </SidebarInset>
      </SidebarProvider>
    </KBar>
  );
}
