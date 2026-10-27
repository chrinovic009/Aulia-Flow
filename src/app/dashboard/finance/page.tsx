import { DatabaseRoleDashboard } from '@/features/database-dashboard/components/database-dashboard';

export const metadata = { title: 'finance' };

export default function Page() {
  return <DatabaseRoleDashboard requiredRole='DG' section='finance' />;
}
