import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Briefcase,
  CalendarDays,
  Edit3,
  FileText,
  History,
  MapPin,
  Plus,
  Trash2,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import type {
  ActivityLog,
  CalendarEvent,
  Client,
  ClientLocation,
  ClientStatus,
  DocumentRecord,
  Project,
} from '@/types/database';
import { ARGENTINA_PROVINCES, DOCUMENT_TYPE_LABELS } from '@/config/constants';
import {
  createClientLocation,
  deleteClient,
  deleteClientLocation,
  fetchClientById,
  fetchClientLocations,
  updateClient,
} from '@/services/clientsService';
import { fetchProjects } from '@/services/projectsService';
import { fetchCalendarEvents } from '@/services/agendaService';
import { fetchDocuments } from '@/services/documentsService';
import { fetchClientActivity } from '@/services/activityService';
import { formatDateAR, formatDateTimeAR, formatTimeShort } from '@/utils/date';
import { formatCuit, isValidCuit, isValidEmail } from '@/utils/validators';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { Modal } from '@/components/ui/Modal';
import {
  DocumentStatusBadge,
  EventStatusBadge,
  ProjectStatusBadge,
} from '@/components/ui/StatusBadge';

type TabKey = 'info' | 'projects' | 'agenda' | 'docs' | 'history';

