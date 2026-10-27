import { redirect } from 'next/navigation';
import { getCurrentAppUser, getHomeForRole } from '@/lib/auth/app-access';
export const dynamic = 'force-dynamic';
export default async function AfterSignInPage() { const user = await getCurrentAppUser(); if (!user) redirect('/auth/sign-in'); if (user.mustChangePassword) redirect('/auth/set-password'); redirect(getHomeForRole(user.role)); }
