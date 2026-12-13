import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  DollarSign,
  Edit3,
  Mail,
  MapPin,
  PlayCircle,
  Plus,
  Send,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import type {
  CalendarEvent,
  Client,
  EventPaymentStatus,
  EventStatus,
  EventType,
  Profile,
  Project,
} from '@/types/database';
import {
  EVENT_STATUS_LABELS,
  EVENT_TYPE_COLORS,
  EVENT_TYPE_LABELS,
} from '@/config/constants';
import {
  confirmWeeklyAgenda,
  createCalendarEvent,
  deleteCalendarEvent,
  fetchCalendarEvents,
  fetchUnpaidCompletedEvents,
  finalizeCalendarEvent,
  markEventInProgress,
  markEventPaymentPaid,
  rescheduleCalendarEvent,
  updateCalendarEvent,
} from '@/services/agendaService';
import { fetchAllActiveClients } from '@/services/clientsService';
import { fetchProjects } from '@/services/projectsService';
import { fetchActiveTeamOptions } from '@/services/teamService';
import {
  addDaysISO,
  diffDaysISO,
  formatDateAR,
  formatTimeShort,
  getMonthMatrix,
  getTodayArgentinaISO,
  getWeekDates,
} from '@/utils/date';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { Modal } from '@/components/ui/Modal';
import { EventPaymentBadge, EventStatusBadge } from '@/components/ui/StatusBadge';
import styles from './AgendaPage.module.css';

const WEEKDAY_NAMES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

