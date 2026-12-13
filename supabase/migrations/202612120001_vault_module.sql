-- ============================================================================
-- ACJ Platform - Migration 006: Bóveda Segura (Credenciales técnicas DVR/XVR)
-- Acceso habilitado para todos los usuarios activos autenticados (existentes y nuevos).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.vault_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_name TEXT NOT NULL,
  address TEXT,
  channels_count INTEGER CHECK (channels_count IS NULL OR (channels_count >= 1 AND channels_count <= 256)),
  serial_number TEXT,
  installation_date DATE,
  qr_image_path TEXT,
  pattern_image_path TEXT,
  admin_user TEXT,
  admin_password TEXT,
  user1 TEXT,
  password1 TEXT,
  user2 TEXT,
  password2 TEXT,
  notes TEXT,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_vault_entries_active_updated
  ON public.vault_entries(updated_at DESC)
  WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS trg_vault_entries_audit ON public.vault_entries;
CREATE TRIGGER trg_vault_entries_audit
  BEFORE INSERT OR UPDATE ON public.vault_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.set_audit_fields();

ALTER TABLE public.vault_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "vault_entries_select_active" ON public.vault_entries;
CREATE POLICY "vault_entries_select_active"
  ON public.vault_entries FOR SELECT
  TO authenticated
  USING (public.is_active_user() AND deleted_at IS NULL);

DROP POLICY IF EXISTS "vault_entries_insert_active" ON public.vault_entries;
CREATE POLICY "vault_entries_insert_active"
  ON public.vault_entries FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_user());

DROP POLICY IF EXISTS "vault_entries_update_active" ON public.vault_entries;
CREATE POLICY "vault_entries_update_active"
  ON public.vault_entries FOR UPDATE
  TO authenticated
  USING (public.is_active_user())
  WITH CHECK (public.is_active_user());

DROP POLICY IF EXISTS "vault_entries_delete_admin" ON public.vault_entries;
CREATE POLICY "vault_entries_delete_admin"
  ON public.vault_entries FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Bucket privado para imágenes de QR y patrón de desbloqueo
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'vault-files',
  'vault-files',
  FALSE,
  5242880,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "vault_files_storage_select" ON storage.objects;
CREATE POLICY "vault_files_storage_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'vault-files' AND public.is_active_user());

DROP POLICY IF EXISTS "vault_files_storage_insert" ON storage.objects;
CREATE POLICY "vault_files_storage_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'vault-files' AND public.is_active_user());

DROP POLICY IF EXISTS "vault_files_storage_delete" ON storage.objects;
CREATE POLICY "vault_files_storage_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'vault-files' AND public.is_active_user());
