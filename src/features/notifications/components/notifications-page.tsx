'use client';

import { useRouter } from 'next/navigation';
import { Icons } from '@/components/icons';
import PageContainer from '@/components/layout/page-container';
import { Button } from '@/components/ui/button';
import { NotificationCard } from '@/components/ui/notification-card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAppNotifications } from '../hooks/use-app-notifications';

export default function NotificationsPage({ routePrefix = '/dashboard' }: { routePrefix?: string } = {}) {
  const { notifications, markAsRead, markAllAsRead, unreadCount } = useAppNotifications();
  const router = useRouter();
  const unread = notifications.filter((item) => !item.readAt);
  const read = notifications.filter((item) => item.readAt);
  const renderList = (items: typeof notifications) => items.length ? (
    <div className='flex flex-col gap-2'>
      {items.map((item) => <NotificationCard key={item.id} id={item.id} title={item.title} body={item.body} status={item.readAt ? 'read' : 'unread'} createdAt={item.createdAt} actions={item.href ? [{ id: 'open', label: 'Ouvrir', type: 'redirect' }] : []} onMarkAsRead={markAsRead} onAction={(id) => { markAsRead(id); if (item.href) router.push(item.href); }} />)}
    </div>
  ) : (
    <div className='flex flex-col items-center justify-center py-16'><Icons.notification className='text-muted-foreground/40 mb-3 h-10 w-10' /><p className='text-muted-foreground text-sm'>Aucune notification enregistrée.</p></div>
  );

  return <PageContainer pageTitle='Notifications' pageDescription={`Alertes et événements liés à votre compte · ${routePrefix}.`} pageHeaderAction={unreadCount ? <Button variant='outline' size='sm' onClick={markAllAsRead}>Tout marquer comme lu</Button> : undefined}>
    <Tabs defaultValue='all'>
      <TabsList><TabsTrigger value='all'>Toutes ({notifications.length})</TabsTrigger><TabsTrigger value='unread'>Non lues ({unread.length})</TabsTrigger><TabsTrigger value='read'>Lues ({read.length})</TabsTrigger></TabsList>
      <TabsContent value='all' className='mt-4'>{renderList(notifications)}</TabsContent>
      <TabsContent value='unread' className='mt-4'>{renderList(unread)}</TabsContent>
      <TabsContent value='read' className='mt-4'>{renderList(read)}</TabsContent>
    </Tabs>
  </PageContainer>;
}
