import { redirect } from 'next/navigation';

export default function MarketingHome() {
  redirect('/dashboard/marketing-team/orders');
}
