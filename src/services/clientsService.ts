import { supabase } from '@/integrations/supabase/client';
import type { Client, ClientLocation, ClientStatus } from '@/types/database';
import { logActivity } from './activityService';

export interface ClientsQueryParams {
  search?: string;
  status?: ClientStatus | 'all';
  city?: string;
  sortBy?: 'business_name' | 'registered_at' | 'city';
  sortAsc?: boolean;
  page?: number;
  pageSize?: number;
}

export async function fetchClients(params: ClientsQueryParams = {}): Promise<{
  items: Client[];
  total: number;
}> {
  const {
    search = '',
    status = 'all',
    city = '',
    sortBy = 'business_name',
    sortAsc = true,
    page = 1,
    pageSize = 15,
  } = params;

  let query = supabase.from('clients').select('*', { count: 'exact' });

  if (status !== 'all') {
    query = query.eq('status', status);
  }
  if (city.trim()) {
    query = query.ilike('city', `%${city.trim()}%`);
  }
  if (search.trim()) {
    const q = `%${search.trim()}%`;
    query = query.or(
      `business_name.ilike.${q},contact_name.ilike.${q},email.ilike.${q},cuit.ilike.${q},city.ilike.${q}`
    );
  }

  query = query.order(sortBy, { ascending: sortAsc });

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  query = query.range(from, to);

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);

  return {
    items: (data ?? []) as Client[],
    total: count ?? 0,
  };
}

export async function fetchAllActiveClients(): Promise<Pick<Client, 'id' | 'business_name' | 'address' | 'city'>[]> {
  const { data, error } = await supabase
    .from('clients')
    .select('id, business_name, address, city')
    .eq('status', 'active')
    .order('business_name', { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as Pick<Client, 'id' | 'business_name' | 'address' | 'city'>[];
}

export async function fetchClientById(id: string): Promise<Client | null> {
  const { data, error } = await supabase.from('clients').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data as Client | null;
}

export async function createClient(
  payload: Omit<Client, 'id' | 'created_at' | 'updated_at' | 'created_by' | 'updated_by'>,
  actorId: string
): Promise<Client> {
  const { data, error } = await supabase.from('clients').insert(payload).select('*').single();
  if (error) throw new Error(error.message);
  const created = data as Client;

  await logActivity({
    actorId,
    action: 'client_created',
    entityType: 'client',
    entityId: created.id,
    clientId: created.id,
    summary: `Registró al cliente "${created.business_name}"`,
  });

  return created;
}

export async function updateClient(
  id: string,
  updates: Partial<Client>,
  actorId: string
): Promise<Client> {
  const { data, error } = await supabase
    .from('clients')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  const updated = data as Client;

  await logActivity({
    actorId,
    action: 'client_updated',
    entityType: 'client',
    entityId: updated.id,
    clientId: updated.id,
    summary: `Actualizó la ficha de "${updated.business_name}"`,
  });

  return updated;
}

export async function deleteClient(id: string, businessName: string, actorId: string): Promise<void> {
  const { error } = await supabase.from('clients').delete().eq('id', id);
  if (error) {
    if (error.message.includes('foreign key')) {
      throw new Error(
        'No se puede eliminar este cliente porque tiene proyectos, tareas o documentos asociados. Podés marcarlo como Inactivo.'
      );
    }
    throw new Error(error.message);
  }
  await logActivity({
    actorId,
    action: 'client_deleted',
    entityType: 'client',
    entityId: id,
    summary: `Eliminó al cliente "${businessName}"`,
  });
}

export async function fetchClientLocations(clientId: string): Promise<ClientLocation[]> {
  const { data, error } = await supabase
    .from('client_locations')
    .select('*')
    .eq('client_id', clientId)
    .order('is_primary', { ascending: false })
    .order('label', { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as ClientLocation[];
}

export async function createClientLocation(
  payload: Omit<ClientLocation, 'id' | 'created_at' | 'updated_at'>,
  actorId: string
): Promise<ClientLocation> {
  if (payload.is_primary) {
    await supabase
      .from('client_locations')
      .update({ is_primary: false })
      .eq('client_id', payload.client_id);
  }

  const { data, error } = await supabase
    .from('client_locations')
    .insert(payload)
    .select('*')
    .single();
  if (error) throw new Error(error.message);

  await logActivity({
    actorId,
    action: 'location_added',
    entityType: 'client_location',
    entityId: data.id,
    clientId: payload.client_id,
    summary: `Agregó la sucursal/ubicación "${payload.label}"`,
  });

  return data as ClientLocation;
}

export async function deleteClientLocation(id: string): Promise<void> {
  const { error } = await supabase.from('client_locations').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
