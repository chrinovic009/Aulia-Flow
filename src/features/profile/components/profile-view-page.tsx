import { requireActiveAppUser } from '@/lib/auth/app-access';
import { ProfileEditor } from './profile-editor';
import { PreferencesCard } from './preferences-card';

export default async function ProfileViewPage() {
  const user = await requireActiveAppUser();
  return (
    <div className='space-y-4'>
      <ProfileEditor initialFullName={user.fullName} initialEmail={user.email} role={user.role} username={user.username} />
      <div className='px-4 md:px-6'>
        <PreferencesCard initial={{ emailAlerts: user.emailAlerts, locale: user.locale === 'en' ? 'en' : 'fr' }} />
      </div>
    </div>
  );
}
