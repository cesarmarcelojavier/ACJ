-- ============================================================================
-- ACJ Platform - Migration 004: Shared Team Visibility & Profile Sync Fix
-- Ejecutar en Supabase SQL Editor para habilitar visibilidad compartida entre
-- todos los usuarios activos del equipo y sincronizar usuarios de auth.users.
-- ============================================================================

-- 1. Asegurar que todos los usuarios existentes en auth.users tengan perfil en public.profiles
INSERT INTO public.profiles (id, email, full_name, role, is_active)
SELECT
  u.id,
  COALESCE(u.email, u.id::text || '@sin-email.local'),
  COALESCE(NULLIF(u.raw_user_meta_data->>'full_name', ''), split_part(COALESCE(u.email, 'usuario'), '@', 1)),
  CASE
    WHEN (SELECT COUNT(*) FROM public.profiles) = 0 THEN 'admin'::public.user_role
    ELSE COALESCE(NULLIF(u.raw_user_meta_data->>'role', '')::public.user_role, 'technician'::public.user_role)
  END,
  TRUE
FROM auth.users u
WHERE NOT EXISTS (
  SELECT 1 FROM public.profiles p WHERE p.id = u.id
)
ON CONFLICT (id) DO NOTHING;

-- 2. Actualizar valor por defecto y permisos existentes para visibilidad compartida
ALTER TABLE public.profiles
  ALTER COLUMN permissions_override SET DEFAULT '{
    "can_create_reports": true,
    "can_view_all_clients": true,
    "can_view_quotes": true
  }'::jsonb;

UPDATE public.profiles
SET permissions_override = permissions_override
  || '{"can_view_all_clients": true, "can_view_quotes": true}'::jsonb
WHERE role = 'technician';

-- 3. Actualizar funciones de acceso para visibilidad compartida del equipo activo
CREATE OR REPLACE FUNCTION public.can_access_task(p_task_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.tasks t
    WHERE t.id = p_task_id
      AND public.is_active_user()
  );
$$;

CREATE OR REPLACE FUNCTION public.can_access_client(p_client_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_admin_or_coordinator()
    OR EXISTS (
      SELECT 1 FROM public.profiles pr
      WHERE pr.id = auth.uid()
        AND pr.is_active = TRUE
        AND COALESCE((pr.permissions_override->>'can_view_all_clients')::boolean, TRUE) = TRUE
    )
    OR EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.client_id = p_client_id AND public.is_assigned_to_project(p.id)
    )
    OR EXISTS (
      SELECT 1 FROM public.tasks t
      WHERE t.client_id = p_client_id AND t.assigned_to = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.calendar_events ce
      WHERE ce.client_id = p_client_id
        AND (
          ce.responsible_user_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.calendar_event_members cem
            WHERE cem.event_id = ce.id AND cem.user_id = auth.uid()
          )
        )
    );
$$;

CREATE OR REPLACE FUNCTION public.can_access_event(p_event_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_active_user();
$$;

CREATE OR REPLACE FUNCTION public.can_access_document(p_document_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.documents d
    WHERE d.id = p_document_id
      AND public.is_active_user()
      AND (
        public.is_admin_or_coordinator()
        OR d.doc_type <> 'quote'
        OR d.created_by = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.profiles pr
          WHERE pr.id = auth.uid()
            AND COALESCE((pr.permissions_override->>'can_view_quotes')::boolean, TRUE) = TRUE
        )
      )
  );
$$;

-- 4. Actualizar políticas SELECT de proyectos, miembros, archivos, tareas, documentos y actividad
DROP POLICY IF EXISTS "projects_select_authorized" ON public.projects;
CREATE POLICY "projects_select_authorized"
  ON public.projects FOR SELECT
  TO authenticated
  USING (public.is_active_user());

DROP POLICY IF EXISTS "project_members_select_authorized" ON public.project_members;
CREATE POLICY "project_members_select_authorized"
  ON public.project_members FOR SELECT
  TO authenticated
  USING (public.is_active_user());

DROP POLICY IF EXISTS "project_files_select_authorized" ON public.project_files;
CREATE POLICY "project_files_select_authorized"
  ON public.project_files FOR SELECT
  TO authenticated
  USING (public.is_active_user());

DROP POLICY IF EXISTS "tasks_select_authorized" ON public.tasks;
CREATE POLICY "tasks_select_authorized"
  ON public.tasks FOR SELECT
  TO authenticated
  USING (public.is_active_user());

DROP POLICY IF EXISTS "documents_select_authorized" ON public.documents;
CREATE POLICY "documents_select_authorized"
  ON public.documents FOR SELECT
  TO authenticated
  USING (
    public.is_active_user()
    AND (
      public.is_admin_or_coordinator()
      OR doc_type <> 'quote'
      OR created_by = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.profiles pr
        WHERE pr.id = auth.uid()
          AND COALESCE((pr.permissions_override->>'can_view_quotes')::boolean, TRUE) = TRUE
      )
    )
  );

DROP POLICY IF EXISTS "documents_insert_authorized" ON public.documents;
CREATE POLICY "documents_insert_authorized"
  ON public.documents FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin_or_coordinator()
    OR (
      public.is_active_user()
      AND doc_type = 'work_report'
      AND EXISTS (
        SELECT 1 FROM public.profiles pr
        WHERE pr.id = auth.uid()
          AND COALESCE((pr.permissions_override->>'can_create_reports')::boolean, TRUE) = TRUE
      )
    )
  );

DROP POLICY IF EXISTS "activity_logs_select_authorized" ON public.activity_logs;
CREATE POLICY "activity_logs_select_authorized"
  ON public.activity_logs FOR SELECT
  TO authenticated
  USING (public.is_active_user());

-- 5. Permitir lectura de archivos en Storage privado a todos los usuarios activos autorizados
DROP POLICY IF EXISTS "project_files_storage_select" ON storage.objects;
CREATE POLICY "project_files_storage_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'project-files' AND public.is_active_user());

DROP POLICY IF EXISTS "task_files_storage_select" ON storage.objects;
CREATE POLICY "task_files_storage_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'task-files' AND public.is_active_user());
