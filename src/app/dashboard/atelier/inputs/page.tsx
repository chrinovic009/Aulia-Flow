import { DatabaseRoleDashboard } from '@/features/database-dashboard/components/database-dashboard';

export const metadata = { title: 'inputs' };

export default function Page() {
  return <DatabaseRoleDashboard requiredRole='PRODUCTION' section='inputs' />;
}
