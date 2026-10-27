import { requireAppRole } from '@/lib/auth/app-access';

export default async function OverViewLayout({ children }: {
  children: React.ReactNode;
  sales: React.ReactNode;
  pie_stats: React.ReactNode;
  bar_stats: React.ReactNode;
  area_stats: React.ReactNode;
}) {
  await requireAppRole('DG');
  return children;
}
