import { redirect } from 'next/navigation';

export default function DepotHome() {
  redirect('/dashboard/depot-team/stock');
}
