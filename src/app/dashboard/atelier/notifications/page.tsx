import NotificationsPage from '@/features/notifications/components/notifications-page';

export const metadata = { title: 'Notifications · Production' };

export default function Page() {
  return <NotificationsPage routePrefix='/dashboard/atelier' />;
}
