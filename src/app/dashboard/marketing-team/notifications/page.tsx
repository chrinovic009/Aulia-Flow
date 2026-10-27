import NotificationsPage from '@/features/notifications/components/notifications-page';

export const metadata = { title: 'Notifications · Marketing' };

export default function Page() {
  return <NotificationsPage routePrefix='/dashboard/marketing-team' />;
}
