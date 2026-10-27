import { DatabaseRoleDashboard } from '@/features/database-dashboard/components/database-dashboard';

export const metadata = { title: 'receipts' };

export default function Page() {
  return <DatabaseRoleDashboard requiredRole='DEPOT' section='receipts' />;
}
