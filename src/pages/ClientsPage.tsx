import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, ChevronLeft, ChevronRight, Mail, MapPin, Phone, Plus, Search } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import type { Client, ClientStatus } from '@/types/database';
import { ARGENTINA_PROVINCES } from '@/config/constants';
import { createClient, fetchClients } from '@/services/clientsService';
import { formatDateAR, getTodayArgentinaISO } from '@/utils/date';
import { formatCuit, isValidCuit, isValidEmail } from '@/utils/validators';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { Modal } from '@/components/ui/Modal';
import styles from './ClientsPage.module.css';

const PAGE_SIZE = 12;

export const ClientsPage: React.FC = () => {
  const { profile, isManager } = useAuth();
  const [items, setItems] = useState<Client[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ClientStatus | 'all'>('all');
  const [cityFilter, setCityFilter] = useState('');
  const [sortBy, setSortBy] = useState<'business_name' | 'registered_at' | 'city'>('business_name');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    business_name: '',
    cuit: '',
    contact_name: '',
    phone: '',
    whatsapp: '',
    email: '',
    address: '',
    city: '',
    province: 'Buenos Aires',
    postal_code: '',
    notes: '',
    status: 'active' as ClientStatus,
    registered_at: getTodayArgentinaISO(),
  });

  const loadClients = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchClients({
        search,
        status: statusFilter,
        city: cityFilter,
        sortBy,
        sortAsc,
        page,
        pageSize: PAGE_SIZE,
      });
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, cityFilter, sortBy, sortAsc, page]);

  useEffect(() => {
    loadClients();
  }, [loadClients]);

  const handleOpenCreate = () => {
    setFormError(null);
    setForm({
      business_name: '',
      cuit: '',
      contact_name: '',
      phone: '',
      whatsapp: '',
      email: '',
      address: '',
      city: '',
      province: 'Buenos Aires',
      postal_code: '',
      notes: '',
      status: 'active',
      registered_at: getTodayArgentinaISO(),
    });
    setModalOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setFormError(null);

    if (!form.business_name.trim()) {
      setFormError('El nombre o razón social es obligatorio.');
      return;
    }
    if (form.cuit.trim() && !isValidCuit(form.cuit)) {
      setFormError('El CUIT debe contener 11 dígitos numéricos.');
      return;
    }
    if (form.email.trim() && !isValidEmail(form.email)) {
      setFormError('El correo electrónico no tiene un formato válido.');
      return;
    }

    setSaving(true);
    try {
      await createClient(
        {
          business_name: form.business_name.trim(),
          cuit: form.cuit.trim() ? formatCuit(form.cuit) : null,
          contact_name: form.contact_name.trim() || null,
          phone: form.phone.trim() || null,
          whatsapp: form.whatsapp.trim() || null,
          email: form.email.trim() || null,
          address: form.address.trim() || null,
          city: form.city.trim() || null,
          province: form.province.trim() || null,
          postal_code: form.postal_code.trim() || null,
          notes: form.notes.trim() || null,
          status: form.status,
          registered_at: form.registered_at || getTodayArgentinaISO(),
        },
        profile.id
      );
      setModalOpen(false);
      await loadClients();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="acj-page">
      <div className="acj-page-header">
        <div>
          <h1 className="acj-page-title">Clientes</h1>
          <p className="acj-page-subtitle">
            Administración de clientes, sucursales e historial técnico ({total} registros)
          </p>
        </div>
        {isManager && (
          <button type="button" className="acj-btn acj-btn-primary" onClick={handleOpenCreate}>
            <Plus size={16} />
            Nuevo cliente
          </button>
        )}
      </div>

      {/* Filtros y buscador */}
      <div className={`acj-card acj-card-padded ${styles.filtersBar}`}>
        <div className={styles.searchWrap}>
          <Search size={16} className={styles.searchIcon} />
          <input
            type="search"
            className="acj-input"
            style={{ paddingLeft: 34 }}
            placeholder="Buscar por razón social, contacto, CUIT o correo..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <input
          type="text"
          className="acj-input"
          placeholder="Filtrar por localidad..."
          value={cityFilter}
          onChange={(e) => {
            setCityFilter(e.target.value);
            setPage(1);
          }}
        />

        <select
          className="acj-select"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as ClientStatus | 'all');
            setPage(1);
          }}
        >
          <option value="all">Todos los estados</option>
          <option value="active">Activos</option>
          <option value="inactive">Inactivos</option>
        </select>

        <select
          className="acj-select"
          value={`${sortBy}:${sortAsc ? 'asc' : 'desc'}`}
          onChange={(e) => {
            const [field, dir] = e.target.value.split(':') as [
              'business_name' | 'registered_at' | 'city',
              'asc' | 'desc',
            ];
            setSortBy(field);
            setSortAsc(dir === 'asc');
          }}
        >
          <option value="business_name:asc">Nombre (A–Z)</option>
          <option value="business_name:desc">Nombre (Z–A)</option>
          <option value="registered_at:desc">Alta más reciente</option>
          <option value="registered_at:asc">Alta más antigua</option>
          <option value="city:asc">Localidad (A–Z)</option>
        </select>
      </div>

      {error && <div className="acj-alert acj-alert-error">{error}</div>}

      {loading ? (
        <LoadingSpinner label="Cargando clientes..." />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No se encontraron clientes"
          description={
            search || cityFilter || statusFilter !== 'all'
              ? 'Probá ajustando los filtros de búsqueda para ver otros resultados.'
              : 'Todavía no registraste clientes en ACJ. Creá el primer cliente para comenzar a organizar proyectos y presupuestos.'
          }
          actionLabel={isManager ? 'Crear primer cliente' : undefined}
          onAction={isManager ? handleOpenCreate : undefined}
        />
      ) : (
        <>
          {/* Tabla escritorio */}
          <div className={`acj-card ${styles.desktopTableWrap}`}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Nombre / Razón social</th>
                  <th>Teléfono</th>
                  <th>Correo</th>
                  <th>Localidad</th>
                  <th>Estado</th>
                  <th>Fecha de alta</th>
                </tr>
              </thead>
              <tbody>
                {items.map((client) => (
                  <tr key={client.id}>
                    <td>
                      <Link to={`/clientes/${client.id}`} className={styles.clientLink}>
                        {client.business_name}
                      </Link>
                      {client.contact_name && (
                        <div className={styles.subText}>Contacto: {client.contact_name}</div>
                      )}
                    </td>
                    <td>{client.phone || client.whatsapp || '—'}</td>
                    <td>{client.email || '—'}</td>
                    <td>{[client.city, client.province].filter(Boolean).join(', ') || '—'}</td>
                    <td>
                      <span
                        className={`acj-badge ${
                          client.status === 'active' ? 'acj-badge-success' : 'acj-badge-neutral'
                        }`}
                      >
                        {client.status === 'active' ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td>{formatDateAR(client.registered_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Tarjetas móvil (sin scroll horizontal) */}
          <div className={styles.mobileCards}>
            {items.map((client) => (
              <Link
                key={client.id}
                to={`/clientes/${client.id}`}
                className={`acj-card ${styles.mobileCard}`}
              >
                <div className={styles.mobileCardTop}>
                  <strong>{client.business_name}</strong>
                  <span
                    className={`acj-badge ${
                      client.status === 'active' ? 'acj-badge-success' : 'acj-badge-neutral'
                    }`}
                  >
                    {client.status === 'active' ? 'Activo' : 'Inactivo'}
                  </span>
                </div>
                <div className={styles.mobileMeta}>
                  {(client.phone || client.whatsapp) && (
                    <span>
                      <Phone size={13} /> {client.phone || client.whatsapp}
                    </span>
                  )}
                  {client.email && (
                    <span>
                      <Mail size={13} /> {client.email}
                    </span>
                  )}
                  {client.city && (
                    <span>
                      <MapPin size={13} /> {client.city}
                    </span>
                  )}
                </div>
                <div className={styles.subText}>Alta: {formatDateAR(client.registered_at)}</div>
              </Link>
            ))}
          </div>

          {/* Paginación */}
          {totalPages > 1 && (
            <div className={styles.pagination}>
              <span className={styles.subText}>
                Página {page} de {totalPages}
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="acj-btn acj-btn-secondary acj-btn-sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  <ChevronLeft size={15} /> Anterior
                </button>
                <button
                  type="button"
                  className="acj-btn acj-btn-secondary acj-btn-sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Siguiente <ChevronRight size={15} />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal Nuevo Cliente */}
      <Modal
        open={modalOpen}
        title="Nuevo cliente"
        subtitle="Completá los datos principales del cliente."
        onClose={() => setModalOpen(false)}
        maxWidth={700}
        footer={
          <>
            <button
              type="button"
              className="acj-btn acj-btn-secondary"
              onClick={() => setModalOpen(false)}
              disabled={saving}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="new-client-form"
              className="acj-btn acj-btn-primary"
              disabled={saving}
            >
              {saving ? 'Guardando...' : 'Guardar cliente'}
            </button>
          </>
        }
      >
        <form id="new-client-form" onSubmit={handleCreate} className="acj-form-grid">
          {formError && (
            <div className="acj-alert acj-alert-error acj-form-full">{formError}</div>
          )}
          <div className="acj-field acj-form-full">
            <label className="acj-label">Nombre o razón social *</label>
            <input
              type="text"
              className="acj-input"
              value={form.business_name}
              onChange={(e) => setForm({ ...form, business_name: e.target.value })}
              required
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">CUIT (opcional)</label>
            <input
              type="text"
              className="acj-input"
              placeholder="20-12345678-9"
              value={form.cuit}
              onChange={(e) => setForm({ ...form, cuit: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Persona de contacto</label>
            <input
              type="text"
              className="acj-input"
              value={form.contact_name}
              onChange={(e) => setForm({ ...form, contact_name: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Teléfono</label>
            <input
              type="tel"
              className="acj-input"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">WhatsApp</label>
            <input
              type="tel"
              className="acj-input"
              value={form.whatsapp}
              onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Correo electrónico</label>
            <input
              type="email"
              className="acj-input"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Fecha de alta</label>
            <input
              type="date"
              className="acj-input"
              value={form.registered_at}
              onChange={(e) => setForm({ ...form, registered_at: e.target.value })}
            />
          </div>
          <div className="acj-field acj-form-full">
            <label className="acj-label">Dirección</label>
            <input
              type="text"
              className="acj-input"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Localidad</label>
            <input
              type="text"
              className="acj-input"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Provincia</label>
            <select
              className="acj-select"
              value={form.province}
              onChange={(e) => setForm({ ...form, province: e.target.value })}
            >
              {ARGENTINA_PROVINCES.map((prov) => (
                <option key={prov} value={prov}>
                  {prov}
                </option>
              ))}
            </select>
          </div>
          <div className="acj-field">
            <label className="acj-label">Código postal</label>
            <input
              type="text"
              className="acj-input"
              value={form.postal_code}
              onChange={(e) => setForm({ ...form, postal_code: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Estado</label>
            <select
              className="acj-select"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as ClientStatus })}
            >
              <option value="active">Activo</option>
              <option value="inactive">Inactivo</option>
            </select>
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
    </div>
  );
};
