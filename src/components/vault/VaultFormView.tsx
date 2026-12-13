import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Cpu,
  Eye,
  EyeOff,
  Hash,
  MapPin,
  Save,
  Shield,
  StickyNote,
  Trash2,
  User,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import type { VaultEntry } from '@/types/database';
import {
  createVaultEntry,
  deleteVaultEntry,
  fetchVaultEntryById,
  updateVaultEntry,
} from '@/services/vaultService';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { VaultImageField } from './VaultImageField';

interface VaultFormViewProps {
  editingId: string | null;
  onBack: () => void;
  onSaved: () => void;
  onDeleted: () => void;
}

const PasswordInput: React.FC<{
  label: string;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
}> = ({ label, value, placeholder, onChange }) => {
  const [visible, setVisible] = useState(false);

  return (
    <div className="acj-field">
      <label className="acj-label">{label}</label>
      <div style={{ position: 'relative' }}>
        <input
          type={visible ? 'text' : 'password'}
          className="acj-input"
          style={{ paddingRight: 36 }}
          value={value}
          placeholder={placeholder || '••••••••'}
          autoComplete="new-password"
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          className="acj-btn acj-btn-ghost acj-btn-sm"
          style={{
            position: 'absolute',
            right: 4,
            top: '50%',
            transform: 'translateY(-50%)',
            padding: '4px 6px',
          }}
          onClick={() => setVisible((v) => !v)}
          tabIndex={-1}
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        >
          {visible ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
      </div>
    </div>
  );
};

export const VaultFormView: React.FC<VaultFormViewProps> = ({
  editingId,
  onBack,
  onSaved,
  onDeleted,
}) => {
  const { profile } = useAuth();
  const isEditing = Boolean(editingId);

  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadedEntry, setLoadedEntry] = useState<VaultEntry | null>(null);

  const [form, setForm] = useState({
    site_name: '',
    address: '',
    channels_count: '',
    serial_number: '',
    installation_date: '',
    qr_image_path: '',
    pattern_image_path: '',
    admin_user: '',
    admin_password: '',
    user1: '',
    password1: '',
    user2: '',
    password2: '',
    notes: '',
  });

  const loadExisting = useCallback(async () => {
    if (!editingId) return;
    setLoading(true);
    setError(null);
    try {
      const entry = await fetchVaultEntryById(editingId);
      if (!entry) {
        setError('No se encontró la ficha solicitada.');
        return;
      }
      setLoadedEntry(entry);
      setForm({
        site_name: entry.site_name || '',
        address: entry.address || '',
        channels_count: entry.channels_count != null ? String(entry.channels_count) : '',
        serial_number: entry.serial_number || '',
        installation_date: entry.installation_date || '',
        qr_image_path: entry.qr_image_path || '',
        pattern_image_path: entry.pattern_image_path || '',
        admin_user: entry.admin_user || '',
        admin_password: entry.admin_password || '',
        user1: entry.user1 || '',
        password1: entry.password1 || '',
        user2: entry.user2 || '',
        password2: entry.password2 || '',
        notes: entry.notes || '',
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [editingId]);

  useEffect(() => {
    loadExisting();
  }, [loadExisting]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setError(null);

    if (!form.site_name.trim()) {
      setError('El nombre del consorcio, cliente o sitio es obligatorio.');
      return;
    }
    const parsedChannels = form.channels_count ? parseInt(form.channels_count, 10) : null;
    if (parsedChannels !== null && (Number.isNaN(parsedChannels) || parsedChannels < 1 || parsedChannels > 256)) {
      setError('La cantidad de canales debe ser un número entre 1 y 256.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        site_name: form.site_name.trim(),
        address: form.address.trim() || null,
        channels_count: parsedChannels,
        serial_number: form.serial_number.trim() || null,
        installation_date: form.installation_date || null,
        qr_image_path: form.qr_image_path || null,
        pattern_image_path: form.pattern_image_path || null,
        admin_user: form.admin_user.trim() || null,
        admin_password: form.admin_password || null,
        user1: form.user1.trim() || null,
        password1: form.password1 || null,
        user2: form.user2.trim() || null,
        password2: form.password2 || null,
        notes: form.notes.trim() || null,
      };

      if (isEditing && editingId) {
        await updateVaultEntry(editingId, payload, profile.id);
      } else {
        await createVaultEntry(payload, profile.id);
      }
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingId || !profile) return;
    setDeleting(true);
    try {
      await deleteVaultEntry(editingId, loadedEntry?.site_name || form.site_name, profile.id);
      setConfirmDelete(false);
      onDeleted();
    } catch (err) {
      setError((err as Error).message);
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Cargando datos de la ficha..." />;

  return (
    <div className="acj-page">
      <div className="acj-page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button type="button" className="acj-btn acj-btn-secondary acj-btn-sm" onClick={onBack}>
            <ArrowLeft size={15} />
          </button>
          <div>
            <h1 className="acj-page-title">{isEditing ? 'Editar ficha' : 'Nueva ficha'}</h1>
            <p className="acj-page-subtitle">
              {isEditing
                ? `Editando: ${loadedEntry?.site_name ?? ''}`
                : 'Registrá las credenciales y accesos del equipo'}
            </p>
          </div>
        </div>
      </div>

      {error && <div className="acj-alert acj-alert-error">{error}</div>}

      <form
        onSubmit={handleSubmit}
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 2fr) minmax(280px, 1fr)',
          gap: 18,
          alignItems: 'start',
        }}
        className="acj-vault-form-layout"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Información General */}
          <section className="acj-card acj-card-padded">
            <h2 style={{ fontSize: 15.5, fontWeight: 700, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
              <MapPin size={16} color="var(--acj-primary)" />
              Información general
            </h2>
            <div className="acj-form-grid">
              <div className="acj-field acj-form-full">
                <label className="acj-label">Nombre del consorcio / cliente / sitio *</label>
                <input
                  type="text"
                  className="acj-input"
                  placeholder="Ej.: Consorcio Av. Rivadavia 1234"
                  value={form.site_name}
                  onChange={(e) => setForm({ ...form, site_name: e.target.value })}
                  required
                />
              </div>

              <div className="acj-field acj-form-full">
                <label className="acj-label">Dirección</label>
                <input
                  type="text"
                  className="acj-input"
                  placeholder="Ej.: Av. Rivadavia 1234, CABA"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </div>

              <div className="acj-field">
                <label className="acj-label">
                  <Cpu size={13} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />
                  Canales DVR/XVR
                </label>
                <input
                  type="number"
                  min={1}
                  max={256}
                  className="acj-input"
                  placeholder="Ej.: 8"
                  value={form.channels_count}
                  onChange={(e) => setForm({ ...form, channels_count: e.target.value })}
                />
              </div>

              <div className="acj-field">
                <label className="acj-label">
                  <Hash size={13} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />
                  Número de serie (S/N)
                </label>
                <input
                  type="text"
                  className="acj-input"
                  placeholder="Ej.: 123456789ABC"
                  value={form.serial_number}
                  onChange={(e) => setForm({ ...form, serial_number: e.target.value })}
                />
              </div>

              <div className="acj-field">
                <label className="acj-label">
                  <Calendar size={13} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />
                  Fecha de instalación
                </label>
                <input
                  type="date"
                  className="acj-input"
                  value={form.installation_date}
                  onChange={(e) => setForm({ ...form, installation_date: e.target.value })}
                />
              </div>
            </div>
          </section>

          {/* Accesos */}
          <section className="acj-card acj-card-padded" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ fontSize: 15.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Shield size={16} color="var(--acj-primary)" />
              Accesos y credenciales
            </h2>

            <div
              style={{
                padding: 14,
                borderRadius: 8,
                background: 'var(--acj-surface-subtle)',
                border: '1px solid var(--acj-border)',
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Shield size={14} color="var(--acj-primary)" /> Administrador
              </div>
              <div className="acj-form-grid">
                <div className="acj-field">
                  <label className="acj-label">Usuario Admin</label>
                  <input
                    type="text"
                    className="acj-input"
                    placeholder="admin"
                    autoComplete="off"
                    value={form.admin_user}
                    onChange={(e) => setForm({ ...form, admin_user: e.target.value })}
                  />
                </div>
                <PasswordInput
                  label="Contraseña Admin"
                  value={form.admin_password}
                  placeholder="Contraseña del administrador"
                  onChange={(val) => setForm({ ...form, admin_password: val })}
                />
              </div>
            </div>

            <div
              style={{
                padding: 14,
                borderRadius: 8,
                background: 'var(--acj-surface-subtle)',
                border: '1px solid var(--acj-border)',
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                <User size={14} color="var(--acj-sage)" /> Usuario Regular 1
              </div>
              <div className="acj-form-grid">
                <div className="acj-field">
                  <label className="acj-label">Usuario</label>
                  <input
                    type="text"
                    className="acj-input"
                    placeholder="usuario1"
                    autoComplete="off"
                    value={form.user1}
                    onChange={(e) => setForm({ ...form, user1: e.target.value })}
                  />
                </div>
                <PasswordInput
                  label="Contraseña"
                  value={form.password1}
                  onChange={(val) => setForm({ ...form, password1: val })}
                />
              </div>
            </div>

            <div
              style={{
                padding: 14,
                borderRadius: 8,
                background: 'var(--acj-surface-subtle)',
                border: '1px solid var(--acj-border)',
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                <User size={14} color="var(--acj-sage)" /> Usuario Regular 2
              </div>
              <div className="acj-form-grid">
                <div className="acj-field">
                  <label className="acj-label">Usuario</label>
                  <input
                    type="text"
                    className="acj-input"
                    placeholder="usuario2"
                    autoComplete="off"
                    value={form.user2}
                    onChange={(e) => setForm({ ...form, user2: e.target.value })}
                  />
                </div>
                <PasswordInput
                  label="Contraseña"
                  value={form.password2}
                  onChange={(val) => setForm({ ...form, password2: val })}
                />
              </div>
            </div>
          </section>

          {/* Observaciones */}
          <section className="acj-card acj-card-padded">
            <h2 style={{ fontSize: 15.5, fontWeight: 700, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
              <StickyNote size={16} color="var(--acj-primary)" />
              Observaciones
            </h2>
            <textarea
              className="acj-textarea"
              rows={4}
              placeholder="Notas técnicas, cambios de clave, detalles de acceso..."
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </section>
        </div>

        {/* Columna lateral */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <VaultImageField
            title="Código QR"
            hint="Opcional. Subí el código QR del equipo para acceso rápido."
            value={form.qr_image_path}
            kind="qr"
            onChange={(val) => setForm({ ...form, qr_image_path: val })}
          />

          <VaultImageField
            title="Patrón de desbloqueo"
            hint="Opcional. Usá Insertar Patrón para dibujarlo o subí una imagen."
            value={form.pattern_image_path}
            kind="pattern"
            onChange={(val) => setForm({ ...form, pattern_image_path: val })}
          />

          <div className="acj-card acj-card-padded" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button type="submit" className="acj-btn acj-btn-primary" disabled={saving}>
              <Save size={15} /> {saving ? 'Guardando...' : isEditing ? 'Guardar cambios' : 'Crear ficha'}
            </button>
            <button type="button" className="acj-btn acj-btn-secondary" onClick={onBack} disabled={saving}>
              Cancelar
            </button>
            {isEditing && (
              <button
                type="button"
                className="acj-btn acj-btn-ghost"
                style={{ color: 'var(--acj-danger)', marginTop: 4 }}
                onClick={() => setConfirmDelete(true)}
                disabled={saving}
              >
                <Trash2 size={14} /> Eliminar ficha
              </button>
            )}
          </div>
        </div>
      </form>

      <style>{`
        @media (max-width: 900px) {
          .acj-vault-form-layout {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>

      <ConfirmDialog
        open={confirmDelete}
        title="Eliminar ficha de Bóveda Segura"
        message={`¿Seguro que querés eliminar la ficha "${loadedEntry?.site_name || form.site_name}"?`}
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
};
