-- ============================================================================
-- ACJ Platform - Migration 003: Private Storage, Audit Triggers, RPCs
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Private Storage Buckets (NO public URLs exposed)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('company-assets', 'company-assets', FALSE, 5242880, ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']),
  ('project-files', 'project-files', FALSE, 20971520, ARRAY['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'text/plain', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']),
  ('task-files', 'task-files', FALSE, 15728640, ARRAY['image/png', 'image/jpeg', 'image/webp', 'application/pdf']),
  ('document-files', 'document-files', FALSE, 20971520, ARRAY['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
ON CONFLICT (id) DO NOTHING;

-- Safe UUID parser for storage path prefixes (avoids planner cast errors across buckets)
CREATE OR REPLACE FUNCTION public.safe_uuid(p_text TEXT)
RETURNS UUID
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  RETURN NULLIF(p_text, '')::uuid;
EXCEPTION WHEN invalid_text_representation THEN
  RETURN NULL;
END;
$$;

-- Storage RLS Policies (object path convention: <entity_uuid>/<filename>)
CREATE POLICY "company_assets_select_active"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'company-assets' AND public.is_active_user());

CREATE POLICY "company_assets_write_admin"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'company-assets' AND public.is_admin());

CREATE POLICY "company_assets_update_admin"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'company-assets' AND public.is_admin());

CREATE POLICY "company_assets_delete_admin"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'company-assets' AND public.is_admin());

CREATE POLICY "project_files_storage_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'project-files'
    AND public.is_active_user()
    AND (
      public.is_admin_or_coordinator()
      OR public.is_assigned_to_project(public.safe_uuid(split_part(name, '/', 1)))
    )
  );

CREATE POLICY "project_files_storage_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'project-files'
    AND public.is_active_user()
    AND (
      public.is_admin_or_coordinator()
      OR public.is_assigned_to_project(public.safe_uuid(split_part(name, '/', 1)))
    )
  );

CREATE POLICY "project_files_storage_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'project-files'
    AND (public.is_admin_or_coordinator() OR owner = auth.uid())
  );

CREATE POLICY "task_files_storage_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'task-files'
    AND public.is_active_user()
    AND public.can_access_task(public.safe_uuid(split_part(name, '/', 1)))
  );

CREATE POLICY "task_files_storage_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'task-files'
    AND public.is_active_user()
    AND public.can_access_task(public.safe_uuid(split_part(name, '/', 1)))
  );

CREATE POLICY "task_files_storage_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'task-files'
    AND (public.is_admin_or_coordinator() OR owner = auth.uid())
  );

CREATE POLICY "document_files_storage_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'document-files'
    AND public.is_active_user()
    AND public.can_access_document(public.safe_uuid(split_part(name, '/', 1)))
  );

CREATE POLICY "document_files_storage_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'document-files'
    AND public.is_active_user()
    AND public.can_access_document(public.safe_uuid(split_part(name, '/', 1)))
  );

CREATE POLICY "document_files_storage_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'document-files'
    AND (public.is_admin_or_coordinator() OR owner = auth.uid())
  );

-- ----------------------------------------------------------------------------
-- Generic Audit Field Trigger
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_audit_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.created_at IS NULL THEN
      NEW.created_at := NOW();
    END IF;
    IF NEW.created_by IS NULL AND auth.uid() IS NOT NULL THEN
      NEW.created_by := auth.uid();
    END IF;
    NEW.updated_at := NOW();
    IF auth.uid() IS NOT NULL THEN
      NEW.updated_by := auth.uid();
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    NEW.created_at := OLD.created_at;
    NEW.created_by := OLD.created_by;
    NEW.updated_at := NOW();
    IF auth.uid() IS NOT NULL THEN
      NEW.updated_by := auth.uid();
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Apply audit trigger to tables with full audit columns
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'profiles',
    'company_settings',
    'clients',
    'client_locations',
    'projects',
    'tasks',
    'task_comments',
    'calendar_events',
    'documents',
    'document_items'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_audit ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_audit BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_audit_fields();',
      tbl, tbl
    );
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- Prevent Privilege Escalation on Profiles
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_profile_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.is_active IS DISTINCT FROM OLD.is_active
       OR NEW.permissions_override IS DISTINCT FROM OLD.permissions_override
       OR NEW.email IS DISTINCT FROM OLD.email THEN
      RAISE EXCEPTION 'Solo el administrador puede modificar rol, estado o permisos de un usuario.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_guard ON public.profiles;
CREATE TRIGGER trg_profiles_guard
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profile_update();

