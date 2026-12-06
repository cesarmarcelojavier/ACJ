import { supabase } from '@/integrations/supabase/client';
import type { NotificationRecord } from '@/types/database';

export async function fetchNotifications(limit = 50): Promise<NotificationRecord[]> {
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  return (data ?? []) as NotificationRecord[];
}

export async function fetchUnreadCount(userId: string): Promise<number> {
  const { count, error } = await supabase
    .from('notifications')
    .select('*', { count: 'exact', head: true })
    .eq('recipient_id', userId)
    .eq('is_read', false);

  if (error) return 0;
  return count ?? 0;
}

export async function markNotificationRead(id: string): Promise<void> {
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('id', id);

  if (error) throw new Error(error.message);
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('recipient_id', userId)
    .eq('is_read', false);

  if (error) throw new Error(error.message);
}

export async function syncDueReminders(): Promise<void> {
  const { error } = await supabase.rpc('sync_user_reminders');
  if (error) {
    console.warn('No se pudieron sincronizar recordatorios:', error.message);
  }
}

export async function createNotification(input: {
  recipient_id: string;
  type: string;
  title: string;
  description: string;
  entity_type?: string;
  entity_id?: string;
}): Promise<void> {
  const { error } = await supabase.from('notifications').insert({
    recipient_id: input.recipient_id,
    type: input.type,
    title: input.title,
    description: input.description,
    entity_type: input.entity_type ?? null,
    entity_id: input.entity_id ?? null,
  });
  if (error) {
    console.warn('Error creando notificación:', error.message);
  }
}
