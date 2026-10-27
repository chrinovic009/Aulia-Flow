import { requireAppRole } from '@/lib/auth/app-access';
import { TeamAccessManager } from '@/features/auth/components/team-access-manager';

export default async function ManagerTeamAccessPage() {
  await requireAppRole('MANAGER');
  return <TeamAccessManager appRole='MANAGER' />;
}