-- ----------------------------------------------------------------------------
-- First-user bootstrap & Admin-created user profile sync
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile_count INTEGER;
  v_role public.user_role;
  v_full_name TEXT;
BEGIN
  SELECT COUNT(*) INTO v_profile_count FROM public.profiles;

  IF v_profile_count = 0 THEN
    -- First user in a fresh database becomes the initial Admin
    v_role := 'admin';
  ELSE
    v_role := COALESCE(
      NULLIF(NEW.raw_user_meta_data->>'role', '')::public.user_role,
      'technician'
    );
  END IF;

  v_full_name := COALESCE(
    NULLIF(NEW.raw_user_meta_data->>'full_name', ''),
    split_part(NEW.email, '@', 1)
  );

  INSERT INTO public.profiles (id, email, full_name, role, is_active)
  VALUES (NEW.id, NEW.email, v_full_name, v_role, TRUE)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

-- ----------------------------------------------------------------------------
-- Atomic Institutional Document Number Generator
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.generate_document_number(p_doc_type public.document_type)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prefix TEXT;
  v_seq BIGINT;
  v_year TEXT;
BEGIN
  IF NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Usuario no autorizado';
  END IF;

  v_year := to_char(NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires', 'YYYY');

  IF p_doc_type = 'proposed_work' THEN
    SELECT proposed_work_prefix INTO v_prefix FROM public.company_settings LIMIT 1;
    v_seq := nextval('public.seq_doc_proposed_work');
  ELSIF p_doc_type = 'quote' THEN
    SELECT quote_prefix INTO v_prefix FROM public.company_settings LIMIT 1;
    v_seq := nextval('public.seq_doc_quote');
  ELSIF p_doc_type = 'work_report' THEN
    SELECT report_prefix INTO v_prefix FROM public.company_settings LIMIT 1;
    v_seq := nextval('public.seq_doc_work_report');
  ELSE
    SELECT instruction_prefix INTO v_prefix FROM public.company_settings LIMIT 1;
    v_seq := nextval('public.seq_doc_instruction');
  END IF;

  RETURN format('%s-%s-%s', COALESCE(v_prefix, 'DOC'), v_year, lpad(v_seq::text, 5, '0'));
END;
$$;

-- ----------------------------------------------------------------------------
-- Automated Notifications & Activity Triggers
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.notify_on_task_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor UUID;
BEGIN
  v_actor := COALESCE(auth.uid(), NEW.updated_by, NEW.created_by);

  IF TG_OP = 'INSERT' THEN
    IF NEW.assigned_to IS NOT NULL AND NEW.assigned_to IS DISTINCT FROM v_actor THEN
      INSERT INTO public.notifications (recipient_id, type, title, description, entity_type, entity_id, created_by)
      VALUES (
        NEW.assigned_to,
        'task_assigned',
        'Nueva tarea asignada',
        format('Se te asignó la tarea "%s".', NEW.title),
        'task',
        NEW.id,
        v_actor
      );
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.assigned_to IS DISTINCT FROM OLD.assigned_to AND NEW.assigned_to IS NOT NULL AND NEW.assigned_to IS DISTINCT FROM v_actor THEN
      INSERT INTO public.notifications (recipient_id, type, title, description, entity_type, entity_id, created_by)
      VALUES (
        NEW.assigned_to,
        'task_assigned',
        'Tarea asignada',
        format('Se te asignó la tarea "%s".', NEW.title),
        'task',
        NEW.id,
        v_actor
      );
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status THEN
      IF NEW.assigned_to IS NOT NULL AND NEW.assigned_to IS DISTINCT FROM v_actor THEN
        INSERT INTO public.notifications (recipient_id, type, title, description, entity_type, entity_id, created_by)
        VALUES (
          NEW.assigned_to,
          'status_change',
          'Estado de tarea actualizado',
          format('La tarea "%s" cambió a estado %s.', NEW.title, NEW.status),
          'task',
          NEW.id,
          v_actor
        );
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tasks_notify ON public.tasks;
CREATE TRIGGER trg_tasks_notify
  AFTER INSERT OR UPDATE ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_task_change();

CREATE OR REPLACE FUNCTION public.notify_on_task_comment()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_task RECORD;
  v_actor UUID;
BEGIN
  v_actor := COALESCE(auth.uid(), NEW.created_by);
  SELECT t.id, t.title, t.assigned_to, p.lead_user_id
  INTO v_task
  FROM public.tasks t
  LEFT JOIN public.projects p ON p.id = t.project_id
  WHERE t.id = NEW.task_id;

  IF v_task.assigned_to IS NOT NULL AND v_task.assigned_to IS DISTINCT FROM v_actor THEN
    INSERT INTO public.notifications (recipient_id, type, title, description, entity_type, entity_id, created_by)
    VALUES (
      v_task.assigned_to,
      'new_comment',
      CASE WHEN NEW.is_difficulty THEN 'Dificultad reportada en tarea' ELSE 'Nuevo comentario en tarea' END,
      format('Comentario en "%s": %s', v_task.title, left(NEW.content, 120)),
      'task',
      v_task.id,
      v_actor
    );
  END IF;

  IF v_task.lead_user_id IS NOT NULL
     AND v_task.lead_user_id IS DISTINCT FROM v_actor
     AND v_task.lead_user_id IS DISTINCT FROM v_task.assigned_to THEN
    INSERT INTO public.notifications (recipient_id, type, title, description, entity_type, entity_id, created_by)
    VALUES (
      v_task.lead_user_id,
      'new_comment',
      CASE WHEN NEW.is_difficulty THEN 'Dificultad reportada en tarea' ELSE 'Nuevo comentario en tarea' END,
      format('Comentario en "%s": %s', v_task.title, left(NEW.content, 120)),
      'task',
      v_task.id,
      v_actor
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_task_comments_notify ON public.task_comments;
CREATE TRIGGER trg_task_comments_notify
  AFTER INSERT ON public.task_comments
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_task_comment();

-- ----------------------------------------------------------------------------
-- Periodic / On-Demand Reminder Sync for Due Tasks & Upcoming Events
-- Called cleanly on session load without duplicating notifications per day
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sync_user_reminders()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_today DATE := (NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
  v_count INTEGER := 0;
  v_inserted INTEGER := 0;
BEGIN
  IF v_uid IS NULL OR NOT public.is_active_user() THEN
    RETURN 0;
  END IF;

  -- Overdue tasks assigned to current user (one reminder per task per day)
  INSERT INTO public.notifications (recipient_id, type, title, description, entity_type, entity_id)
  SELECT
    v_uid,
    'task_overdue',
    'Tarea vencida',
    format('La tarea "%s" venció el %s.', t.title, to_char(t.due_date, 'DD/MM/YYYY')),
    'task',
    t.id
  FROM public.tasks t
  WHERE t.assigned_to = v_uid
    AND t.status NOT IN ('completed', 'cancelled')
    AND t.due_date IS NOT NULL
    AND t.due_date < v_today
    AND NOT EXISTS (
      SELECT 1 FROM public.notifications n
      WHERE n.recipient_id = v_uid
        AND n.type = 'task_overdue'
        AND n.entity_id = t.id
        AND (n.created_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date = v_today
    );
  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  v_count := v_count + v_inserted;

  -- Tasks due today or within next 2 days
  INSERT INTO public.notifications (recipient_id, type, title, description, entity_type, entity_id)
  SELECT
    v_uid,
    'task_due_soon',
    'Tarea próxima a vencer',
    format('La tarea "%s" vence el %s.', t.title, to_char(t.due_date, 'DD/MM/YYYY')),
    'task',
    t.id
  FROM public.tasks t
  WHERE t.assigned_to = v_uid
    AND t.status NOT IN ('completed', 'cancelled')
    AND t.due_date IS NOT NULL
    AND t.due_date >= v_today
    AND t.due_date <= v_today + 2
    AND NOT EXISTS (
      SELECT 1 FROM public.notifications n
      WHERE n.recipient_id = v_uid
        AND n.type = 'task_due_soon'
        AND n.entity_id = t.id
        AND (n.created_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date = v_today
    );
  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  v_count := v_count + v_inserted;

  -- Upcoming calendar events today or tomorrow
  INSERT INTO public.notifications (recipient_id, type, title, description, entity_type, entity_id)
  SELECT
    v_uid,
    'upcoming_event',
    'Evento próximo en agenda',
    format('"%s" programado para el %s a las %s.', ce.title, to_char(ce.event_date, 'DD/MM/YYYY'), to_char(ce.start_time, 'HH24:MI')),
    'event',
    ce.id
  FROM public.calendar_events ce
  WHERE ce.status = 'scheduled'
    AND ce.event_date BETWEEN v_today AND v_today + 1
    AND (
      ce.responsible_user_id = v_uid
      OR EXISTS (
        SELECT 1 FROM public.calendar_event_members cem
        WHERE cem.event_id = ce.id AND cem.user_id = v_uid
      )
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.notifications n
      WHERE n.recipient_id = v_uid
        AND n.type = 'upcoming_event'
        AND n.entity_id = ce.id
        AND (n.created_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date = v_today
    );
  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  v_count := v_count + v_inserted;

  RETURN v_count;
END;
$$;
