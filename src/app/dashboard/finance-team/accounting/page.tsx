import { AccountingView } from '@/features/accounting/components/accounting-view';

export const metadata = { title: 'Comptabilité' };
export const dynamic = 'force-dynamic';

export default async function Page({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; account?: string }> }) {
  return <AccountingView path='/dashboard/finance-team/accounting' searchParams={await searchParams} />;
}
