import { redirect } from 'next/navigation';
import { getHomeForRole, getTenantContext } from '@/lib/auth/app-access';

export default async function AfterSignInPage() {
  const context = await getTenantContext();
  if (!context) redirect('/auth/sign-in');
  if (context.user.mustChangePassword) redirect('/auth/set-password');
  redirect(getHomeForRole(context.user.role, context.organization, context.grants.pages));
}