export const AgendaPage: React.FC = () => {
  const { profile, isManager } = useAuth();
  const todayISO = getTodayArgentinaISO();

  const [viewMode, setViewMode] = useState<'week' | 'month'>('week');
  const [anchorDate, setAnchorDate] = useState(todayISO);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [clients, setClients] = useState<Pick<Client, 'id' | 'business_name' | 'address' | 'city'>[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [team, setTeam] = useState<Pick<Profile, 'id' | 'full_name' | 'role'>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filterResponsible, setFilterResponsible] = useState('');
  const [filterClient, setFilterClient] = useState('');
  const [unpaidEvents, setUnpaidEvents] = useState<CalendarEvent[]>([]);
  const [showUnpaidPanel, setShowUnpaidPanel] = useState(false);

  // Modals
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [detailActionMode, setDetailActionMode] = useState<'none' | 'reschedule' | 'finalize'>('none');
  const [rescheduleForm, setRescheduleForm] = useState({
    newDate: todayISO,
    startTime: '09:00',
    endTime: '10:30',
    note: '',
  });
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CalendarEvent | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirmAgendaOpen, setConfirmAgendaOpen] = useState(false);
  const [confirmingAgenda, setConfirmingAgenda] = useState(false);
  const [confirmAgendaError, setConfirmAgendaError] = useState<string | null>(null);
  const [confirmAgendaSuccess, setConfirmAgendaSuccess] = useState<string | null>(null);

  const [form, setForm] = useState({
    title: '',
    description: '',
    event_date: todayISO,
    start_time: '09:00',
    end_time: '10:30',
    event_type: 'visit' as EventType,
    client_id: '',
    project_id: '',
    responsible_user_id: '',
    member_ids: [] as string[],
    location: '',
    notes: '',
    status: 'scheduled' as EventStatus,
    payment_status: 'pending' as EventPaymentStatus,
    finished_date: todayISO,
    reminder_minutes: 60,
  });

  const anchorYear = Number(anchorDate.slice(0, 4));
  const anchorMonth0 = Number(anchorDate.slice(5, 7)) - 1;
  const activeWeekDays = getWeekDates(anchorDate);
  const weekStart = activeWeekDays[0];
  const weekEnd = activeWeekDays[6];
  const visibleDays =
    viewMode === 'week' ? activeWeekDays : getMonthMatrix(anchorYear, anchorMonth0);

  const rangeFrom = visibleDays[0];
  const rangeTo = visibleDays[visibleDays.length - 1];

  const loadAgenda = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [evData, unpaidData, clientOpts, projData, teamOpts] = await Promise.all([
        fetchCalendarEvents({
          fromDate: rangeFrom,
          toDate: rangeTo,
          clientId: filterClient || undefined,
          responsibleId: filterResponsible || undefined,
        }),
        fetchUnpaidCompletedEvents({
          clientId: filterClient || undefined,
          responsibleId: filterResponsible || undefined,
        }),
        fetchAllActiveClients(),
        fetchProjects(),
        fetchActiveTeamOptions(),
      ]);
      setEvents(evData);
      setUnpaidEvents(unpaidData);
      setClients(clientOpts);
      setProjects(projData);
      setTeam(teamOpts);
      setSelectedEvent((prev) => (prev ? evData.find((e) => e.id === prev.id) ?? null : null));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [rangeFrom, rangeTo, filterClient, filterResponsible]);

  useEffect(() => {
    loadAgenda();
  }, [loadAgenda]);

  const navigatePeriod = (dir: -1 | 1) => {
    if (viewMode === 'week') {
      setAnchorDate(addDaysISO(anchorDate, dir * 7));
    } else {
      const next = new Date(Date.UTC(anchorYear, anchorMonth0 + dir, 1));
      setAnchorDate(next.toISOString().slice(0, 10));
    }
  };

  const openEventDetail = (ev: CalendarEvent) => {
    setDetailActionMode('none');
    setRescheduleForm({
      newDate: ev.event_date,
      startTime: formatTimeShort(ev.start_time),
      endTime: formatTimeShort(ev.end_time),
      note: '',
    });
    setSelectedEvent(ev);
  };

  const canModifyEvent = (ev: CalendarEvent): boolean =>
    isManager ||
    ev.responsible_user_id === profile?.id ||
    Boolean(ev.members?.some((m) => m.user_id === profile?.id));

  const getEventOverdueDays = (ev: CalendarEvent): number => {
    if (ev.status !== 'completed' || ev.payment_status === 'paid') return 0;
    return diffDaysISO(todayISO, ev.finished_date || ev.event_date);
  };

  const openCreateModal = (defaultDate?: string) => {
    setFormError(null);
    setEditingId(null);
    setForm({
      title: '',
      description: '',
      event_date: defaultDate || anchorDate,
      start_time: '09:00',
      end_time: '10:30',
      event_type: 'visit',
      client_id: '',
      project_id: '',
      responsible_user_id: profile?.id || team[0]?.id || '',
      member_ids: [],
      location: '',
      notes: '',
      status: 'scheduled',
      payment_status: 'pending',
      finished_date: todayISO,
      reminder_minutes: 60,
    });
    setEditorOpen(true);
  };

  const openEditModal = (ev: CalendarEvent) => {
    setSelectedEvent(null);
    setFormError(null);
    setEditingId(ev.id);
    setForm({
      title: ev.title,
      description: ev.description || '',
      event_date: ev.event_date,
      start_time: formatTimeShort(ev.start_time),
      end_time: formatTimeShort(ev.end_time),
      event_type: ev.event_type,
      client_id: ev.client_id || '',
      project_id: ev.project_id || '',
      responsible_user_id: ev.responsible_user_id,
      member_ids: ev.members?.map((m) => m.user_id) ?? [],
      location: ev.location || '',
      notes: ev.notes || '',
      status: ev.status,
      payment_status: ev.payment_status ?? 'pending',
      finished_date: ev.finished_date || ev.event_date || todayISO,
      reminder_minutes: ev.reminder_minutes ?? 60,
    });
    setEditorOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setFormError(null);

    if (!form.title.trim()) {
      setFormError('El título del evento es obligatorio.');
      return;
    }
    if (!form.event_date || !form.start_time || !form.end_time) {
      setFormError('Completá fecha, hora de inicio y hora de finalización.');
      return;
    }
    if (form.end_time <= form.start_time) {
      setFormError('La hora de finalización debe ser posterior a la hora de inicio.');
      return;
    }
    if (!form.responsible_user_id) {
      setFormError('Seleccioná un responsable para la actividad.');
      return;
    }

    setSaving(true);
    try {
      const isCompleted = form.status === 'completed';
      const isPaid = isCompleted && form.payment_status === 'paid';
      const payload = {
        title: form.title.trim(),
        description: form.description.trim() || null,
        event_date: form.event_date,
        start_time: form.start_time,
        end_time: form.end_time,
        event_type: form.event_type,
        client_id: form.client_id || null,
        project_id: form.project_id || null,
        responsible_user_id: form.responsible_user_id,
        location: form.location.trim() || null,
        notes: form.notes.trim() || null,
        status: form.status,
        finished_date: isCompleted ? form.finished_date || todayISO : null,
        payment_status: isCompleted ? form.payment_status : ('pending' as EventPaymentStatus),
        paid_at: isPaid ? new Date().toISOString() : null,
        paid_by: isPaid ? profile.id : null,
        reminder_minutes: form.reminder_minutes,
      };

      if (editingId) {
        await updateCalendarEvent(editingId, payload, form.member_ids, profile.id);
      } else {
        await createCalendarEvent(payload, form.member_ids, profile.id);
      }
      setEditorOpen(false);
      if (form.status === 'rescheduled') {
        setAnchorDate(form.event_date);
      }
      await loadAgenda();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEvent || !profile) return;
    if (!rescheduleForm.newDate || !rescheduleForm.startTime || !rescheduleForm.endTime) {
      setError('Completá la nueva fecha y horarios para reprogramar.');
      return;
    }
    if (rescheduleForm.endTime <= rescheduleForm.startTime) {
      setError('La hora de finalización debe ser posterior a la hora de inicio.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await rescheduleCalendarEvent(
        selectedEvent,
        {
          newDate: rescheduleForm.newDate,
          startTime: rescheduleForm.startTime,
          endTime: rescheduleForm.endTime,
          note: rescheduleForm.note,
        },
        profile.id
      );
      setDetailActionMode('none');
      setSelectedEvent(null);
      // Lleva automáticamente a la nueva fecha en la agenda
      setAnchorDate(rescheduleForm.newDate);
      await loadAgenda();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleMarkInProgress = async (ev: CalendarEvent) => {
    if (!profile) return;
    setSaving(true);
    setError(null);
    try {
      await markEventInProgress(ev, profile.id);
      await loadAgenda();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleFinalize = async (ev: CalendarEvent, isPaid: boolean) => {
    if (!profile) return;
    setSaving(true);
    setError(null);
    try {
      await finalizeCalendarEvent(ev, isPaid, profile.id);
      setDetailActionMode('none');
      await loadAgenda();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleMarkPaid = async (ev: CalendarEvent) => {
    if (!profile) return;
    setSaving(true);
    setError(null);
    try {
      await markEventPaymentPaid(ev, profile.id);
      await loadAgenda();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !profile) return;
    setDeleting(true);
    try {
      await deleteCalendarEvent(deleteTarget.id, deleteTarget.title, profile.id);
      setDeleteTarget(null);
      setSelectedEvent(null);
      await loadAgenda();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmWeeklyAgenda = async () => {
    if (!profile) return;
    setConfirmingAgenda(true);
    setConfirmAgendaError(null);
    setConfirmAgendaSuccess(null);
    try {
      const res = await confirmWeeklyAgenda({
        weekStart,
        weekEnd,
        actorId: profile.id,
      });
      setConfirmAgendaOpen(false);
      const targetText = res.recipients.length > 0 ? res.recipients.join(', ') : 'destinatarios configurados';
      setConfirmAgendaSuccess(
        `Agenda semanal confirmada (${formatDateAR(weekStart)} al ${formatDateAR(weekEnd)}). Correo enviado a ${targetText} con ${res.weeklyCount} trabajo(s) de la semana y ${res.unpaidCount} pendiente(s) de cobro.`
      );
    } catch (err) {
      setConfirmAgendaError((err as Error).message);
    } finally {
      setConfirmingAgenda(false);
    }
  };

  const toggleParticipant = (uid: string) => {
    setForm((prev) => ({
      ...prev,
      member_ids: prev.member_ids.includes(uid)
        ? prev.member_ids.filter((id) => id !== uid)
        : [...prev.member_ids, uid],
    }));
  };

  const eventsByDate = events.reduce<Record<string, CalendarEvent[]>>((acc, ev) => {
    acc[ev.event_date] = acc[ev.event_date] || [];
    acc[ev.event_date].push(ev);
    return acc;
  }, {});

  const periodLabel =
    viewMode === 'month'
      ? `${MONTH_NAMES[anchorMonth0]} ${anchorYear}`
      : `Semana del ${formatDateAR(visibleDays[0])} al ${formatDateAR(visibleDays[6])}`;

  return (
    <div className="acj-page">
      <div className="acj-page-header">
        <div>
          <h1 className="acj-page-title">Agenda</h1>
          <p className="acj-page-subtitle">
            {periodLabel} · Zona horaria Argentina (ART)
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <div className={styles.viewSwitch}>
            <button
              type="button"
              className={`${styles.switchBtn} ${viewMode === 'week' ? styles.switchBtnActive : ''}`}
              onClick={() => setViewMode('week')}
            >
              Semanal
            </button>
            <button
              type="button"
              className={`${styles.switchBtn} ${viewMode === 'month' ? styles.switchBtnActive : ''}`}
              onClick={() => setViewMode('month')}
            >
              Mensual
            </button>
          </div>

          {isManager && (
            <>
              <button
                type="button"
                className="acj-btn acj-btn-secondary"
                onClick={() => {
                  setConfirmAgendaError(null);
                  setConfirmAgendaOpen(true);
                }}
              >
                <Send size={15} /> Confirmar agenda
              </button>
              <button
                type="button"
                className="acj-btn acj-btn-primary"
                onClick={() => openCreateModal(todayISO)}
              >
                <Plus size={16} /> Nuevo evento
              </button>
            </>
          )}
        </div>
      </div>

      {/* Controles y filtros */}
      <div className={`acj-card acj-card-padded ${styles.toolbar}`}>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <button
            type="button"
            className="acj-btn acj-btn-secondary acj-btn-sm"
            onClick={() => navigatePeriod(-1)}
            aria-label="Período anterior"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            className="acj-btn acj-btn-secondary acj-btn-sm"
            onClick={() => setAnchorDate(todayISO)}
          >
            Hoy
          </button>
          <button
            type="button"
            className="acj-btn acj-btn-secondary acj-btn-sm"
            onClick={() => navigatePeriod(1)}
            aria-label="Período siguiente"
          >
            <ChevronRight size={16} />
          </button>
        </div>

        <div className={styles.filters}>
          <select
            className="acj-select"
            value={filterResponsible}
            onChange={(e) => setFilterResponsible(e.target.value)}
          >
            <option value="">Todos los responsables</option>
            {team.map((m) => (
              <option key={m.id} value={m.id}>
                {m.full_name}
              </option>
            ))}
          </select>

          <select
            className="acj-select"
            value={filterClient}
            onChange={(e) => setFilterClient(e.target.value)}
          >
            <option value="">Todos los clientes</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.business_name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Referencia de colores por tipo y acceso a cobros pendientes */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div className={styles.legend}>
          {(Object.keys(EVENT_TYPE_LABELS) as EventType[]).map((type) => {
            const color = EVENT_TYPE_COLORS[type];
            return (
              <span
                key={type}
                className={styles.legendChip}
                style={{
                  background: color.bg,
                  color: color.text,
                  borderColor: color.border,
                }}
              >
                {EVENT_TYPE_LABELS[type]}
              </span>
            );
          })}
        </div>

        {unpaidEvents.length > 0 && (
          <button
            type="button"
            className="acj-btn acj-btn-secondary acj-btn-sm"
            style={{ borderColor: '#d9a4a4', color: 'var(--acj-danger)' }}
            onClick={() => setShowUnpaidPanel((v) => !v)}
          >
            <AlertCircle size={14} />
            Trabajos finalizados sin cobrar ({unpaidEvents.length})
          </button>
        )}
      </div>

      {showUnpaidPanel && unpaidEvents.length > 0 && (
        <div className="acj-card acj-card-padded" style={{ borderLeft: '4px solid var(--acj-danger)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
            <div>
              <strong style={{ fontSize: 14.5 }}>Seguimiento de cobros pendientes</strong>
              <p className="acj-help-text">
                Los días de atraso siguen sumando hasta marcar el trabajo como Pagado.
              </p>
            </div>
            <button
              type="button"
              className="acj-btn acj-btn-ghost acj-btn-sm"
              onClick={() => setShowUnpaidPanel(false)}
            >
              Ocultar
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {unpaidEvents.map((ev) => {
              const overdue = getEventOverdueDays(ev);
              return (
                <div
                  key={ev.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 8,
                    background: 'var(--acj-surface-subtle)',
                    border: '1px solid var(--acj-border)',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong>{ev.title}</strong>
                      <EventPaymentBadge
                        status={ev.status}
                        paymentStatus={ev.payment_status}
                        overdueDays={overdue}
                      />
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--acj-graphite-muted)', marginTop: 2 }}>
                      Finalizado: {formatDateAR(ev.finished_date || ev.event_date)}
                      {ev.client ? ` · ${ev.client.business_name}` : ''}
                      {ev.responsible_user ? ` · ${ev.responsible_user.full_name}` : ''}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="acj-btn acj-btn-secondary acj-btn-sm"
                      onClick={() => {
                        setAnchorDate(ev.event_date);
                        openEventDetail(ev);
                      }}
                    >
                      Ver detalle
                    </button>
                    {canModifyEvent(ev) && (
                      <button
                        type="button"
                        className="acj-btn acj-btn-primary acj-btn-sm"
                        style={{ background: 'var(--acj-success)' }}
                        onClick={() => handleMarkPaid(ev)}
                        disabled={saving}
                      >
                        <DollarSign size={14} /> Marcar Pagado
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {confirmAgendaSuccess && (
        <div
          className="acj-alert acj-alert-success"
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
        >
          <span>{confirmAgendaSuccess}</span>
          <button
            type="button"
            className="acj-btn acj-btn-ghost acj-btn-sm"
            onClick={() => setConfirmAgendaSuccess(null)}
            aria-label="Cerrar aviso"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {error && <div className="acj-alert acj-alert-error">{error}</div>}

      {loading ? (
        <LoadingSpinner label="Cargando calendario..." />
      ) : viewMode === 'week' ? (
        <div className={styles.weekGrid}>
          {visibleDays.map((dayISO, idx) => {
            const dayEvents = eventsByDate[dayISO] ?? [];
            const isToday = dayISO === todayISO;
            return (
              <div
                key={dayISO}
                className={`acj-card ${styles.dayCol} ${isToday ? styles.dayColToday : ''}`}
              >
                <div className={styles.dayHeader}>
                  <div>
                    <div className={styles.dayName}>{WEEKDAY_NAMES[idx]}</div>
                    <div className={styles.dayNum}>{formatDateAR(dayISO).slice(0, 5)}</div>
                  </div>
                  {isManager && (
                    <button
                      type="button"
                      className="acj-btn acj-btn-ghost acj-btn-sm"
                      onClick={() => openCreateModal(dayISO)}
                      title="Agendar en este día"
                    >
                      <Plus size={14} />
                    </button>
                  )}
                </div>

                <div className={styles.dayBody}>
                  {dayEvents.length === 0 ? (
                    <div className={styles.emptyDay}>Sin actividades</div>
                  ) : (
                    dayEvents.map((ev) => {
                      const c = EVENT_TYPE_COLORS[ev.event_type];
                      const overdue = getEventOverdueDays(ev);
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          className={styles.eventCard}
                          style={{
                            background: c.bg,
                            borderLeft: `3px solid ${c.border}`,
                            color: c.text,
                            opacity: ev.status === 'cancelled' ? 0.6 : 1,
                          }}
                          onClick={() => openEventDetail(ev)}
                        >
                          <div className={styles.eventTime}>
                            {formatTimeShort(ev.start_time)} – {formatTimeShort(ev.end_time)}
                          </div>
                          <div className={styles.eventTitle}>{ev.title}</div>
                          {ev.client && (
                            <div className={styles.eventSub}>{ev.client.business_name}</div>
                          )}
                          <div className={styles.eventSub}>
                            {ev.responsible_user?.full_name}
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                            <span style={{ fontSize: 10, fontWeight: 700 }}>
                              {EVENT_STATUS_LABELS[ev.status]}
                            </span>
                            {ev.status === 'completed' && (
                              <span
                                style={{
                                  fontSize: 10,
                                  fontWeight: 700,
                                  color:
                                    ev.payment_status === 'paid'
                                      ? 'var(--acj-success)'
                                      : 'var(--acj-danger)',
                                }}
                              >
                                ·{' '}
                                {ev.payment_status === 'paid'
                                  ? 'Pagado'
                                  : overdue > 0
                                  ? `Sin cobrar (${overdue}d atraso)`
                                  : 'Sin cobrar'}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <>
          <div className={`acj-card ${styles.monthWrap}`}>
            <div className={styles.monthHeadRow}>
              {WEEKDAY_NAMES.map((wd) => (
                <div key={wd} className={styles.monthHeadCell}>
                  {wd}
                </div>
              ))}
            </div>
            <div className={styles.monthGrid}>
              {visibleDays.map((dayISO) => {
                const inMonth = Number(dayISO.slice(5, 7)) - 1 === anchorMonth0;
                const isToday = dayISO === todayISO;
                const dayEvents = eventsByDate[dayISO] ?? [];
                return (
                  <div
                    key={dayISO}
                    className={`${styles.monthCell} ${!inMonth ? styles.monthCellMuted : ''} ${
                      isToday ? styles.monthCellToday : ''
                    }`}
                  >
                    <div className={styles.monthCellTop}>
                      <span className={styles.monthDayNum}>{Number(dayISO.slice(8, 10))}</span>
                      {isManager && (
                        <button
                          type="button"
                          className={styles.monthAddBtn}
                          onClick={() => openCreateModal(dayISO)}
                          title="Agregar evento"
                        >
                          +
                        </button>
                      )}
                    </div>
                    <div className={styles.monthEvents}>
                      {dayEvents.slice(0, 3).map((ev) => {
                        const c = EVENT_TYPE_COLORS[ev.event_type];
                        const overdue = getEventOverdueDays(ev);
                        return (
                          <button
                            key={ev.id}
                            type="button"
                            className={styles.monthPill}
                            style={{ background: c.bg, color: c.text, borderLeft: `2px solid ${c.border}` }}
                            onClick={() => openEventDetail(ev)}
                          >
                            {formatTimeShort(ev.start_time)} {ev.title}
                            {ev.status === 'completed' && ev.payment_status !== 'paid'
                              ? ` (${overdue > 0 ? `${overdue}d` : '$'})`
                              : ''}
                          </button>
                        );
                      })}
                      {dayEvents.length > 3 && (
                        <span className={styles.moreCount}>+{dayEvents.length - 3} más</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Lista móvil para vista mensual */}
          <div className={styles.mobileMonthList}>
            {events.length === 0 ? (
              <div className="acj-card acj-card-padded">No hay eventos en este mes.</div>
            ) : (
              events.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  className="acj-card acj-card-padded"
                  style={{ textAlign: 'left', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
                  onClick={() => openEventDetail(ev)}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>{ev.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--acj-graphite-muted)' }}>
                      {formatDateAR(ev.event_date)} · {formatTimeShort(ev.start_time)} –{' '}
                      {formatTimeShort(ev.end_time)}
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                    <EventStatusBadge status={ev.status} />
                    <EventPaymentBadge
                      status={ev.status}
                      paymentStatus={ev.payment_status}
                      overdueDays={getEventOverdueDays(ev)}
                    />
                  </div>
                </button>
              ))
            )}
          </div>
        </>
      )}

      {/* Modal Detalle de Evento */}
      <Modal
        open={Boolean(selectedEvent)}
        title={selectedEvent?.title || ''}
        subtitle={selectedEvent ? EVENT_TYPE_LABELS[selectedEvent.event_type] : undefined}
        onClose={() => {
          setSelectedEvent(null);
          setDetailActionMode('none');
        }}
        footer={
          selectedEvent && (
            <>
              {canModifyEvent(selectedEvent) && (
                <button
                  type="button"
                  className="acj-btn acj-btn-secondary"
                  onClick={() => openEditModal(selectedEvent)}
                >
                  <Edit3 size={15} /> Editar
                </button>
              )}
              {isManager && (
                <button
                  type="button"
                  className="acj-btn acj-btn-danger"
                  onClick={() => setDeleteTarget(selectedEvent)}
                >
                  <Trash2 size={15} /> Eliminar
                </button>
              )}
            </>
          )
        }
      >
        {selectedEvent && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <EventStatusBadge status={selectedEvent.status} />
              <EventPaymentBadge
                status={selectedEvent.status}
                paymentStatus={selectedEvent.payment_status}
                overdueDays={getEventOverdueDays(selectedEvent)}
              />
              <span style={{ fontSize: 13, color: 'var(--acj-graphite-muted)' }}>
                <CalendarDays size={14} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />
                {formatDateAR(selectedEvent.event_date)}
              </span>
              <span style={{ fontSize: 13, color: 'var(--acj-graphite-muted)' }}>
                <Clock size={14} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />
                {formatTimeShort(selectedEvent.start_time)} – {formatTimeShort(selectedEvent.end_time)}
              </span>
            </div>

            {selectedEvent.rescheduled_from_date && (
              <div style={{ fontSize: 12, color: 'var(--acj-graphite-muted)' }}>
                Reprogramado desde el {formatDateAR(selectedEvent.rescheduled_from_date)}.
              </div>
            )}

            {/* Acciones rápidas de estado y cobro */}
            {canModifyEvent(selectedEvent) && (
              <div
                style={{
                  padding: 12,
                  borderRadius: 8,
                  background: 'var(--acj-surface-subtle)',
                  border: '1px solid var(--acj-border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--acj-graphite-muted)' }}>
                    Cambiar estado:
                  </span>
                  <button
                    type="button"
                    className="acj-btn acj-btn-secondary acj-btn-sm"
                    onClick={() =>
                      setDetailActionMode((m) => (m === 'reschedule' ? 'none' : 'reschedule'))
                    }
                    disabled={saving}
                  >
                    <CalendarClock size={14} /> Reprogramar
                  </button>
                  {selectedEvent.status !== 'in_progress' && (
                    <button
                      type="button"
                      className="acj-btn acj-btn-secondary acj-btn-sm"
                      onClick={() => handleMarkInProgress(selectedEvent)}
                      disabled={saving}
                    >
                      <PlayCircle size={14} /> En curso
                    </button>
                  )}
                  {selectedEvent.status !== 'completed' && (
                    <button
                      type="button"
                      className="acj-btn acj-btn-primary acj-btn-sm"
                      onClick={() =>
                        setDetailActionMode((m) => (m === 'finalize' ? 'none' : 'finalize'))
                      }
                      disabled={saving}
                    >
                      <CheckCircle2 size={14} /> Finalizado
                    </button>
                  )}
                  {selectedEvent.status === 'completed' &&
                    selectedEvent.payment_status !== 'paid' && (
                      <button
                        type="button"
                        className="acj-btn acj-btn-primary acj-btn-sm"
                        style={{ background: 'var(--acj-success)' }}
                        onClick={() => handleMarkPaid(selectedEvent)}
                        disabled={saving}
                      >
                        <DollarSign size={14} /> Marcar como Pagado
                      </button>
                    )}
                </div>

                {detailActionMode === 'reschedule' && (
                  <form
                    onSubmit={handleConfirmReschedule}
                    className="acj-form-grid"
                    style={{
                      paddingTop: 10,
                      borderTop: '1px solid var(--acj-border)',
                    }}
                  >
                    <div className="acj-field">
                      <label className="acj-label">Nueva fecha *</label>
                      <input
                        type="date"
                        className="acj-input"
                        value={rescheduleForm.newDate}
                        onChange={(e) =>
                          setRescheduleForm({ ...rescheduleForm, newDate: e.target.value })
                        }
                        required
                      />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      <div className="acj-field">
                        <label className="acj-label">Inicio *</label>
                        <input
                          type="time"
                          className="acj-input"
                          value={rescheduleForm.startTime}
                          onChange={(e) =>
                            setRescheduleForm({ ...rescheduleForm, startTime: e.target.value })
                          }
                          required
                        />
                      </div>
                      <div className="acj-field">
                        <label className="acj-label">Fin *</label>
                        <input
                          type="time"
                          className="acj-input"
                          value={rescheduleForm.endTime}
                          onChange={(e) =>
                            setRescheduleForm({ ...rescheduleForm, endTime: e.target.value })
                          }
                          required
                        />
                      </div>
                    </div>
                    <div className="acj-field acj-form-full">
                      <label className="acj-label">Motivo / observación (opcional)</label>
                      <input
                        type="text"
                        className="acj-input"
                        placeholder="Ej.: Cliente solicitó pasar al martes por lluvia"
                        value={rescheduleForm.note}
                        onChange={(e) =>
                          setRescheduleForm({ ...rescheduleForm, note: e.target.value })
                        }
                      />
                    </div>
                    <div className="acj-form-full" style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        className="acj-btn acj-btn-ghost acj-btn-sm"
                        onClick={() => setDetailActionMode('none')}
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="acj-btn acj-btn-primary acj-btn-sm"
                        disabled={saving}
                      >
                        {saving ? 'Reprogramando...' : 'Confirmar e ir a la fecha'}
                      </button>
                    </div>
                  </form>
                )}

                {detailActionMode === 'finalize' && (
                  <div
                    style={{
                      paddingTop: 10,
                      borderTop: '1px solid var(--acj-border)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <strong style={{ fontSize: 13 }}>
                      Confirmación de cierre: ¿El trabajo se cobró?
                    </strong>
                    <p className="acj-help-text">
                      Si queda pendiente de cobro, el sistema seguirá sumando días de atraso hasta
                      que se marque como Pagado.
                    </p>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="acj-btn acj-btn-primary acj-btn-sm"
                        style={{ background: 'var(--acj-success)' }}
                        onClick={() => handleFinalize(selectedEvent, true)}
                        disabled={saving}
                      >
                        <DollarSign size={14} /> Sí, Finalizado y Pagado
                      </button>
                      <button
                        type="button"
                        className="acj-btn acj-btn-secondary acj-btn-sm"
                        onClick={() => handleFinalize(selectedEvent, false)}
                        disabled={saving}
                      >
                        No, dejar Pendiente de cobro
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {selectedEvent.status === 'completed' && selectedEvent.payment_status !== 'paid' && (
              <div className="acj-alert acj-alert-error" style={{ alignItems: 'center' }}>
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>
                  Trabajo finalizado el{' '}
                  <strong>{formatDateAR(selectedEvent.finished_date || selectedEvent.event_date)}</strong>{' '}
                  aún sin cobrar (
                  <strong>
                    {getEventOverdueDays(selectedEvent)} día
                    {getEventOverdueDays(selectedEvent) === 1 ? '' : 's'} de atraso
                  </strong>
                  ).
                </span>
              </div>
            )}

            {selectedEvent.description && (
              <p style={{ whiteSpace: 'pre-wrap' }}>{selectedEvent.description}</p>
            )}

            <div style={{ fontSize: 13, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div>
                <User size={14} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
                <strong>Responsable:</strong> {selectedEvent.responsible_user?.full_name ?? '—'}
              </div>
              {selectedEvent.members && selectedEvent.members.length > 0 && (
                <div>
                  <strong>Participantes:</strong>{' '}
                  {selectedEvent.members.map((m) => m.profile?.full_name).filter(Boolean).join(', ')}
                </div>
              )}
              {selectedEvent.client && (
                <div>
                  <strong>Cliente:</strong> {selectedEvent.client.business_name}
                </div>
              )}
              {selectedEvent.project && (
                <div>
                  <strong>Proyecto:</strong> {selectedEvent.project.name}
                </div>
              )}
              {selectedEvent.location && (
                <div>
                  <MapPin size={14} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
                  <strong>Ubicación:</strong> {selectedEvent.location}
                </div>
              )}
              {selectedEvent.notes && (
                <div>
                  <strong>Observaciones:</strong> {selectedEvent.notes}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Crear / Editar Evento */}
      <Modal
        open={editorOpen}
        title={editingId ? 'Editar evento' : 'Nuevo evento en agenda'}
        onClose={() => setEditorOpen(false)}
        maxWidth={700}
        footer={
          <>
            <button type="button" className="acj-btn acj-btn-secondary" onClick={() => setEditorOpen(false)}>
              Cancelar
            </button>
            <button type="submit" form="event-form" className="acj-btn acj-btn-primary" disabled={saving}>
              {saving ? 'Guardando...' : 'Guardar evento'}
            </button>
          </>
        }
      >
        <form id="event-form" onSubmit={handleSave} className="acj-form-grid">
          {formError && <div className="acj-alert acj-alert-error acj-form-full">{formError}</div>}
          <div className="acj-field acj-form-full">
            <label className="acj-label">Título *</label>
            <input
              type="text"
              className="acj-input"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              required
            />
          </div>

          <div className="acj-field">
            <label className="acj-label">Tipo de actividad</label>
            <select
              className="acj-select"
              value={form.event_type}
              onChange={(e) => setForm({ ...form, event_type: e.target.value as EventType })}
            >
              {(Object.keys(EVENT_TYPE_LABELS) as EventType[]).map((t) => (
                <option key={t} value={t}>
                  {EVENT_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>

          <div className="acj-field">
            <label className="acj-label">Estado</label>
            <select
              className="acj-select"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as EventStatus })}
            >
              {(Object.keys(EVENT_STATUS_LABELS) as EventStatus[]).map((st) => (
                <option key={st} value={st}>
                  {EVENT_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>

          {form.status === 'completed' && (
            <>
              <div className="acj-field">
                <label className="acj-label">¿El trabajo se cobró? *</label>
                <select
                  className="acj-select"
                  value={form.payment_status}
                  onChange={(e) =>
                    setForm({ ...form, payment_status: e.target.value as EventPaymentStatus })
                  }
                >
                  <option value="pending">Pendiente de cobro (suma días de atraso)</option>
                  <option value="paid">Pagado</option>
                </select>
              </div>

              <div className="acj-field">
                <label className="acj-label">Fecha de finalización</label>
                <input
                  type="date"
                  className="acj-input"
                  value={form.finished_date}
                  onChange={(e) => setForm({ ...form, finished_date: e.target.value })}
                />
              </div>
            </>
          )}

          <div className="acj-field">
            <label className="acj-label">Fecha *</label>
            <input
              type="date"
              className="acj-input"
              value={form.event_date}
              onChange={(e) => setForm({ ...form, event_date: e.target.value })}
              required
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="acj-field">
              <label className="acj-label">Inicio *</label>
              <input
                type="time"
                className="acj-input"
                value={form.start_time}
                onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                required
              />
            </div>
            <div className="acj-field">
              <label className="acj-label">Fin *</label>
              <input
                type="time"
                className="acj-input"
                value={form.end_time}
                onChange={(e) => setForm({ ...form, end_time: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="acj-field">
            <label className="acj-label">Cliente relacionado (opcional)</label>
            <select
              className="acj-select"
              value={form.client_id}
              onChange={(e) => setForm({ ...form, client_id: e.target.value })}
            >
              <option value="">Sin cliente</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.business_name}
                </option>
              ))}
            </select>
          </div>

          <div className="acj-field">
            <label className="acj-label">Proyecto relacionado (opcional)</label>
            <select
              className="acj-select"
              value={form.project_id}
              onChange={(e) => setForm({ ...form, project_id: e.target.value })}
            >
              <option value="">Sin proyecto</option>
              {projects
                .filter((p) => !form.client_id || p.client_id === form.client_id)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </div>

          <div className="acj-field">
            <label className="acj-label">Responsable *</label>
            <select
              className="acj-select"
              value={form.responsible_user_id}
              onChange={(e) => setForm({ ...form, responsible_user_id: e.target.value })}
              required
            >
              <option value="">Seleccionar...</option>
              {team.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name}
                </option>
              ))}
            </select>
          </div>

          <div className="acj-field">
            <label className="acj-label">Ubicación / dirección</label>
            <input
              type="text"
              className="acj-input"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
            />
          </div>

          <div className="acj-field acj-form-full">
            <label className="acj-label">Integrantes participantes</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {team.map((m) => {
                const selected = form.member_ids.includes(m.id);
                return (
                  <label
                    key={m.id}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '5px 10px',
                      borderRadius: 6,
                      border: `1px solid ${selected ? 'var(--acj-primary)' : 'var(--acj-border)'}`,
                      background: selected ? 'var(--acj-primary-soft)' : 'var(--acj-white)',
                      fontSize: 12.5,
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleParticipant(m.id)}
                    />
                    {m.full_name}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="acj-field acj-form-full">
            <label className="acj-label">Descripción</label>
            <textarea
              className="acj-textarea"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          <div className="acj-field acj-form-full">
            <label className="acj-label">Observaciones</label>
            <textarea
              className="acj-textarea"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Eliminar evento"
        message={`¿Seguro que querés eliminar "${deleteTarget?.title}" de la agenda?`}
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <Modal
        open={confirmAgendaOpen}
        title="Confirmar agenda semanal"
        subtitle={`Semana del ${formatDateAR(weekStart)} al ${formatDateAR(weekEnd)}`}
        onClose={() => {
          if (!confirmingAgenda) setConfirmAgendaOpen(false);
        }}
        maxWidth={500}
        footer={
          <>
            <button
              type="button"
              className="acj-btn acj-btn-secondary"
              onClick={() => setConfirmAgendaOpen(false)}
              disabled={confirmingAgenda}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="acj-btn acj-btn-primary"
              onClick={handleConfirmWeeklyAgenda}
              disabled={confirmingAgenda}
            >
              <Mail size={15} />
              {confirmingAgenda ? 'Enviando correo...' : 'Confirmar y enviar mail'}
            </button>
          </>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {confirmAgendaError && <div className="acj-alert acj-alert-error">{confirmAgendaError}</div>}

          <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5, color: 'var(--acj-graphite)' }}>
            Al confirmar la agenda se enviará un único correo resumen con la planificación completa
            de la semana seleccionada, evitando múltiples correos por cada ajuste individual.
          </p>

          <div
            style={{
              padding: '12px 14px',
              borderRadius: 8,
              background: 'var(--acj-surface-subtle)',
              border: '1px solid var(--acj-border)',
              fontSize: 13,
              lineHeight: 1.55,
              color: 'var(--acj-graphite)',
            }}
          >
            <div>
              <strong>El correo incluirá:</strong>
            </div>
            <ul style={{ margin: '6px 0 0 0', paddingLeft: 18 }}>
              <li>
                Todos los trabajos de la semana del{' '}
                <strong>
                  {formatDateAR(weekStart)} al {formatDateAR(weekEnd)}
                </strong>{' '}
                con su estado actualizado.
              </li>
              <li>
                Todos los trabajos finalizados <strong>aún no cobrados</strong> (sin importar la
                fecha), hasta que cambien a estado <strong>Pagado</strong>.
              </li>
            </ul>
          </div>
        </div>
      </Modal>
    </div>
  );
};
