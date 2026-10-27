import { DatabaseRoleDashboard } from '@/features/database-dashboard/components/database-dashboard';

export const metadata = { title: 'commercial' };

export default function Page() {
  return <DatabaseRoleDashboard requiredRole='DG' section='commercial' />;
}
