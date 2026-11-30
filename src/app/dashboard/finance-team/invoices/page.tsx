import { InvoicesView } from '@/features/billing/components/invoices-view';

export const metadata = { title: 'Facturation' };
export const dynamic = 'force-dynamic';

export default function Page() {
  return <InvoicesView path='/dashboard/finance-team/invoices' />;
}
