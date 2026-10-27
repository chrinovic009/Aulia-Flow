import NotificationsPage from '@/features/notifications/components/notifications-page';

export const metadata = { title: 'Notifications · Logistique' };

export default function Page() {
  return <NotificationsPage routePrefix='/dashboard/logistics-team' />;
}
