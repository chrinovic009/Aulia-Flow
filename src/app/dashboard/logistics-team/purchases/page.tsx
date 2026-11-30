import { PurchasesView } from '@/features/purchasing/components/purchases-view';

export const metadata = { title: 'Fournisseurs & achats' };
export const dynamic = 'force-dynamic';

export default function Page() {
  return <PurchasesView path='/dashboard/logistics-team/purchases' />;
}
