'use client';
import { Button } from '@/components/ui/button';
import { UserAvatarProfile } from '@/components/user-avatar-profile';
import { useRouter } from 'next/navigation';
export function UserNav({ user }: { user: { fullName: string; email: string } }) {
  const router = useRouter();
  return <Button variant='ghost' className='relative h-8 w-8 rounded-full' onClick={async () => { await fetch('/api/auth/sign-out', { method: 'POST' }); router.push('/auth/sign-in'); router.refresh(); }} aria-label='Se déconnecter'><UserAvatarProfile user={{ fullName: user.fullName, emailAddresses: [{ emailAddress: user.email }] }} /></Button>;
}
