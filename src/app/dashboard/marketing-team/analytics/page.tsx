import { DatabaseRoleDashboard } from '@/features/database-dashboard/components/database-dashboard';

export const metadata = { title: 'analytics' };

export default function Page() {
  return <DatabaseRoleDashboard requiredRole='MARKETING' section='analytics' />;
}
