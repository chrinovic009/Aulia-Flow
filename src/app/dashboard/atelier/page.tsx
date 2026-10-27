import { redirect } from 'next/navigation';

export default function ProductionHome() {
  redirect('/dashboard/atelier/lots');
}
