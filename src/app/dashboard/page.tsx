import { redirect } from 'next/navigation';
import { getHomeForRole, requireActiveAppUser } from '@/lib/auth/app-access';

export default async function Dashboard() {
  const user = await requireActiveAppUser();
  redirect(getHomeForRole(user.role));
}
