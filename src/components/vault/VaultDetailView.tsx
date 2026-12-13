import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  Copy,
  Cpu,
  Edit3,
  Eye,
  EyeOff,
  Grid,
  Hash,
  MapPin,
  QrCode,
  Shield,
  StickyNote,
  Trash2,
  User,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import type { VaultEntry } from '@/types/database';
import {
  deleteVaultEntry,
  fetchVaultEntryById,
  isExternalImageUrl,
} from '@/services/vaultService';
import { formatDateAR, formatDateTimeAR } from '@/utils/date';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { SignedImage } from '@/components/ui/SignedImage';
import { parsePatternValue, VaultPatternDiagram } from './VaultPatternDiagram';

interface VaultDetailViewProps {
  entryId: string;
  onBack: () => void;
  onEdit: (id: string) => void;
  onDeleted: () => void;
}

const CopyButton: React.FC<{ value: string | null }> = ({ value }) => {
  const [copied, setCopied] = useState(false);
  if (!value) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <button
      type="button"
      className="acj-btn acj-btn-ghost acj-btn-sm"
      style={{ padding: '4px 6px' }}
      onClick={handleCopy}
      title={copied ? 'Copiado' : 'Copiar'}
      aria-label="Copiar al portapapeles"
    >
      {copied ? <Check size={14} color="var(--acj-success)" /> : <Copy size={14} />}
    </button>
  );
};

const SecretRow: React.FC<{ label: string; value: string | null }> = ({ label, value }) => {
  const [visible, setVisible] = useState(false);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span style={{ fontSize: 12, color: 'var(--acj-graphite-muted)', fontWeight: 600 }}>
        {label}
      </span>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          padding: '7px 10px',
          background: 'var(--acj-white)',
          border: '1px solid var(--acj-border)',
          borderRadius: 6,
        }}
      >
        <span
          style={{
            fontFamily: visible ? 'monospace' : 'inherit',
            fontSize: 13.5,
            color: value ? 'var(--acj-graphite)' : 'var(--acj-graphite-muted)',
            wordBreak: 'break-all',
          }}
        >
          {value ? (visible ? value : '••••••••') : '—'}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          {value && (
            <button
              type="button"
              className="acj-btn acj-btn-ghost acj-btn-sm"
              style={{ padding: '4px 6px' }}
              onClick={() => setVisible((v) => !v)}
              title={visible ? 'Ocultar' : 'Mostrar'}
              aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            >
              {visible ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          )}
          <CopyButton value={value} />
        </div>
      </div>
    </div>
  );
};

