import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  MapPin,
  Plus,
  Trash2,
  User,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import type { CalendarEvent, Client, EventStatus, EventType, Profile, Project } from '@/types/database';
import {
  EVENT_STATUS_LABELS,
  EVENT_TYPE_COLORS,
  EVENT_TYPE_LABELS,
} from '@/config/constants';
import {
  createCalendarEvent,
  deleteCalendarEvent,
  fetchCalendarEvents,
  updateCalendarEvent,
} from '@/services/agendaService';
import { fetchAllActiveClients } from '@/services/clientsService';
import { fetchProjects } from '@/services/projectsService';
import { fetchActiveTeamOptions } from '@/services/teamService';
import {
  addDaysISO,
  formatDateAR,
  formatTimeShort,
  getMonthMatrix,
  getTodayArgentinaISO,
  getWeekDates,
} from '@/utils/date';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { Modal } from '@/components/ui/Modal';
import { EventStatusBadge } from '@/components/ui/StatusBadge';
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

  // Modals
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CalendarEvent | null>(null);
  const [deleting, setDeleting] = useState(false);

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
    reminder_minutes: 60,
  });

  const anchorYear = Number(anchorDate.slice(0, 4));
  const anchorMonth0 = Number(anchorDate.slice(5, 7)) - 1;
  const visibleDays =
    viewMode === 'week' ? getWeekDates(anchorDate) : getMonthMatrix(anchorYear, anchorMonth0);

  const rangeFrom = visibleDays[0];
  const rangeTo = visibleDays[visibleDays.length - 1];

  const loadAgenda = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [evData, clientOpts, projData, teamOpts] = await Promise.all([
        fetchCalendarEvents({
          fromDate: rangeFrom,
          toDate: rangeTo,
          clientId: filterClient || undefined,
          responsibleId: filterResponsible || undefined,
        }),
        fetchAllActiveClients(),
        fetchProjects(),
        fetchActiveTeamOptions(),
      ]);
      setEvents(evData);
      setClients(clientOpts);
      setProjects(projData);
      setTeam(teamOpts);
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
        reminder_minutes: form.reminder_minutes,
      };

      if (editingId) {
        await updateCalendarEvent(editingId, payload, form.member_ids, profile.id);
      } else {
        await createCalendarEvent(payload, form.member_ids, profile.id);
      }
      setEditorOpen(false);
      await loadAgenda();
    } catch (err) {
      setFormError((err as Error).message);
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
            <button
              type="button"
              className="acj-btn acj-btn-primary"
              onClick={() => openCreateModal(todayISO)}
            >
              <Plus size={16} /> Nuevo evento
            </button>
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

      {/* Referencia de colores por tipo */}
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
                          onClick={() => setSelectedEvent(ev)}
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
                        return (
                          <button
                            key={ev.id}
                            type="button"
                            className={styles.monthPill}
                            style={{ background: c.bg, color: c.text, borderLeft: `2px solid ${c.border}` }}
                            onClick={() => setSelectedEvent(ev)}
                          >
                            {formatTimeShort(ev.start_time)} {ev.title}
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
                  style={{ textAlign: 'left', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                  onClick={() => setSelectedEvent(ev)}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>{ev.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--acj-graphite-muted)' }}>
                      {formatDateAR(ev.event_date)} · {formatTimeShort(ev.start_time)} –{' '}
                      {formatTimeShort(ev.end_time)}
                    </div>
                  </div>
                  <EventStatusBadge status={ev.status} />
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
        onClose={() => setSelectedEvent(null)}
        footer={
          selectedEvent && (
            <>
              {(isManager || selectedEvent.responsible_user_id === profile?.id) && (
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <EventStatusBadge status={selectedEvent.status} />
              <span style={{ fontSize: 13, color: 'var(--acj-graphite-muted)' }}>
                <CalendarDays size={14} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />
                {formatDateAR(selectedEvent.event_date)}
              </span>
              <span style={{ fontSize: 13, color: 'var(--acj-graphite-muted)' }}>
                <Clock size={14} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />
                {formatTimeShort(selectedEvent.start_time)} – {formatTimeShort(selectedEvent.end_time)}
              </span>
            </div>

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
    </div>
  );
};
