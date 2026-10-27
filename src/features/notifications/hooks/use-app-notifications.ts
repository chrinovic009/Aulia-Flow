'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export interface AppNotificationRecord {
  id: string;
  title: string;
  body: string;
  href: string | null;
  readAt: string | null;
  createdAt: string;
}

export function useAppNotifications() {
  const queryClient = useQueryClient();
  const { data: notifications = [] } = useQuery({
    queryKey: ['app-notifications'],
    refetchInterval: 30000,
    queryFn: async () => {
    const response = await fetch('/api/notifications', { cache: 'no-store' });
    if (!response.ok) throw new Error('Impossible de charger les notifications.');
    return response.json() as Promise<AppNotificationRecord[]>;
  }});
  const markOne = useMutation({
    mutationFn: async (id: string) => {
      const response = await fetch(`/api/notifications/${id}`, { method: 'PATCH' });
      if (!response.ok) throw new Error('Impossible de mettre à jour la notification.');
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['app-notifications'] })
  });
  const markAll = useMutation({
    mutationFn: async () => {
    const response = await fetch('/api/notifications', { method: 'PATCH' });
      if (!response.ok) throw new Error('Impossible de mettre à jour les notifications.');
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['app-notifications'] })
  });

  return { notifications, markAsRead: (id: string) => markOne.mutate(id), markAllAsRead: () => markAll.mutate(), unreadCount: notifications.filter((item) => !item.readAt).length };
}
