import { DatabaseRoleDashboard } from '@/features/database-dashboard/components/database-dashboard';

export const metadata = { title: 'Références usine' };

export default function Page() {
  const dashboard = { requiredRole: 'MANAGER' as const, section: 'catalog' as const };
  return <DatabaseRoleDashboard {...dashboard} />;
}
