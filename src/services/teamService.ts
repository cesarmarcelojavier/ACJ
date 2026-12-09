import { supabase } from '@/integrations/supabase/client';
import type { PermissionsOverride, Profile, UserRole } from '@/types/database';
import { logActivity } from './activityService';

export async function fetchTeamMembers(): Promise<Profile[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('is_active', { ascending: false })
    .order('full_name', { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as Profile[];
}

export async function fetchActiveTeamOptions(): Promise<Pick<Profile, 'id' | 'full_name' | 'role'>[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, role')
    .eq('is_active', true)
    .order('full_name', { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as Pick<Profile, 'id' | 'full_name' | 'role'>[];
}

export async function updateMemberRoleAndPermissions(
  userId: string,
  updates: {
    role?: UserRole;
    permissions_override?: PermissionsOverride;
    job_title?: string | null;
    phone?: string | null;
  },
  actorId: string
): Promise<Profile> {
  const { data, error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', userId)
    .select('*')
    .single();

  if (error) throw new Error(error.message);

  await logActivity({
    actorId,
    action: 'member_updated',
    entityType: 'profile',
    entityId: userId,
    summary: `Actualizó rol/permisos de ${(data as Profile).full_name}`,
  });

  return data as Profile;
}

export async function adminCreateOrInviteUser(payload: {
  action: 'create_user' | 'invite_user' | 'set_active';
  email?: string;
  password?: string;
  full_name?: string;
  phone?: string;
  job_title?: string;
  role?: UserRole;
  user_id?: string;
  is_active?: boolean;
}): Promise<void> {
  const { data, error } = await supabase.functions.invoke('admin-users', {
    body: payload,
  });

  if (error) {
    // Fallback para activar/desactivar perfil directamente por RLS si la Edge Function no está desplegada
    if (payload.action === 'set_active' && payload.user_id && typeof payload.is_active === 'boolean') {
      const { error: fallbackErr } = await supabase
        .from('profiles')
        .update({ is_active: payload.is_active })
        .eq('id', payload.user_id);
      if (!fallbackErr) return;
    }

    let detailedMsg = error.message;
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      try {
        const body = (await ctx.json()) as { error?: string };
        if (body?.error) detailedMsg = body.error;
      } catch {
        // ignore parse failure
      }
    }
    throw new Error(
      detailedMsg === error.message
        ? `No se pudo invocar la función de administración de usuarios (${detailedMsg}). Verificá que la Edge Function "admin-users" esté desplegada en Supabase.`
        : detailedMsg
    );
  }
  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new Error(String(data.error));
  }
}
