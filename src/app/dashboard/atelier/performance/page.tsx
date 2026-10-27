import { DatabaseRoleDashboard } from '@/features/database-dashboard/components/database-dashboard';

export const metadata = { title: 'performance' };

export default function Page() {
  return <DatabaseRoleDashboard requiredRole='PRODUCTION' section='performance' />;
}
