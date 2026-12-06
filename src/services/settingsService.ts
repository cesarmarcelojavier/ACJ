import { supabase } from '@/integrations/supabase/client';
import type { CompanySettings } from '@/types/database';
import { getSignedFileUrl, uploadPrivateFile } from './storageService';

export async function fetchCompanySettings(): Promise<CompanySettings | null> {
  const { data, error } = await supabase
    .from('company_settings')
    .select('*')
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data as CompanySettings | null;
}

export async function updateCompanySettings(
  id: string,
  updates: Partial<CompanySettings>
): Promise<CompanySettings> {
  const { data, error } = await supabase
    .from('company_settings')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data as CompanySettings;
}

export async function uploadCompanyLogo(settingsId: string, file: File): Promise<string> {
  const path = await uploadPrivateFile('company-assets', 'branding', file);
  await updateCompanySettings(settingsId, { logo_storage_path: path });
  return path;
}

export async function getCompanyLogoSignedUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  try {
    return await getSignedFileUrl('company-assets', path, 3600);
  } catch {
    return null;
  }
}
