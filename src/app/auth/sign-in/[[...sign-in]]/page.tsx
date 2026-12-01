import { Metadata } from 'next';
import SignInViewPage from '@/features/auth/components/sign-in-view';

export const metadata: Metadata = {
  title: 'Connexion | Aulia Flow',
  description: 'Connexion à votre espace Aulia Flow.'
};

export default async function Page() {
  return <SignInViewPage />;
}
