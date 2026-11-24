import { requireAppRole } from '@/lib/auth/app-access';
import { TeamAccessManager } from '@/features/auth/components/team-access-manager';
import { assignableRoles } from '@/lib/organization/roles';

export default async function DirectorUserAccessPage() {
  const { organization } = await requireAppRole('DG');
  return <TeamAccessManager appRole='DG' roles={assignableRoles(organization)} />;
}
