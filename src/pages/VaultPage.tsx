import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  Edit3,
  Eye,
  Hash,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import type { VaultEntry } from '@/types/database';
import { deleteVaultEntry, fetchVaultEntries } from '@/services/vaultService';
import { formatDateAR } from '@/utils/date';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { VaultDetailView } from '@/components/vault/VaultDetailView';
import { VaultFormView } from '@/components/vault/VaultFormView';
import styles from './VaultPage.module.css';

type ViewState = 'list' | 'form' | 'detail';

export const VaultPage: React.FC = () => {
  const { profile } = useAuth();
  const [view, setView] = useState<ViewState>('list');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);

  const [entries, setEntries] = useState<VaultEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<VaultEntry | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadEntries = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchVaultEntries();
      setEntries(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.site_name.toLowerCase().includes(q) ||
        (e.address?.toLowerCase().includes(q) ?? false) ||
        (e.serial_number?.toLowerCase().includes(q) ?? false)
    );
  }, [entries, search]);

  const goList = () => {
    setView('list');
    setEditingId(null);
    setDetailId(null);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !profile) return;
    setDeleting(true);
    try {
      await deleteVaultEntry(deleteTarget.id, deleteTarget.site_name, profile.id);
      setDeleteTarget(null);
      await loadEntries();
    } catch (err) {
      setError((err as Error).message);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  if (view === 'form') {
    return (
      <VaultFormView
        editingId={editingId}
        onBack={goList}
        onSaved={() => {
          goList();
          loadEntries();
        }}
        onDeleted={() => {
          goList();
          loadEntries();
        }}
      />
    );
  }

  if (view === 'detail' && detailId) {
    return (
      <VaultDetailView
        entryId={detailId}
        onBack={goList}
        onEdit={(id) => {
          setEditingId(id);
          setView('form');
        }}
        onDeleted={() => {
          goList();
          loadEntries();
        }}
      />
    );
  }

  return (
    <div className="acj-page">
      <div className="acj-page-header">
        <div>
          <h1 className="acj-page-title">Bóveda Segura</h1>
          <p className="acj-page-subtitle">
            Credenciales y accesos técnicos de equipos DVR/XVR
          </p>
        </div>
        <button
          type="button"
          className="acj-btn acj-btn-primary"
          onClick={() => {
            setEditingId(null);
            setView('form');
          }}
        >
          <Plus size={16} /> Nueva ficha
        </button>
      </div>

      {/* Buscador */}
      <div className={`acj-card acj-card-padded ${styles.searchCard}`}>
        <div className={styles.searchWrap}>
          <Search size={16} className={styles.searchIcon} />
          <input
            type="search"
            className="acj-input"
            style={{ paddingLeft: 34 }}
            placeholder="Buscar por nombre, dirección o número de serie..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {!loading && (
          <span className={styles.countBadge}>
            <Shield size={14} color="var(--acj-primary)" />
            {entries.length} {entries.length === 1 ? 'ficha' : 'fichas'} en la bóveda
            {search.trim() ? ` · ${filtered.length} coincidencia${filtered.length === 1 ? '' : 's'}` : ''}
          </span>
        )}
      </div>

      {error && (
        <div className="acj-alert acj-alert-error" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <span>Error al cargar la bóveda: {error}</span>
          <button type="button" className="acj-btn acj-btn-secondary acj-btn-sm" onClick={loadEntries}>
            <RefreshCw size={14} /> Reintentar
          </button>
        </div>
      )}

      {loading ? (
        <LoadingSpinner label="Cargando fichas de Bóveda Segura..." />
      ) : entries.length === 0 ? (
        <EmptyState
          icon={Lock}
          title="La bóveda está vacía"
          description="Guardá las credenciales de acceso, códigos QR y patrones de tus equipos DVR/XVR de forma organizada."
          actionLabel="Crear primera ficha"
          onAction={() => {
            setEditingId(null);
            setView('form');
          }}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title="Sin resultados"
          description={`No se encontraron fichas para "${search}".`}
          actionLabel="Limpiar búsqueda"
          onAction={() => setSearch('')}
        />
      ) : (
        <div className={styles.grid}>
          {filtered.map((entry) => (
            <div key={entry.id} className={`acj-card ${styles.card}`}>
              <div className={styles.cardHeader}>
                <div className={styles.cardIcon}>
                  <Building2 size={18} />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className={styles.cardTitle}>{entry.site_name}</div>
                  {entry.address && (
                    <div className={styles.cardAddress}>
                      <MapPin size={12} /> {entry.address}
                    </div>
                  )}
                </div>
              </div>

              {(entry.serial_number || entry.channels_count != null) && (
                <div className={styles.chips}>
                  {entry.serial_number && (
                    <span className="acj-badge acj-badge-neutral">
                      <Hash size={11} /> S/N: {entry.serial_number}
                    </span>
                  )}
                  {entry.channels_count != null && (
                    <span className="acj-badge acj-badge-primary">
                      {entry.channels_count} canales
                    </span>
                  )}
                </div>
              )}

              <div className={styles.cardFooter}>
                <span className={styles.dateText}>
                  <Calendar size={12} /> Act. {formatDateAR(entry.updated_at)}
                </span>
                <div className={styles.cardActions}>
                  <button
                    type="button"
                    className="acj-btn acj-btn-primary acj-btn-sm"
                    onClick={() => {
                      setDetailId(entry.id);
                      setView('detail');
                    }}
                  >
                    <Eye size={14} /> Abrir
                  </button>
                  <button
                    type="button"
                    className="acj-btn acj-btn-secondary acj-btn-sm"
                    onClick={() => {
                      setEditingId(entry.id);
                      setView('form');
                    }}
                    aria-label="Editar ficha"
                    title="Editar"
                  >
                    <Edit3 size={14} />
                  </button>
                  <button
                    type="button"
                    className="acj-btn acj-btn-ghost acj-btn-sm"
                    style={{ color: 'var(--acj-danger)' }}
                    onClick={() => setDeleteTarget(entry)}
                    aria-label="Eliminar ficha"
                    title="Eliminar"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Eliminar ficha de Bóveda Segura"
        message={`¿Seguro que querés eliminar la ficha "${deleteTarget?.site_name}"?`}
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
