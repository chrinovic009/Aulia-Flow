import { redirect } from 'next/navigation';
import { getCurrentAppUser, getHomeForRole } from '@/lib/auth/app-access';
export default async function Home() { const user = await getCurrentAppUser(); redirect(user ? getHomeForRole(user.role) : '/auth/sign-in'); }
