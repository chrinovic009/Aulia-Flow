import { DatabaseRoleDashboard } from '@/features/database-dashboard/components/database-dashboard';

export const metadata = { title: 'finished-goods' };

export default function Page() {
  return <DatabaseRoleDashboard requiredRole='LOGISTICS' section='finished-goods' />;
}
