import { DatabaseRoleDashboard } from '@/features/database-dashboard/components/database-dashboard';

export const metadata = { title: 'operations' };

export default function Page() {
  return <DatabaseRoleDashboard requiredRole='MANAGER' section='operations' />;
}
