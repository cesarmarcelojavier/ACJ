import { supabase } from '@/integrations/supabase/client';
import type { ActivityLog } from '@/types/database';

interface LogParams {
  actorId: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  clientId?: string | null;
  projectId?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
}

export async function logActivity(params: LogParams): Promise<void> {
  const { error } = await supabase.from('activity_logs').insert({
    actor_id: params.actorId,
    action: params.action,
    entity_type: params.entityType,
    entity_id: params.entityId ?? null,
    client_id: params.clientId ?? null,
    project_id: params.projectId ?? null,
    summary: params.summary,
    metadata: params.metadata ?? {},
  });

  if (error) {
    console.warn('Error registrando actividad:', error.message);
  }
}

export async function fetchRecentActivity(limit = 15): Promise<ActivityLog[]> {
  const { data, error } = await supabase
    .from('activity_logs')
    .select('*, actor:profiles!activity_logs_actor_id_fkey(id, full_name, role)')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  return (data ?? []) as ActivityLog[];
}

export async function fetchClientActivity(clientId: string): Promise<ActivityLog[]> {
  const { data, error } = await supabase
    .from('activity_logs')
    .select('*, actor:profiles!activity_logs_actor_id_fkey(id, full_name, role)')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) throw new Error(error.message);
  return (data ?? []) as ActivityLog[];
}
