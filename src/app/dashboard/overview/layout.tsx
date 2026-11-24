import { requireAppRole } from '@/lib/auth/app-access';

export default async function OverViewLayout({ children }: { children: React.ReactNode }) {
  await requireAppRole('DG');
  return children;
}
