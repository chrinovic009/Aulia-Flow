import { DatabaseRoleDashboard } from '@/features/database-dashboard/components/database-dashboard';

export const metadata = { title: 'maintenance' };

export default function Page() {
  return <DatabaseRoleDashboard requiredRole='PRODUCTION' section='maintenance' />;
}
