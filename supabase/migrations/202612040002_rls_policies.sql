-- ============================================================================
-- ACJ Platform - Migration 002: Security Helpers & Row Level Security (RLS)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Helper Functions (SECURITY DEFINER with safe search_path)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role
  FROM public.profiles
  WHERE id = auth.uid()
    AND is_active = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() = 'admin', FALSE);
$$;

CREATE OR REPLACE FUNCTION public.is_admin_or_coordinator()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() IN ('admin', 'coordinator'), FALSE);
$$;

CREATE OR REPLACE FUNCTION public.is_assigned_to_project(p_project_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.projects p
    WHERE p.id = p_project_id
      AND (
        p.lead_user_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.project_members pm
          WHERE pm.project_id = p.id AND pm.user_id = auth.uid()
        )
        OR EXISTS (
          SELECT 1 FROM public.tasks t
          WHERE t.project_id = p.id AND t.assigned_to = auth.uid()
        )
      )
  );
$$;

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
      AND (
        public.is_admin_or_coordinator()
        OR t.assigned_to = auth.uid()
        OR public.is_assigned_to_project(t.project_id)
      )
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
        AND COALESCE((pr.permissions_override->>'can_view_all_clients')::boolean, FALSE) = TRUE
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
  SELECT
    public.is_admin_or_coordinator()
    OR EXISTS (
      SELECT 1 FROM public.calendar_events ce
      WHERE ce.id = p_event_id
        AND (
          ce.responsible_user_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.calendar_event_members cem
            WHERE cem.event_id = ce.id AND cem.user_id = auth.uid()
          )
        )
    );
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
      AND (
        public.is_admin_or_coordinator()
        OR (
          public.is_active_user()
          AND (
            d.created_by = auth.uid()
            OR (d.project_id IS NOT NULL AND public.is_assigned_to_project(d.project_id))
            OR (
              d.doc_type = 'instruction'
              AND (d.client_id IS NULL OR public.can_access_client(d.client_id))
            )
          )
          AND (
            d.doc_type <> 'quote'
            OR EXISTS (
              SELECT 1 FROM public.profiles pr
              WHERE pr.id = auth.uid()
                AND COALESCE((pr.permissions_override->>'can_view_quotes')::boolean, FALSE) = TRUE
            )
          )
        )
      )
  );
$$;

-- ----------------------------------------------------------------------------
-- Enable RLS on all tables
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_event_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- Profiles Policies
-- ----------------------------------------------------------------------------
CREATE POLICY "profiles_select_active"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (public.is_active_user() OR id = auth.uid());

CREATE POLICY "profiles_insert_admin"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "profiles_update_admin_or_self"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (public.is_admin() OR (id = auth.uid() AND public.is_active_user()))
  WITH CHECK (public.is_admin() OR (id = auth.uid() AND public.is_active_user()));

CREATE POLICY "profiles_delete_admin"
  ON public.profiles FOR DELETE
  TO authenticated
  USING (public.is_admin() AND id <> auth.uid());

-- ----------------------------------------------------------------------------
-- Company Settings Policies
-- ----------------------------------------------------------------------------
CREATE POLICY "company_settings_select_active"
  ON public.company_settings FOR SELECT
  TO authenticated
  USING (public.is_active_user());

CREATE POLICY "company_settings_update_admin"
  ON public.company_settings FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "company_settings_insert_admin"
  ON public.company_settings FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- Clients & Client Locations Policies
-- ----------------------------------------------------------------------------
CREATE POLICY "clients_select_authorized"
  ON public.clients FOR SELECT
  TO authenticated
  USING (public.is_active_user() AND public.can_access_client(id));

CREATE POLICY "clients_insert_mgmt"
  ON public.clients FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin_or_coordinator());

CREATE POLICY "clients_update_mgmt"
  ON public.clients FOR UPDATE
  TO authenticated
  USING (public.is_admin_or_coordinator())
  WITH CHECK (public.is_admin_or_coordinator());

CREATE POLICY "clients_delete_admin"
  ON public.clients FOR DELETE
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "client_locations_select_authorized"
  ON public.client_locations FOR SELECT
  TO authenticated
  USING (public.is_active_user() AND public.can_access_client(client_id));

CREATE POLICY "client_locations_insert_mgmt"
  ON public.client_locations FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin_or_coordinator());

CREATE POLICY "client_locations_update_mgmt"
  ON public.client_locations FOR UPDATE
  TO authenticated
  USING (public.is_admin_or_coordinator())
  WITH CHECK (public.is_admin_or_coordinator());

CREATE POLICY "client_locations_delete_mgmt"
  ON public.client_locations FOR DELETE
  TO authenticated
  USING (public.is_admin_or_coordinator());

-- ----------------------------------------------------------------------------
-- Projects, Members & Files Policies
-- ----------------------------------------------------------------------------
CREATE POLICY "projects_select_authorized"
  ON public.projects FOR SELECT
  TO authenticated
  USING (
    public.is_active_user()
    AND (public.is_admin_or_coordinator() OR public.is_assigned_to_project(id))
  );

