import { DatabaseRoleDashboard } from '@/features/database-dashboard/components/database-dashboard';

export const metadata = { title: 'orders' };

export default function Page() {
  return <DatabaseRoleDashboard requiredRole='MARKETING' section='orders' />;
}
