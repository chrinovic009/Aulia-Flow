import { DatabaseRoleDashboard } from '@/features/database-dashboard/components/database-dashboard';

export const metadata = { title: 'lots' };

export default function Page() {
  return <DatabaseRoleDashboard requiredRole='PRODUCTION' section='lots' />;
}