CREATE POLICY "projects_insert_mgmt"
  ON public.projects FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin_or_coordinator());

CREATE POLICY "projects_update_mgmt"
  ON public.projects FOR UPDATE
  TO authenticated
  USING (public.is_admin_or_coordinator())
  WITH CHECK (public.is_admin_or_coordinator());

CREATE POLICY "projects_delete_admin"
  ON public.projects FOR DELETE
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "project_members_select_authorized"
  ON public.project_members FOR SELECT
  TO authenticated
  USING (
    public.is_active_user()
    AND (public.is_admin_or_coordinator() OR public.is_assigned_to_project(project_id))
  );

CREATE POLICY "project_members_write_mgmt"
  ON public.project_members FOR ALL
  TO authenticated
  USING (public.is_admin_or_coordinator())
  WITH CHECK (public.is_admin_or_coordinator());

CREATE POLICY "project_files_select_authorized"
  ON public.project_files FOR SELECT
  TO authenticated
  USING (
    public.is_active_user()
    AND (public.is_admin_or_coordinator() OR public.is_assigned_to_project(project_id))
  );

CREATE POLICY "project_files_insert_authorized"
  ON public.project_files FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_active_user()
    AND (public.is_admin_or_coordinator() OR public.is_assigned_to_project(project_id))
  );

CREATE POLICY "project_files_delete_mgmt"
  ON public.project_files FOR DELETE
  TO authenticated
  USING (public.is_admin_or_coordinator() OR created_by = auth.uid());

-- ----------------------------------------------------------------------------
-- Tasks, Comments & Files Policies
-- ----------------------------------------------------------------------------
CREATE POLICY "tasks_select_authorized"
  ON public.tasks FOR SELECT
  TO authenticated
  USING (public.is_active_user() AND public.can_access_task(id));

CREATE POLICY "tasks_insert_mgmt"
  ON public.tasks FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin_or_coordinator());

CREATE POLICY "tasks_update_authorized"
  ON public.tasks FOR UPDATE
  TO authenticated
  USING (
    public.is_active_user()
    AND (public.is_admin_or_coordinator() OR assigned_to = auth.uid())
  )
  WITH CHECK (
    public.is_active_user()
    AND (public.is_admin_or_coordinator() OR assigned_to = auth.uid())
  );

CREATE POLICY "tasks_delete_mgmt"
  ON public.tasks FOR DELETE
  TO authenticated
  USING (public.is_admin_or_coordinator());

CREATE POLICY "task_comments_select_authorized"
  ON public.task_comments FOR SELECT
  TO authenticated
  USING (public.is_active_user() AND public.can_access_task(task_id));

CREATE POLICY "task_comments_insert_authorized"
  ON public.task_comments FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_user() AND public.can_access_task(task_id));

CREATE POLICY "task_comments_update_author"
  ON public.task_comments FOR UPDATE
  TO authenticated
  USING (public.is_admin_or_coordinator() OR created_by = auth.uid())
  WITH CHECK (public.is_admin_or_coordinator() OR created_by = auth.uid());

CREATE POLICY "task_comments_delete_author"
  ON public.task_comments FOR DELETE
  TO authenticated
  USING (public.is_admin_or_coordinator() OR created_by = auth.uid());

CREATE POLICY "task_files_select_authorized"
  ON public.task_files FOR SELECT
  TO authenticated
  USING (public.is_active_user() AND public.can_access_task(task_id));

CREATE POLICY "task_files_insert_authorized"
  ON public.task_files FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_user() AND public.can_access_task(task_id));

CREATE POLICY "task_files_delete_authorized"
  ON public.task_files FOR DELETE
  TO authenticated
  USING (public.is_admin_or_coordinator() OR created_by = auth.uid());

-- ----------------------------------------------------------------------------
-- Calendar Events & Members Policies
-- ----------------------------------------------------------------------------
CREATE POLICY "calendar_events_select_authorized"
  ON public.calendar_events FOR SELECT
  TO authenticated
  USING (public.is_active_user() AND public.can_access_event(id));

CREATE POLICY "calendar_events_insert_mgmt"
  ON public.calendar_events FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin_or_coordinator());

CREATE POLICY "calendar_events_update_authorized"
  ON public.calendar_events FOR UPDATE
  TO authenticated
  USING (
    public.is_admin_or_coordinator()
    OR (public.is_active_user() AND responsible_user_id = auth.uid())
  )
  WITH CHECK (
    public.is_admin_or_coordinator()
    OR (public.is_active_user() AND responsible_user_id = auth.uid())
  );

CREATE POLICY "calendar_events_delete_mgmt"
  ON public.calendar_events FOR DELETE
  TO authenticated
  USING (public.is_admin_or_coordinator());

CREATE POLICY "calendar_event_members_select_authorized"
  ON public.calendar_event_members FOR SELECT
  TO authenticated
  USING (public.is_active_user() AND public.can_access_event(event_id));

