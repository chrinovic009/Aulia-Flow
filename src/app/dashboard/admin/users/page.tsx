import { requireAppRole } from '@/lib/auth/app-access';
import { TeamAccessManager } from '@/features/auth/components/team-access-manager';

export default async function DirectorUserAccessPage() {
  await requireAppRole('DG');
  return <TeamAccessManager appRole='DG' />;
}
