import NotificationsPage from '@/features/notifications/components/notifications-page';

export const metadata = { title: 'Notifications · Finance' };

export default function Page() {
  return <NotificationsPage routePrefix='/dashboard/finance-team' />;
}