CREATE POLICY "calendar_event_members_write_mgmt"
  ON public.calendar_event_members FOR ALL
  TO authenticated
  USING (public.is_admin_or_coordinator())
  WITH CHECK (public.is_admin_or_coordinator());

-- ----------------------------------------------------------------------------
-- Documents, Versions, Items, Photos & Files Policies
-- ----------------------------------------------------------------------------
CREATE POLICY "documents_select_authorized"
  ON public.documents FOR SELECT
  TO authenticated
  USING (public.can_access_document(id));

CREATE POLICY "documents_insert_authorized"
  ON public.documents FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin_or_coordinator()
    OR (
      public.is_active_user()
      AND doc_type = 'work_report'
      AND (project_id IS NULL OR public.is_assigned_to_project(project_id))
      AND EXISTS (
        SELECT 1 FROM public.profiles pr
        WHERE pr.id = auth.uid()
          AND COALESCE((pr.permissions_override->>'can_create_reports')::boolean, TRUE) = TRUE
      )
    )
  );

CREATE POLICY "documents_update_authorized"
  ON public.documents FOR UPDATE
  TO authenticated
  USING (
    public.is_admin_or_coordinator()
    OR (
      public.is_active_user()
      AND doc_type = 'work_report'
      AND created_by = auth.uid()
      AND status = 'draft'
    )
  )
  WITH CHECK (
    public.is_admin_or_coordinator()
    OR (
      public.is_active_user()
      AND doc_type = 'work_report'
      AND created_by = auth.uid()
    )
  );

CREATE POLICY "documents_delete_admin"
  ON public.documents FOR DELETE
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "document_versions_select_authorized"
  ON public.document_versions FOR SELECT
  TO authenticated
  USING (public.can_access_document(document_id));

CREATE POLICY "document_versions_insert_authorized"
  ON public.document_versions FOR INSERT
  TO authenticated
  WITH CHECK (public.can_access_document(document_id));

CREATE POLICY "document_items_select_authorized"
  ON public.document_items FOR SELECT
  TO authenticated
  USING (public.can_access_document(document_id));

CREATE POLICY "document_items_write_mgmt"
  ON public.document_items FOR ALL
  TO authenticated
  USING (public.is_admin_or_coordinator())
  WITH CHECK (public.is_admin_or_coordinator());

CREATE POLICY "document_photos_select_authorized"
  ON public.document_photos FOR SELECT
  TO authenticated
  USING (public.can_access_document(document_id));

CREATE POLICY "document_photos_insert_authorized"
  ON public.document_photos FOR INSERT
  TO authenticated
  WITH CHECK (public.can_access_document(document_id));

CREATE POLICY "document_photos_update_authorized"
  ON public.document_photos FOR UPDATE
  TO authenticated
  USING (public.is_admin_or_coordinator() OR created_by = auth.uid())
  WITH CHECK (public.is_admin_or_coordinator() OR created_by = auth.uid());

CREATE POLICY "document_photos_delete_authorized"
  ON public.document_photos FOR DELETE
  TO authenticated
  USING (public.is_admin_or_coordinator() OR created_by = auth.uid());

CREATE POLICY "document_files_select_authorized"
  ON public.document_files FOR SELECT
  TO authenticated
  USING (public.can_access_document(document_id));

CREATE POLICY "document_files_insert_authorized"
  ON public.document_files FOR INSERT
  TO authenticated
  WITH CHECK (public.can_access_document(document_id));

CREATE POLICY "document_files_delete_authorized"
  ON public.document_files FOR DELETE
  TO authenticated
  USING (public.is_admin_or_coordinator() OR created_by = auth.uid());

-- ----------------------------------------------------------------------------
-- Notifications Policies
-- ----------------------------------------------------------------------------
CREATE POLICY "notifications_select_own"
  ON public.notifications FOR SELECT
  TO authenticated
  USING (recipient_id = auth.uid() AND public.is_active_user());

CREATE POLICY "notifications_update_own"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (recipient_id = auth.uid() AND public.is_active_user())
  WITH CHECK (recipient_id = auth.uid() AND public.is_active_user());

CREATE POLICY "notifications_insert_active"
  ON public.notifications FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_user());

CREATE POLICY "notifications_delete_own"
  ON public.notifications FOR DELETE
  TO authenticated
  USING (recipient_id = auth.uid() OR public.is_admin());

-- ----------------------------------------------------------------------------
-- Activity Logs Policies
-- ----------------------------------------------------------------------------
CREATE POLICY "activity_logs_select_authorized"
  ON public.activity_logs FOR SELECT
  TO authenticated
  USING (
    public.is_active_user()
    AND (
      public.is_admin_or_coordinator()
      OR actor_id = auth.uid()
      OR (project_id IS NOT NULL AND public.is_assigned_to_project(project_id))
    )
  );

CREATE POLICY "activity_logs_insert_active"
  ON public.activity_logs FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_user());
