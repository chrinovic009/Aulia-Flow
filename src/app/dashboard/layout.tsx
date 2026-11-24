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
  const { user: authenticated, organization } = await requirePathAccess(requestHeaders.get('x-aulia-pathname') ?? '/dashboard');
  const role = authenticated.role as WorkspaceRole;
  const navGroups = buildNavGroups(role, organization, { isPlatformAdmin: authenticated.isPlatformAdmin });
  const user = { fullName: authenticated.fullName, email: authenticated.email, role: authenticated.role };
  const workspace = {
    organizationName: organization.name,
    subtitle: role === 'AULIA' ? 'Plateforme AULIA' : `${roleLabel(role, organization.vocabulary)} · ${SECTORS[organization.sector].label}`,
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
          <Header />
          <InfobarProvider defaultOpen={false}>
            {children}
            <InfoSidebar side='right' />
          </InfobarProvider>
        </SidebarInset>
      </SidebarProvider>
    </KBar>
  );
}
