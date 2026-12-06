import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Check, CheckCheck, RefreshCw } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import type { NotificationRecord } from '@/types/database';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  syncDueReminders,
} from '@/services/notificationsService';
import { formatDateTimeAR } from '@/utils/date';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';

const TYPE_LABELS: Record<string, string> = {
  task_assigned: 'Tarea asignada',
  task_due_soon: 'Próxima a vencer',
  task_overdue: 'Tarea vencida',
  status_change: 'Cambio de estado',
  new_comment: 'Nuevo comentario',
  project_created: 'Nuevo proyecto',
  quote_approved: 'Presupuesto aprobado',
  document_generated: 'Documento emitido',
  upcoming_event: 'Evento próximo',
};

function getEntityLink(n: NotificationRecord): string | null {
  if (!n.entity_type || !n.entity_id) return null;
  if (n.entity_type === 'project') return `/proyectos/${n.entity_id}`;
  if (n.entity_type === 'task') return '/proyectos?vista=tareas';
  if (n.entity_type === 'document') return `/documentacion?doc=${n.entity_id}`;
  if (n.entity_type === 'event') return '/agenda';
  return null;
}

export const NotificationsPage: React.FC = () => {
  const { profile } = useAuth();
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchNotifications(100);
      setItems(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleMarkAll = async () => {
    if (!profile) return;
    setBusy(true);
    try {
      await markAllNotificationsRead(profile.id);
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSync = async () => {
    setBusy(true);
    try {
      await syncDueReminders();
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const visible = filter === 'unread' ? items.filter((i) => !i.is_read) : items;
  const unreadCount = items.filter((i) => !i.is_read).length;

  return (
    <div className="acj-page">
      <div className="acj-page-header">
        <div>
          <h1 className="acj-page-title">Notificaciones</h1>
          <p className="acj-page-subtitle">
            {unreadCount} sin leer · Alertas de tareas, agenda, comentarios y presupuestos
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="acj-btn acj-btn-secondary acj-btn-sm"
            onClick={handleSync}
            disabled={busy}
          >
            <RefreshCw size={14} /> Verificar vencimientos
          </button>
          {unreadCount > 0 && (
            <button
              type="button"
              className="acj-btn acj-btn-primary acj-btn-sm"
              onClick={handleMarkAll}
              disabled={busy}
            >
              <CheckCheck size={14} /> Marcar todas como leídas
            </button>
          )}
        </div>
      </div>

      <div className="acj-tabs">
        <button
          type="button"
          className={`acj-tab ${filter === 'all' ? 'acj-tab-active' : ''}`}
          onClick={() => setFilter('all')}
        >
          Todas ({items.length})
        </button>
        <button
          type="button"
          className={`acj-tab ${filter === 'unread' ? 'acj-tab-active' : ''}`}
          onClick={() => setFilter('unread')}
        >
          No leídas ({unreadCount})
        </button>
      </div>

      {error && <div className="acj-alert acj-alert-error">{error}</div>}

      {loading ? (
        <LoadingSpinner label="Cargando notificaciones..." />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={filter === 'unread' ? 'No tenés notificaciones pendientes' : 'Sin notificaciones'}
          description="Cuando te asignen tareas, haya vencimientos próximos o se aprueben presupuestos aparecerán acá."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {visible.map((n) => {
            const targetLink = getEntityLink(n);
            return (
              <div
                key={n.id}
                className="acj-card"
                style={{
                  padding: 14,
                  borderLeft: n.is_read ? '1px solid var(--acj-border)' : '4px solid var(--acj-primary)',
                  background: n.is_read ? 'var(--acj-white)' : '#F5F8FC',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ minWidth: 220, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="acj-badge acj-badge-primary">
                      {TYPE_LABELS[n.type] || n.type}
                    </span>
                    <strong style={{ fontSize: 14 }}>{n.title}</strong>
                    {!n.is_read && <span className="acj-badge acj-badge-sand">Nueva</span>}
                  </div>
                  <p style={{ fontSize: 13, marginTop: 4, color: 'var(--acj-graphite)' }}>
                    {n.description}
                  </p>
                  <div style={{ fontSize: 11.5, color: 'var(--acj-graphite-muted)', marginTop: 4 }}>
                    {formatDateTimeAR(n.created_at)}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  {targetLink && (
                    <Link
                      to={targetLink}
                      className="acj-btn acj-btn-secondary acj-btn-sm"
                      onClick={async () => {
                        if (!n.is_read) await markNotificationRead(n.id);
                      }}
                    >
                      Abrir
                    </Link>
                  )}
                  {!n.is_read && (
                    <button
                      type="button"
                      className="acj-btn acj-btn-ghost acj-btn-sm"
                      onClick={async () => {
                        await markNotificationRead(n.id);
                        load();
                      }}
                    >
                      <Check size={14} /> Marcar leída
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
