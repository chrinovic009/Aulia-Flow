import { redirect } from 'next/navigation';
import { getHomeForRole, getTenantContext } from '@/lib/auth/app-access';

export default async function Home() {
  const context = await getTenantContext();
  redirect(context ? getHomeForRole(context.user.role, context.organization, context.grants.pages) : '/auth/sign-in');
}
