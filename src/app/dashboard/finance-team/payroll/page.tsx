import { HrView } from '@/features/hr/components/hr-view';

export const metadata = { title: 'RH & paie' };
export const dynamic = 'force-dynamic';

export default async function Page({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  return <HrView path='/dashboard/finance-team/payroll' tabs={['payroll', 'employees']} searchParams={await searchParams} />;
}
