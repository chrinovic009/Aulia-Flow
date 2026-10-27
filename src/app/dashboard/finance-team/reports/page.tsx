import { DatabaseRoleDashboard } from '@/features/database-dashboard/components/database-dashboard';

export const metadata = { title: 'reports' };

export default function Page() {
  return <DatabaseRoleDashboard requiredRole='FINANCE' section='reports' />;
}