export const VaultDetailView: React.FC<VaultDetailViewProps> = ({
  entryId,
  onBack,
  onEdit,
  onDeleted,
}) => {
  const { profile } = useAuth();
  const [entry, setEntry] = useState<VaultEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchVaultEntryById(entryId);
      setEntry(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [entryId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDelete = async () => {
    if (!entry || !profile) return;
    setDeleting(true);
    try {
      await deleteVaultEntry(entry.id, entry.site_name, profile.id);
      setConfirmDelete(false);
      onDeleted();
    } catch (err) {
      setError((err as Error).message);
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Cargando ficha de Bóveda Segura..." />;

  if (!entry) {
    return (
      <div className="acj-page">
        <div className="acj-alert acj-alert-error">
          {error || 'No se encontró la ficha solicitada.'}
        </div>
        <button
          type="button"
          className="acj-btn acj-btn-secondary"
          style={{ alignSelf: 'flex-start' }}
          onClick={onBack}
        >
          <ArrowLeft size={15} /> Volver al listado
        </button>
      </div>
    );
  }

  const renderCredentialBlock = (
    title: string,
    icon: React.ReactNode,
    user: string | null,
    password: string | null
  ) => (
    <div
      style={{
        padding: 14,
        borderRadius: 8,
        border: '1px solid var(--acj-border)',
        background: 'var(--acj-surface-subtle)',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700, fontSize: 13.5 }}>
        {icon}
        <span>{title}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 12, color: 'var(--acj-graphite-muted)', fontWeight: 600 }}>
            Usuario
          </span>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              padding: '7px 10px',
              background: 'var(--acj-white)',
              border: '1px solid var(--acj-border)',
              borderRadius: 6,
            }}
          >
            <span style={{ fontSize: 13.5 }}>{user || '—'}</span>
            <CopyButton value={user} />
          </div>
        </div>
        <SecretRow label="Contraseña" value={password} />
      </div>
    </div>
  );

  const renderVaultImage = (pathOrUrl: string, alt: string) => {
    const parsedPattern = parsePatternValue(pathOrUrl);
    if (parsedPattern) {
      return <VaultPatternDiagram sequence={parsedPattern} size={230} />;
    }
    return isExternalImageUrl(pathOrUrl) ? (
      <img
        src={pathOrUrl}
        alt={alt}
        style={{ maxWidth: '100%', maxHeight: 260, objectFit: 'contain', borderRadius: 8 }}
      />
    ) : (
      <SignedImage
        bucket="vault-files"
        storagePath={pathOrUrl}
        alt={alt}
        style={{ maxWidth: '100%', maxHeight: 260, objectFit: 'contain', borderRadius: 8 }}
      />
    );
  };

  return (
    <div className="acj-page">
      <div className="acj-page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button type="button" className="acj-btn acj-btn-secondary acj-btn-sm" onClick={onBack}>
            <ArrowLeft size={15} />
          </button>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Building2 size={18} color="var(--acj-primary)" />
              <h1 className="acj-page-title">{entry.site_name}</h1>
            </div>
            {entry.address && <p className="acj-page-subtitle">{entry.address}</p>}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="acj-btn acj-btn-secondary" onClick={() => onEdit(entry.id)}>
            <Edit3 size={15} /> Editar
          </button>
          <button
            type="button"
            className="acj-btn acj-btn-ghost"
            style={{ color: 'var(--acj-danger)' }}
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 size={15} /> Eliminar
          </button>
        </div>
      </div>

      {error && <div className="acj-alert acj-alert-error">{error}</div>}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: 18,
          alignItems: 'start',
        }}
      >
        {/* Información General */}
        <section className="acj-card acj-card-padded" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 style={{ fontSize: 15.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <MapPin size={16} color="var(--acj-primary)" />
            Información general del equipo
          </h2>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div>
                <div style={{ fontSize: 12, color: 'var(--acj-graphite-muted)' }}>Dirección</div>
                <div style={{ fontWeight: 500 }}>{entry.address || '—'}</div>
              </div>
              <CopyButton value={entry.address} />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <div style={{ fontSize: 12, color: 'var(--acj-graphite-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Cpu size={12} /> Canales DVR/XVR
                </div>
                <div style={{ fontWeight: 500 }}>
                  {entry.channels_count != null ? `${entry.channels_count} canales` : '—'}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 12, color: 'var(--acj-graphite-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Calendar size={12} /> Fecha de instalación
                </div>
                <div style={{ fontWeight: 500 }}>{formatDateAR(entry.installation_date)}</div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div>
                <div style={{ fontSize: 12, color: 'var(--acj-graphite-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Hash size={12} /> Número de serie (S/N)
                </div>
                <div style={{ fontWeight: 500, fontFamily: entry.serial_number ? 'monospace' : 'inherit' }}>
                  {entry.serial_number || '—'}
                </div>
              </div>
              <CopyButton value={entry.serial_number} />
            </div>
          </div>

          <div
            style={{
              paddingTop: 10,
              borderTop: '1px solid var(--acj-border)',
              fontSize: 11.5,
              color: 'var(--acj-graphite-muted)',
              display: 'flex',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 6,
            }}
          >
            <span>Creado: {formatDateTimeAR(entry.created_at)}</span>
            <span>Actualizado: {formatDateTimeAR(entry.updated_at)}</span>
          </div>
        </section>

        {/* Accesos */}
        <section className="acj-card acj-card-padded" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ fontSize: 15.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Shield size={16} color="var(--acj-primary)" />
            Credenciales de acceso
          </h2>

          {renderCredentialBlock(
            'Administrador',
            <Shield size={14} color="var(--acj-primary)" />,
            entry.admin_user,
            entry.admin_password
          )}
          {renderCredentialBlock(
            'Usuario Regular 1',
            <User size={14} color="var(--acj-sage)" />,
            entry.user1,
            entry.password1
          )}
          {renderCredentialBlock(
            'Usuario Regular 2',
            <User size={14} color="var(--acj-sage)" />,
            entry.user2,
            entry.password2
          )}
        </section>

        {/* Observaciones */}
        {entry.notes && (
          <section className="acj-card acj-card-padded">
            <h2 style={{ fontSize: 15.5, fontWeight: 700, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
              <StickyNote size={16} color="var(--acj-primary)" />
              Observaciones
            </h2>
            <p style={{ whiteSpace: 'pre-wrap', fontSize: 13.5 }}>{entry.notes}</p>
          </section>
        )}

        {/* QR */}
        {entry.qr_image_path && (
          <section className="acj-card acj-card-padded">
            <h2 style={{ fontSize: 15.5, fontWeight: 700, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
              <QrCode size={16} color="var(--acj-primary)" />
              Código QR
            </h2>
            <div style={{ display: 'flex', justifyContent: 'center', background: 'var(--acj-surface-subtle)', padding: 12, borderRadius: 8 }}>
              {renderVaultImage(entry.qr_image_path, 'Código QR del equipo')}
            </div>
          </section>
        )}

        {/* Patrón de desbloqueo */}
        {entry.pattern_image_path && (
          <section className="acj-card acj-card-padded">
            <h2 style={{ fontSize: 15.5, fontWeight: 700, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Grid size={16} color="var(--acj-primary)" />
              Patrón de desbloqueo
            </h2>
            <div style={{ display: 'flex', justifyContent: 'center', background: 'var(--acj-surface-subtle)', padding: 12, borderRadius: 8 }}>
              {renderVaultImage(entry.pattern_image_path, 'Patrón de desbloqueo')}
            </div>
          </section>
        )}
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Eliminar ficha de Bóveda Segura"
        message={`¿Seguro que querés eliminar la ficha "${entry.site_name}" de la Bóveda Segura?`}
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
};
