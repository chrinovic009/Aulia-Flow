import NotificationsPage from '@/features/notifications/components/notifications-page';

export const metadata = { title: 'Notifications · Manager' };

export default function Page() {
  return <NotificationsPage routePrefix='/dashboard/manager' />;
}
