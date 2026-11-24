import { requireAppRole } from '@/lib/auth/app-access';
import { TeamAccessManager } from '@/features/auth/components/team-access-manager';
import { assignableRoles } from '@/lib/organization/roles';

export default async function ManagerTeamAccessPage() {
  const { organization } = await requireAppRole('MANAGER');
  return <TeamAccessManager appRole='MANAGER' roles={assignableRoles(organization)} />;
}
