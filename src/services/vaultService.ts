import { supabase } from '@/integrations/supabase/client';
import type { VaultEntry, VaultEntryInput } from '@/types/database';
import { logActivity } from './activityService';
import { uploadPrivateFile } from './storageService';

export async function fetchVaultEntries(): Promise<VaultEntry[]> {
  const { data, error } = await supabase
    .from('vault_entries')
    .select('*')
    .is('deleted_at', null)
    .order('updated_at', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as VaultEntry[];
}

export async function fetchVaultEntryById(id: string): Promise<VaultEntry | null> {
  const { data, error } = await supabase
    .from('vault_entries')
    .select('*')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data as VaultEntry | null;
}

export async function createVaultEntry(
  input: VaultEntryInput,
  actorId: string
): Promise<VaultEntry> {
  const { data, error } = await supabase
    .from('vault_entries')
    .insert(input)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  const created = data as VaultEntry;

  await logActivity({
    actorId,
    action: 'vault_created',
    entityType: 'vault_entry',
    entityId: created.id,
    summary: `Registró la ficha "${created.site_name}" en Bóveda Segura`,
  });

  return created;
}

export async function updateVaultEntry(
  id: string,
  updates: Partial<VaultEntryInput>,
  actorId: string
): Promise<VaultEntry> {
  const { data, error } = await supabase
    .from('vault_entries')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  const updated = data as VaultEntry;

  await logActivity({
    actorId,
    action: 'vault_updated',
    entityType: 'vault_entry',
    entityId: updated.id,
    summary: `Actualizó la ficha "${updated.site_name}" en Bóveda Segura`,
  });

  return updated;
}

export async function deleteVaultEntry(
  id: string,
  siteName: string,
  actorId: string
): Promise<void> {
  const { error } = await supabase
    .from('vault_entries')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id);

  if (error) throw new Error(error.message);

  await logActivity({
    actorId,
    action: 'vault_deleted',
    entityType: 'vault_entry',
    entityId: id,
    summary: `Eliminó la ficha "${siteName}" de Bóveda Segura`,
  });
}

export async function uploadVaultImage(file: File, kind: 'qr' | 'pattern'): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('El archivo seleccionado debe ser una imagen (PNG, JPG o WEBP).');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('La imagen no debe superar los 5 MB.');
  }
  return uploadPrivateFile('vault-files', kind, file);
}

export function convertGoogleDriveImageLink(url: string): string | null {
  const driveRegex =
    /(?:https?:\/\/)?(?:drive\.google\.com\/(?:file\/d\/|open\?id=)|docs\.google\.com\/(?:file\/d\/|open\?id=))([a-zA-Z0-9_-]+)/;
  const match = url.trim().match(driveRegex);
  if (match && match[1]) {
    return `https://lh3.googleusercontent.com/d/${match[1]}`;
  }
  return null;
}

export function isExternalImageUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}
