import { DatabaseRoleDashboard } from '@/features/database-dashboard/components/database-dashboard';

export const metadata = { title: 'logistics' };

export default function Page() {
  return <DatabaseRoleDashboard requiredRole='DG' section='logistics' />;
}
