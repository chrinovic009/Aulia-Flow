import { DatabaseRoleDashboard } from '@/features/database-dashboard/components/database-dashboard';

export const metadata = { title: 'cash' };

export default function Page() {
  return <DatabaseRoleDashboard requiredRole='FINANCE' section='cash' />;
}
