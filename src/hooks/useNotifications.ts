import { useCallback, useEffect } from 'react';
import { notificationService } from '../services/notification.service';
import type { Notification } from '../types/database';
import { useAsyncState } from './useAsyncState';

export function useNotifications(userId?: string) {
  const { data, setData, loading, error, isEmpty, execute } = useAsyncState<Notification[]>([]);

  const reload = useCallback(() => {
    return execute(() => notificationService.listMyNotifications());
  }, [execute]);

  useEffect(() => {
    if (!userId) return;
    void reload();

    const channel = notificationService.subscribeToNotifications(userId, (incoming) => {
      setData((prev) => [incoming, ...(prev ?? [])]);
    });

    return () => {
      void channel.unsubscribe();
    };
  }, [userId, reload, setData]);

  const markAsRead = useCallback(
    async (id: string) => {
      await notificationService.markAsRead(id);
      setData((prev) =>
        (prev ?? []).map((item) => (item.id === id ? { ...item, is_read: true } : item))
      );
    },
    [setData]
  );

  const unreadCount = (data ?? []).filter((n) => !n.is_read).length;

  return {
    notifications: data ?? [],
    unreadCount,
    loading,
    error,
    isEmpty,
    reload,
    markAsRead,
    markAllAsRead: notificationService.markAllAsRead,
  };
}
