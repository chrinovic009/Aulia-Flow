import { DatabaseRoleDashboard } from '@/features/database-dashboard/components/database-dashboard';

export const metadata = { title: 'inventory' };

export default function Page() {
  return <DatabaseRoleDashboard requiredRole='LOGISTICS' section='inventory' />;
}
