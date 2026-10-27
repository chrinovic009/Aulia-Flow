import { requireActiveAppUser } from '@/lib/auth/app-access';
import { ProfileEditor } from './profile-editor';

export default async function ProfileViewPage() {
  const user = await requireActiveAppUser();
  return <ProfileEditor initialFullName={user.fullName} initialEmail={user.email} role={user.role} username={user.username} />;
}
