import { supabase } from '@/integrations/supabase/client';
import type { CalendarEvent } from '@/types/database';
import { logActivity } from './activityService';
import { createNotification } from './notificationsService';

export async function fetchCalendarEvents(filters?: {
  fromDate?: string;
  toDate?: string;
  clientId?: string;
  projectId?: string;
  responsibleId?: string;
}): Promise<CalendarEvent[]> {
  let query = supabase
    .from('calendar_events')
    .select(
      `*,
      client:clients!calendar_events_client_id_fkey(id, business_name),
      project:projects!calendar_events_project_id_fkey(id, name),
      responsible_user:profiles!calendar_events_responsible_user_id_fkey(id, full_name),
      members:calendar_event_members(user_id, profile:profiles!calendar_event_members_user_id_fkey(id, full_name))`
    )
    .order('event_date', { ascending: true })
    .order('start_time', { ascending: true });

  if (filters?.fromDate) query = query.gte('event_date', filters.fromDate);
  if (filters?.toDate) query = query.lte('event_date', filters.toDate);
  if (filters?.clientId) query = query.eq('client_id', filters.clientId);
  if (filters?.projectId) query = query.eq('project_id', filters.projectId);
  if (filters?.responsibleId) query = query.eq('responsible_user_id', filters.responsibleId);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as CalendarEvent[];
}

export async function createCalendarEvent(
  payload: {
    title: string;
    description?: string | null;
    event_date: string;
    start_time: string;
    end_time: string;
    event_type: CalendarEvent['event_type'];
    client_id?: string | null;
    project_id?: string | null;
    responsible_user_id: string;
    location?: string | null;
    notes?: string | null;
    status: CalendarEvent['status'];
    reminder_minutes?: number | null;
  },
  memberIds: string[],
  actorId: string
): Promise<CalendarEvent> {
  const { data, error } = await supabase
    .from('calendar_events')
    .insert(payload)
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  const event = data as CalendarEvent;

  const uniqueMembers = Array.from(new Set(memberIds.filter(Boolean)));
  if (uniqueMembers.length > 0) {
    await supabase.from('calendar_event_members').insert(
      uniqueMembers.map((uid) => ({
        event_id: event.id,
        user_id: uid,
        created_by: actorId,
      }))
    );
  }

  const notifyUsers = new Set<string>([payload.responsible_user_id, ...uniqueMembers]);
  for (const uid of notifyUsers) {
    if (uid && uid !== actorId) {
      await createNotification({
        recipient_id: uid,
        type: 'upcoming_event',
        title: 'Nuevo evento en agenda',
        description: `Se programó "${event.title}" para el ${event.event_date}.`,
        entity_type: 'event',
        entity_id: event.id,
      });
    }
  }

  await logActivity({
    actorId,
    action: 'event_created',
    entityType: 'event',
    entityId: event.id,
    clientId: event.client_id,
    projectId: event.project_id,
    summary: `Agendó "${event.title}" para el ${event.event_date}`,
  });

  return event;
}

export async function updateCalendarEvent(
  id: string,
  updates: Partial<CalendarEvent>,
  memberIds: string[] | null,
  actorId: string
): Promise<void> {
  const { data, error } = await supabase
    .from('calendar_events')
    .update(updates)
    .eq('id', id)
    .select('id, title, client_id, project_id')
    .single();

  if (error) throw new Error(error.message);

  if (memberIds !== null) {
    await supabase.from('calendar_event_members').delete().eq('event_id', id);
    const uniqueMembers = Array.from(new Set(memberIds.filter(Boolean)));
    if (uniqueMembers.length > 0) {
      await supabase.from('calendar_event_members').insert(
        uniqueMembers.map((uid) => ({
          event_id: id,
          user_id: uid,
          created_by: actorId,
        }))
      );
    }
  }

  await logActivity({
    actorId,
    action: 'event_updated',
    entityType: 'event',
    entityId: id,
    clientId: data.client_id,
    projectId: data.project_id,
    summary: `Actualizó el evento "${data.title}"`,
  });
}

export async function deleteCalendarEvent(id: string, title: string, actorId: string): Promise<void> {
  const { error } = await supabase.from('calendar_events').delete().eq('id', id);
  if (error) throw new Error(error.message);
  await logActivity({
    actorId,
    action: 'event_deleted',
    entityType: 'event',
    entityId: id,
    summary: `Eliminó el evento "${title}"`,
  });
}
