import { DatabaseRoleDashboard } from '@/features/database-dashboard/components/database-dashboard';

export const metadata = { title: 'receivables' };

export default function Page() {
  return <DatabaseRoleDashboard requiredRole='FINANCE' section='receivables' />;
}
