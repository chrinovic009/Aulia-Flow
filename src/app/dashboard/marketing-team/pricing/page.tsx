import { DatabaseRoleDashboard } from '@/features/database-dashboard/components/database-dashboard';

export const metadata = { title: 'pricing' };

export default function Page() {
  return <DatabaseRoleDashboard requiredRole='MARKETING' section='pricing' />;
}
