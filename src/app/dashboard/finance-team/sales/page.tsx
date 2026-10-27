import { DatabaseRoleDashboard } from '@/features/database-dashboard/components/database-dashboard';

export const metadata = { title: 'sales' };

export default function Page() {
  return <DatabaseRoleDashboard requiredRole='FINANCE' section='sales' />;
}
