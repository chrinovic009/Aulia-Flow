import { redirect } from 'next/navigation';
import { getHomeForRole, requireTenant } from '@/lib/auth/app-access';

export default async function Dashboard() {
  const context = await requireTenant();
  redirect(getHomeForRole(context.user.role, context.organization, context.grants.pages));
}
