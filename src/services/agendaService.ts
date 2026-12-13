import { supabase } from '@/integrations/supabase/client';
import type { CalendarEvent, EventPaymentStatus } from '@/types/database';
import { formatDateAR, getTodayArgentinaISO } from '@/utils/date';
import { logActivity } from './activityService';
import { createNotification } from './notificationsService';

export interface ConfirmWeeklyAgendaResult {
  id: string | null;
  recipients: string[];
  weeklyCount: number;
  unpaidCount: number;
}

export async function confirmWeeklyAgenda(params: {
  weekStart: string;
  weekEnd: string;
  actorId: string;
}): Promise<ConfirmWeeklyAgendaResult> {
  const { data, error } = await supabase.functions.invoke('notify-agenda-update', {
    body: {
      action: 'confirm_weekly_agenda',
      weekStart: params.weekStart,
      weekEnd: params.weekEnd,
    },
  });

  if (error) {
    let detailedMsg = error.message;
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      try {
        const body = (await ctx.json()) as { error?: string };
        if (body?.error) detailedMsg = body.error;
      } catch {
        // ignorar si la respuesta no es JSON
      }
    }
    throw new Error(
      detailedMsg === error.message
        ? `No se pudo enviar la confirmación de agenda (${detailedMsg}). Verificá que la Edge Function "notify-agenda-update" y RESEND_API_KEY estén configuradas en Supabase.`
        : detailedMsg
    );
  }

  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new Error(String(data.error));
  }

  const result = (data ?? {}) as Partial<ConfirmWeeklyAgendaResult>;

  await logActivity({
    actorId: params.actorId,
    action: 'agenda_confirmed',
    entityType: 'event',
    entityId: params.actorId,
    summary: `Confirmó la agenda semanal del ${formatDateAR(params.weekStart)} al ${formatDateAR(params.weekEnd)}`,
  });

  return {
    id: result.id ?? null,
    recipients: Array.isArray(result.recipients) ? result.recipients : [],
    weeklyCount: typeof result.weeklyCount === 'number' ? result.weeklyCount : 0,
    unpaidCount: typeof result.unpaidCount === 'number' ? result.unpaidCount : 0,
  };
}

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

export async function fetchUnpaidCompletedEvents(filters?: {
  clientId?: string;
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
    .eq('status', 'completed')
    .eq('payment_status', 'pending')
    .order('finished_date', { ascending: true, nullsFirst: false })
    .order('event_date', { ascending: true });

  if (filters?.clientId) query = query.eq('client_id', filters.clientId);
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
    finished_date?: string | null;
    payment_status?: EventPaymentStatus;
    paid_at?: string | null;
    paid_by?: string | null;
    rescheduled_from_date?: string | null;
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

export async function rescheduleCalendarEvent(
  ev: CalendarEvent,
  params: {
    newDate: string;
    startTime: string;
    endTime: string;
    note?: string;
  },
  actorId: string
): Promise<void> {
  const mergedNotes = params.note?.trim()
    ? [ev.notes, `Reprogramado desde ${ev.event_date}: ${params.note.trim()}`]
        .filter(Boolean)
        .join('\n')
    : ev.notes;

  const { error } = await supabase
    .from('calendar_events')
    .update({
      event_date: params.newDate,
      start_time: params.startTime,
      end_time: params.endTime,
      status: 'rescheduled',
      rescheduled_from_date: ev.event_date,
      notes: mergedNotes || null,
    })
    .eq('id', ev.id);

  if (error) throw new Error(error.message);

  await logActivity({
    actorId,
    action: 'event_rescheduled',
    entityType: 'event',
    entityId: ev.id,
    clientId: ev.client_id,
    projectId: ev.project_id,
    summary: `Reprogramó "${ev.title}" del ${ev.event_date} al ${params.newDate}`,
  });
}

export async function markEventInProgress(ev: CalendarEvent, actorId: string): Promise<void> {
  const { error } = await supabase
    .from('calendar_events')
    .update({ status: 'in_progress' })
    .eq('id', ev.id);

  if (error) throw new Error(error.message);

  await logActivity({
    actorId,
    action: 'event_in_progress',
    entityType: 'event',
    entityId: ev.id,
    clientId: ev.client_id,
    projectId: ev.project_id,
    summary: `Marcó "${ev.title}" como En curso`,
  });
}

export async function finalizeCalendarEvent(
  ev: CalendarEvent,
  isPaid: boolean,
  actorId: string
): Promise<void> {
  const todayISO = getTodayArgentinaISO();
  const nowISO = new Date().toISOString();

  const { error } = await supabase
    .from('calendar_events')
    .update({
      status: 'completed',
      finished_date: ev.finished_date || todayISO,
      payment_status: isPaid ? 'paid' : 'pending',
      paid_at: isPaid ? nowISO : null,
      paid_by: isPaid ? actorId : null,
    })
    .eq('id', ev.id);

  if (error) throw new Error(error.message);

  await logActivity({
    actorId,
    action: 'event_completed',
    entityType: 'event',
    entityId: ev.id,
    clientId: ev.client_id,
    projectId: ev.project_id,
    summary: `Finalizó "${ev.title}" (${isPaid ? 'Pagado' : 'Pendiente de cobro'})`,
  });
}

export async function markEventPaymentPaid(ev: CalendarEvent, actorId: string): Promise<void> {
  const nowISO = new Date().toISOString();

  const { error } = await supabase
    .from('calendar_events')
    .update({
      payment_status: 'paid',
      paid_at: nowISO,
      paid_by: actorId,
    })
    .eq('id', ev.id);

  if (error) throw new Error(error.message);

  await logActivity({
    actorId,
    action: 'event_paid',
    entityType: 'event',
    entityId: ev.id,
    clientId: ev.client_id,
    projectId: ev.project_id,
    summary: `Registró el cobro de "${ev.title}" (Pagado)`,
  });
}
