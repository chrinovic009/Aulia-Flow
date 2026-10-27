import { requireAppRole } from '@/lib/auth/app-access';

export default async function RoleLayout({ children }: { children: React.ReactNode }) {
  await requireAppRole('PRODUCTION');
  return children;
}
