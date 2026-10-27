import { DatabaseRoleDashboard } from '@/features/database-dashboard/components/database-dashboard';

export const metadata = { title: 'loading' };

export default function Page() {
  return <DatabaseRoleDashboard requiredRole='DEPOT' section='loading' />;
}