export const ClientDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile, isAdmin, isManager } = useAuth();

  const [tab, setTab] = useState<TabKey>('info');
  const [client, setClient] = useState<Client | null>(null);
  const [locations, setLocations] = useState<ClientLocation[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Partial<Client>>({});

  const [locOpen, setLocOpen] = useState(false);
  const [locForm, setLocForm] = useState({
    label: '',
    address: '',
    city: '',
    province: 'Buenos Aires',
    postal_code: '',
    contact_name: '',
    phone: '',
    notes: '',
    is_primary: false,
  });

  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [c, locs, allProj, evs, dcs, acts] = await Promise.all([
        fetchClientById(id),
        fetchClientLocations(id),
        fetchProjects(),
        fetchCalendarEvents({ clientId: id }),
        fetchDocuments({ clientId: id }),
        fetchClientActivity(id),
      ]);
      setClient(c);
      setLocations(locs);
      setProjects(allProj.filter((p) => p.client_id === id));
      setEvents(evs);
      setDocs(dcs);
      setActivities(acts);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (loading) return <LoadingSpinner label="Cargando ficha del cliente..." />;
  if (!client) {
    return (
      <div className="acj-page">
        <div className="acj-alert acj-alert-error">
          No se encontró el cliente solicitado o no tenés permisos para verlo.
        </div>
        <Link to="/clientes" className="acj-btn acj-btn-secondary" style={{ alignSelf: 'flex-start' }}>
          <ArrowLeft size={16} /> Volver a clientes
        </Link>
      </div>
    );
  }

  const openEdit = () => {
    setFormError(null);
    setEditForm({ ...client });
    setEditOpen(true);
  };

  const handleSaveClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setFormError(null);

    if (!editForm.business_name?.trim()) {
      setFormError('El nombre o razón social es obligatorio.');
      return;
    }
    if (editForm.cuit && !isValidCuit(editForm.cuit)) {
      setFormError('El CUIT debe contener 11 dígitos.');
      return;
    }
    if (editForm.email && !isValidEmail(editForm.email)) {
      setFormError('Correo electrónico inválido.');
      return;
    }

    setSaving(true);
    try {
      await updateClient(
        client.id,
        {
          business_name: editForm.business_name.trim(),
          cuit: editForm.cuit?.trim() ? formatCuit(editForm.cuit) : null,
          contact_name: editForm.contact_name?.trim() || null,
          phone: editForm.phone?.trim() || null,
          whatsapp: editForm.whatsapp?.trim() || null,
          email: editForm.email?.trim() || null,
          address: editForm.address?.trim() || null,
          city: editForm.city?.trim() || null,
          province: editForm.province?.trim() || null,
          postal_code: editForm.postal_code?.trim() || null,
          notes: editForm.notes?.trim() || null,
          status: editForm.status as ClientStatus,
        },
        profile.id
      );
      setEditOpen(false);
      await loadAll();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !locForm.label.trim() || !locForm.address.trim()) return;
    setSaving(true);
    try {
      await createClientLocation(
        {
          client_id: client.id,
          label: locForm.label.trim(),
          address: locForm.address.trim(),
          city: locForm.city.trim() || null,
          province: locForm.province.trim() || null,
          postal_code: locForm.postal_code.trim() || null,
          contact_name: locForm.contact_name.trim() || null,
          phone: locForm.phone.trim() || null,
          notes: locForm.notes.trim() || null,
          is_primary: locForm.is_primary,
        },
        profile.id
      );
      setLocOpen(false);
      setLocForm({
        label: '',
        address: '',
        city: '',
        province: 'Buenos Aires',
        postal_code: '',
        contact_name: '',
        phone: '',
        notes: '',
        is_primary: false,
      });
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClient = async () => {
    if (!profile) return;
    setDeleting(true);
    try {
      await deleteClient(client.id, client.business_name, profile.id);
      navigate('/clientes');
    } catch (err) {
      setError((err as Error).message);
      setDeleteConfirm(false);
    } finally {
      setDeleting(false);
    }
  };

  // Unified chronological history built from original linked records without duplicating data
  const timelineItems = [
    ...projects.map((p) => ({
      id: `proj-${p.id}`,
      date: p.created_at,
      kind: 'Proyecto',
      title: p.name,
      detail: `Estado: ${p.status}`,
      link: `/proyectos/${p.id}`,
    })),
    ...docs.map((d) => ({
      id: `doc-${d.id}`,
      date: d.created_at,
      kind: DOCUMENT_TYPE_LABELS[d.doc_type],
      title: `${d.doc_number} — ${d.title}`,
      detail: `Estado: ${d.status}`,
      link: `/documentacion?doc=${d.id}`,
    })),
    ...events.map((ev) => ({
      id: `ev-${ev.id}`,
      date: `${ev.event_date}T${ev.start_time}`,
      kind: 'Agenda',
      title: ev.title,
      detail: `${formatDateAR(ev.event_date)} ${formatTimeShort(ev.start_time)} · ${ev.responsible_user?.full_name ?? ''}`,
      link: '/agenda',
    })),
    ...activities.map((act) => ({
      id: `act-${act.id}`,
      date: act.created_at,
      kind: 'Registro',
      title: act.summary,
      detail: `Por ${act.actor?.full_name ?? 'Sistema'}`,
      link: '',
    })),
  ].sort((a, b) => (b.date > a.date ? 1 : -1));

  return (
    <div className="acj-page">
      <div className="acj-page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Link to="/clientes" className="acj-btn acj-btn-secondary acj-btn-sm">
            <ArrowLeft size={15} />
          </Link>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h1 className="acj-page-title">{client.business_name}</h1>
              <span
                className={`acj-badge ${
                  client.status === 'active' ? 'acj-badge-success' : 'acj-badge-neutral'
                }`}
              >
                {client.status === 'active' ? 'Activo' : 'Inactivo'}
              </span>
            </div>
            <p className="acj-page-subtitle">
              Alta: {formatDateAR(client.registered_at)}
              {client.cuit ? ` · CUIT: ${client.cuit}` : ''}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {isManager && (
            <button type="button" className="acj-btn acj-btn-secondary" onClick={openEdit}>
              <Edit3 size={15} /> Editar ficha
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              className="acj-btn acj-btn-ghost"
              style={{ color: 'var(--acj-danger)' }}
              onClick={() => setDeleteConfirm(true)}
            >
              <Trash2 size={15} /> Eliminar
            </button>
          )}
        </div>
      </div>

      {error && <div className="acj-alert acj-alert-error">{error}</div>}

      {/* Pestañas del cliente */}
      <div className="acj-tabs" role="tablist">
        <button
          type="button"
          className={`acj-tab ${tab === 'info' ? 'acj-tab-active' : ''}`}
          onClick={() => setTab('info')}
        >
          Información general
        </button>
        <button
          type="button"
          className={`acj-tab ${tab === 'projects' ? 'acj-tab-active' : ''}`}
          onClick={() => setTab('projects')}
        >
          Proyectos ({projects.length})
        </button>
        <button
          type="button"
          className={`acj-tab ${tab === 'agenda' ? 'acj-tab-active' : ''}`}
          onClick={() => setTab('agenda')}
        >
          Agenda ({events.length})
        </button>
        <button
          type="button"
          className={`acj-tab ${tab === 'docs' ? 'acj-tab-active' : ''}`}
          onClick={() => setTab('docs')}
        >
          Documentación ({docs.length})
        </button>
        <button
          type="button"
          className={`acj-tab ${tab === 'history' ? 'acj-tab-active' : ''}`}
          onClick={() => setTab('history')}
        >
          Historial ({timelineItems.length})
        </button>
      </div>

      {/* Tab 1: Información general + Sucursales */}
      {tab === 'info' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 18 }}>
          <div className="acj-card acj-card-padded">
            <h2 style={{ fontSize: 15.5, fontWeight: 700, marginBottom: 14 }}>Datos de contacto y domicilio</h2>
            <dl style={{ display: 'grid', gridTemplateColumns: '130px 1fr', rowGap: 10, columnGap: 12, margin: 0 }}>
              <dt style={{ color: 'var(--acj-graphite-muted)', fontSize: 12.5 }}>Contacto</dt>
              <dd style={{ margin: 0 }}>{client.contact_name || '—'}</dd>
              <dt style={{ color: 'var(--acj-graphite-muted)', fontSize: 12.5 }}>Teléfono</dt>
              <dd style={{ margin: 0 }}>{client.phone || '—'}</dd>
              <dt style={{ color: 'var(--acj-graphite-muted)', fontSize: 12.5 }}>WhatsApp</dt>
              <dd style={{ margin: 0 }}>{client.whatsapp || '—'}</dd>
              <dt style={{ color: 'var(--acj-graphite-muted)', fontSize: 12.5 }}>Correo</dt>
              <dd style={{ margin: 0 }}>{client.email || '—'}</dd>
              <dt style={{ color: 'var(--acj-graphite-muted)', fontSize: 12.5 }}>Dirección</dt>
              <dd style={{ margin: 0 }}>{client.address || '—'}</dd>
              <dt style={{ color: 'var(--acj-graphite-muted)', fontSize: 12.5 }}>Localidad / CP</dt>
              <dd style={{ margin: 0 }}>
                {[client.city, client.province, client.postal_code].filter(Boolean).join(', ') || '—'}
              </dd>
              <dt style={{ color: 'var(--acj-graphite-muted)', fontSize: 12.5 }}>Observaciones</dt>
              <dd style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{client.notes || '—'}</dd>
            </dl>
          </div>

          <div className="acj-card acj-card-padded">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ fontSize: 15.5, fontWeight: 700 }}>Direcciones y sucursales</h2>
              {isManager && (
                <button
                  type="button"
                  className="acj-btn acj-btn-secondary acj-btn-sm"
                  onClick={() => setLocOpen(true)}
                >
                  <Plus size={14} /> Agregar sucursal
                </button>
              )}
            </div>
            {locations.length === 0 ? (
              <p style={{ fontSize: 13, color: 'var(--acj-graphite-muted)' }}>
                No hay sucursales adicionales registradas para este cliente.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {locations.map((loc) => (
                  <div
                    key={loc.id}
                    style={{
                      padding: 12,
                      borderRadius: 8,
                      border: '1px solid var(--acj-border)',
                      background: 'var(--acj-surface-subtle)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 10,
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                        <MapPin size={14} color="var(--acj-primary)" />
                        <span>{loc.label}</span>
                        {loc.is_primary && <span className="acj-badge acj-badge-primary">Principal</span>}
                      </div>
                      <div style={{ fontSize: 12.5, marginTop: 3 }}>
                        {[loc.address, loc.city, loc.province].filter(Boolean).join(', ')}
                      </div>
                      {(loc.contact_name || loc.phone) && (
                        <div style={{ fontSize: 12, color: 'var(--acj-graphite-muted)', marginTop: 2 }}>
                          {[loc.contact_name, loc.phone].filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </div>
                    {isManager && (
                      <button
                        type="button"
                        className="acj-btn acj-btn-ghost acj-btn-sm"
                        style={{ color: 'var(--acj-danger)' }}
                        onClick={async () => {
                          await deleteClientLocation(loc.id);
                          loadAll();
                        }}
                        aria-label="Eliminar sucursal"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Proyectos */}
      {tab === 'projects' && (
        <div className="acj-card acj-card-padded">
          {projects.length === 0 ? (
            <p style={{ color: 'var(--acj-graphite-muted)' }}>
              Este cliente todavía no tiene proyectos vinculados.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {projects.map((p) => (
                <Link
                  key={p.id}
                  to={`/proyectos/${p.id}`}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: 12,
                    border: '1px solid var(--acj-border)',
                    borderRadius: 8,
                    background: 'var(--acj-surface-subtle)',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Briefcase size={16} color="var(--acj-primary)" />
                    <div>
                      <div style={{ fontWeight: 600 }}>{p.name}</div>
                      <div style={{ fontSize: 12, color: 'var(--acj-graphite-muted)' }}>
                        Inicio: {formatDateAR(p.start_date)} · Resp.: {p.lead_user?.full_name ?? '—'}
                      </div>
                    </div>
                  </div>
                  <ProjectStatusBadge status={p.status} />
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Agenda */}
      {tab === 'agenda' && (
        <div className="acj-card acj-card-padded">
          {events.length === 0 ? (
            <p style={{ color: 'var(--acj-graphite-muted)' }}>
              No hay eventos en agenda vinculados a este cliente.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {events.map((ev) => (
                <div
                  key={ev.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: 12,
                    border: '1px solid var(--acj-border)',
                    borderRadius: 8,
                    background: 'var(--acj-surface-subtle)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <CalendarDays size={16} color="var(--acj-primary)" />
                    <div>
                      <div style={{ fontWeight: 600 }}>{ev.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--acj-graphite-muted)' }}>
                        {formatDateAR(ev.event_date)} · {formatTimeShort(ev.start_time)} –{' '}
                        {formatTimeShort(ev.end_time)} · Resp.: {ev.responsible_user?.full_name ?? '—'}
                      </div>
                    </div>
                  </div>
                  <EventStatusBadge status={ev.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Documentación */}
      {tab === 'docs' && (
        <div className="acj-card acj-card-padded">
          {docs.length === 0 ? (
            <p style={{ color: 'var(--acj-graphite-muted)' }}>
              No hay documentos vinculados a este cliente.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {docs.map((d) => (
                <Link
                  key={d.id}
                  to={`/documentacion?doc=${d.id}`}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: 12,
                    border: '1px solid var(--acj-border)',
                    borderRadius: 8,
                    background: 'var(--acj-surface-subtle)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <FileText size={16} color="var(--acj-primary)" />
                    <div>
                      <div style={{ fontWeight: 600 }}>
                        {d.doc_number} — {d.title}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--acj-graphite-muted)' }}>
                        {DOCUMENT_TYPE_LABELS[d.doc_type]} · Fecha: {formatDateAR(d.doc_date)}
                      </div>
                    </div>
                  </div>
                  <DocumentStatusBadge status={d.status} />
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 5: Historial */}
      {tab === 'history' && (
        <div className="acj-card acj-card-padded">
          {timelineItems.length === 0 ? (
            <p style={{ color: 'var(--acj-graphite-muted)' }}>Sin movimientos registrados aún.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {timelineItems.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 12,
                    padding: '10px 12px',
                    borderLeft: '3px solid var(--acj-primary)',
                    background: 'var(--acj-surface-subtle)',
                    borderRadius: '0 8px 8px 0',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <History size={14} color="var(--acj-primary)" />
                      <span className="acj-badge acj-badge-neutral">{item.kind}</span>
                      {item.link ? (
                        <Link to={item.link} style={{ fontWeight: 600, color: 'var(--acj-primary)' }}>
                          {item.title}
                        </Link>
                      ) : (
                        <span style={{ fontWeight: 600 }}>{item.title}</span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--acj-graphite-muted)', marginTop: 4 }}>
                      {item.detail}
                    </div>
                  </div>
                  <span style={{ fontSize: 11.5, color: 'var(--acj-graphite-muted)', whiteSpace: 'nowrap' }}>
                    {formatDateTimeAR(item.date)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal Editar Cliente */}
      <Modal
        open={editOpen}
        title="Editar cliente"
        onClose={() => setEditOpen(false)}
        maxWidth={680}
        footer={
          <>
            <button type="button" className="acj-btn acj-btn-secondary" onClick={() => setEditOpen(false)}>
              Cancelar
            </button>
            <button type="submit" form="edit-client-form" className="acj-btn acj-btn-primary" disabled={saving}>
              {saving ? 'Guardando...' : 'Guardar cambios'}
            </button>
          </>
        }
      >
        <form id="edit-client-form" onSubmit={handleSaveClient} className="acj-form-grid">
          {formError && <div className="acj-alert acj-alert-error acj-form-full">{formError}</div>}
          <div className="acj-field acj-form-full">
            <label className="acj-label">Nombre o razón social *</label>
            <input
              type="text"
              className="acj-input"
              value={editForm.business_name ?? ''}
              onChange={(e) => setEditForm({ ...editForm, business_name: e.target.value })}
              required
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">CUIT</label>
            <input
              type="text"
              className="acj-input"
              value={editForm.cuit ?? ''}
              onChange={(e) => setEditForm({ ...editForm, cuit: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Persona de contacto</label>
            <input
              type="text"
              className="acj-input"
              value={editForm.contact_name ?? ''}
              onChange={(e) => setEditForm({ ...editForm, contact_name: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Teléfono</label>
            <input
              type="tel"
              className="acj-input"
              value={editForm.phone ?? ''}
              onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">WhatsApp</label>
            <input
              type="tel"
              className="acj-input"
              value={editForm.whatsapp ?? ''}
              onChange={(e) => setEditForm({ ...editForm, whatsapp: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Correo electrónico</label>
            <input
              type="email"
              className="acj-input"
              value={editForm.email ?? ''}
              onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Estado</label>
            <select
              className="acj-select"
              value={editForm.status ?? 'active'}
              onChange={(e) => setEditForm({ ...editForm, status: e.target.value as ClientStatus })}
            >
              <option value="active">Activo</option>
              <option value="inactive">Inactivo</option>
            </select>
          </div>
          <div className="acj-field acj-form-full">
            <label className="acj-label">Dirección</label>
            <input
              type="text"
              className="acj-input"
              value={editForm.address ?? ''}
              onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Localidad</label>
            <input
              type="text"
              className="acj-input"
              value={editForm.city ?? ''}
              onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Provincia</label>
            <select
              className="acj-select"
              value={editForm.province ?? 'Buenos Aires'}
              onChange={(e) => setEditForm({ ...editForm, province: e.target.value })}
            >
              {ARGENTINA_PROVINCES.map((prov) => (
                <option key={prov} value={prov}>
                  {prov}
                </option>
              ))}
            </select>
          </div>
          <div className="acj-field acj-form-full">
            <label className="acj-label">Observaciones</label>
            <textarea
              className="acj-textarea"
              value={editForm.notes ?? ''}
              onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
            />
          </div>
        </form>
      </Modal>

      {/* Modal Agregar Sucursal */}
      <Modal
        open={locOpen}
        title="Agregar dirección o sucursal"
        onClose={() => setLocOpen(false)}
        footer={
          <>
            <button type="button" className="acj-btn acj-btn-secondary" onClick={() => setLocOpen(false)}>
              Cancelar
            </button>
            <button type="submit" form="add-loc-form" className="acj-btn acj-btn-primary" disabled={saving}>
              {saving ? 'Guardando...' : 'Agregar'}
            </button>
          </>
        }
      >
        <form id="add-loc-form" onSubmit={handleAddLocation} className="acj-form-grid">
          <div className="acj-field acj-form-full">
            <label className="acj-label">Nombre de sucursal / sede *</label>
            <input
              type="text"
              className="acj-input"
              placeholder="Ej.: Planta Industrial Norte"
              value={locForm.label}
              onChange={(e) => setLocForm({ ...locForm, label: e.target.value })}
              required
            />
          </div>
          <div className="acj-field acj-form-full">
            <label className="acj-label">Dirección *</label>
            <input
              type="text"
              className="acj-input"
              value={locForm.address}
              onChange={(e) => setLocForm({ ...locForm, address: e.target.value })}
              required
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Localidad</label>
            <input
              type="text"
              className="acj-input"
              value={locForm.city}
              onChange={(e) => setLocForm({ ...locForm, city: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Provincia</label>
            <select
              className="acj-select"
              value={locForm.province}
              onChange={(e) => setLocForm({ ...locForm, province: e.target.value })}
            >
              {ARGENTINA_PROVINCES.map((prov) => (
                <option key={prov} value={prov}>
                  {prov}
                </option>
              ))}
            </select>
          </div>
          <div className="acj-field">
            <label className="acj-label">Contacto en sede</label>
            <input
              type="text"
              className="acj-input"
              value={locForm.contact_name}
              onChange={(e) => setLocForm({ ...locForm, contact_name: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Teléfono</label>
            <input
              type="tel"
              className="acj-input"
              value={locForm.phone}
              onChange={(e) => setLocForm({ ...locForm, phone: e.target.value })}
            />
          </div>
          <label className="acj-form-full" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              checked={locForm.is_primary}
              onChange={(e) => setLocForm({ ...locForm, is_primary: e.target.checked })}
            />
            <span>Marcar como ubicación principal</span>
          </label>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteConfirm}
        title="Eliminar cliente"
        message={`¿Seguro que querés eliminar a "${client.business_name}"? Esta acción no se puede deshacer.`}
        loading={deleting}
        onConfirm={handleDeleteClient}
        onCancel={() => setDeleteConfirm(false)}
      />
    </div>
  );
};
