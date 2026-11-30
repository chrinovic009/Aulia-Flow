import { PosView } from '@/features/pos/components/pos-view';

export const metadata = { title: 'Caisse' };
export const dynamic = 'force-dynamic';

export default function Page() {
  return <PosView path='/dashboard/marketing-team/pos' />;
}
