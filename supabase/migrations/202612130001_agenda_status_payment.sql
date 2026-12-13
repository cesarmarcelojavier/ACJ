-- ============================================================================
-- ACJ Platform - Migration 007: Agenda Statuses & Payment Tracking
-- Agrega estados Reprogramado (rescheduled) y En curso (in_progress),
-- y seguimiento de cobro (pending/paid) con fecha de finalización.
-- ============================================================================

ALTER TYPE public.event_status ADD VALUE IF NOT EXISTS 'rescheduled';
ALTER TYPE public.event_status ADD VALUE IF NOT EXISTS 'in_progress';

ALTER TABLE public.calendar_events
  ADD COLUMN IF NOT EXISTS finished_date DATE,
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (payment_status IN ('pending', 'paid')),
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS paid_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS rescheduled_from_date DATE;

CREATE INDEX IF NOT EXISTS idx_calendar_events_unpaid
  ON public.calendar_events(status, payment_status, finished_date)
  WHERE status = 'completed' AND payment_status = 'pending';

-- Permitir también a participantes del evento actualizar estado/cobro
DROP POLICY IF EXISTS "calendar_events_update_authorized" ON public.calendar_events;
CREATE POLICY "calendar_events_update_authorized"
  ON public.calendar_events FOR UPDATE
  TO authenticated
  USING (
    public.is_admin_or_coordinator()
    OR (
      public.is_active_user()
      AND (
        responsible_user_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.calendar_event_members cem
          WHERE cem.event_id = id AND cem.user_id = auth.uid()
        )
      )
    )
  )
  WITH CHECK (
    public.is_admin_or_coordinator()
    OR (
      public.is_active_user()
      AND (
        responsible_user_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.calendar_event_members cem
          WHERE cem.event_id = id AND cem.user_id = auth.uid()
        )
      )
    )
  );
