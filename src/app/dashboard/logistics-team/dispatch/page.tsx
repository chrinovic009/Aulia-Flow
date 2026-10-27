import { DatabaseRoleDashboard } from '@/features/database-dashboard/components/database-dashboard';

export const metadata = { title: 'dispatch' };

export default function Page() {
  return <DatabaseRoleDashboard requiredRole='LOGISTICS' section='dispatch' />;
}
