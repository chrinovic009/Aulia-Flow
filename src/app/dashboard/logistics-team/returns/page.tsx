import { DatabaseRoleDashboard } from '@/features/database-dashboard/components/database-dashboard';

export const metadata = { title: 'returns' };

export default function Page() {
  return <DatabaseRoleDashboard requiredRole='LOGISTICS' section='returns' />;
}
