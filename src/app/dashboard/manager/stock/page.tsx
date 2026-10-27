import { DatabaseRoleDashboard } from '@/features/database-dashboard/components/database-dashboard';

export const metadata = { title: 'stock' };

export default function Page() {
  return <DatabaseRoleDashboard requiredRole='MANAGER' section='stock' />;
}
