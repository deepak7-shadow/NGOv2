import { getSupabaseClient } from '../lib/supabase';
import type { Notification } from '../types/database';

export const notificationService = {
  async listMyNotifications(limit = 50): Promise<Notification[]> {
    const supabase = getSupabaseClient();
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) return [];

    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userRes.user.id)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return (data ?? []) as Notification[];
  },

  async markAsRead(notificationId: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', notificationId);

    if (error) throw error;
  },

  async markAllAsRead(): Promise<void> {
    const supabase = getSupabaseClient();
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) return;

    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', userRes.user.id)
      .eq('is_read', false);

    if (error) throw error;
  },

  subscribeToNotifications(userId: string, onNotification: (n: Notification) => void) {
    const supabase = getSupabaseClient();
    return supabase
      .channel(`notifications:${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => onNotification(payload.new as Notification)
      )
      .subscribe();
  },
};
