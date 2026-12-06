import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Camera, MessageSquare, Send, Trash2, Upload } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import type { Task, TaskComment, TaskFile, TaskStatus } from '@/types/database';
import { TASK_STATUS_LABELS } from '@/config/constants';
import {
  addTaskComment,
  deleteTask,
  deleteTaskFile,
  fetchTaskComments,
  fetchTaskFiles,
  updateTask,
  uploadTaskFile,
} from '@/services/projectsService';
import { getSignedFileUrl } from '@/services/storageService';
import { formatDateAR, formatDateTimeAR } from '@/utils/date';
import { formatFileSize } from '@/utils/validators';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/Modal';
import { SignedImage } from '@/components/ui/SignedImage';
import { PriorityBadge, TaskStatusBadge } from '@/components/ui/StatusBadge';

interface TaskDetailModalProps {
  task: Task | null;
  onClose: () => void;
  onUpdated: () => void;
}

export const TaskDetailModal: React.FC<TaskDetailModalProps> = ({
  task,
  onClose,
  onUpdated,
}) => {
  const { profile, isManager } = useAuth();
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [files, setFiles] = useState<TaskFile[]>([]);
  const [commentText, setCommentText] = useState('');
  const [isDifficulty, setIsDifficulty] = useState(false);
  const [photoCaption, setPhotoCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const loadExtras = useCallback(async () => {
    if (!task) return;
    try {
      const [c, f] = await Promise.all([fetchTaskComments(task.id), fetchTaskFiles(task.id)]);
      setComments(c);
      setFiles(f);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [task]);

  useEffect(() => {
    setError(null);
    setCommentText('');
    setIsDifficulty(false);
    loadExtras();
  }, [loadExtras]);

  if (!task) return null;

  const canModify = isManager || task.assigned_to === profile?.id;

  const handleStatusChange = async (nextStatus: TaskStatus) => {
    if (!profile) return;
    setBusy(true);
    setError(null);
    try {
      await updateTask(task.id, { status: nextStatus }, profile.id);
      onUpdated();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !commentText.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await addTaskComment(task.id, commentText.trim(), isDifficulty, profile.id);
      setCommentText('');
      setIsDifficulty(false);
      await loadExtras();
      onUpdated();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile) return;
    setBusy(true);
    setError(null);
    try {
      await uploadTaskFile(task.id, file, photoCaption, profile.id);
      setPhotoCaption('');
      await loadExtras();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleDeleteTask = async () => {
    if (!profile) return;
    setBusy(true);
    try {
      await deleteTask(task.id, task.title, profile.id);
      setConfirmDelete(false);
      onClose();
      onUpdated();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Modal
        open={Boolean(task)}
        title={task.title}
        subtitle={`${task.project?.name ?? ''} · ${task.client?.business_name ?? ''}`}
        onClose={onClose}
        maxWidth={760}
        footer={
          <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: 10 }}>
            <div>
              {isManager && (
                <button
                  type="button"
                  className="acj-btn acj-btn-ghost acj-btn-sm"
                  style={{ color: 'var(--acj-danger)' }}
                  onClick={() => setConfirmDelete(true)}
                  disabled={busy}
                >
                  <Trash2 size={14} /> Eliminar tarea
                </button>
              )}
            </div>
            <button type="button" className="acj-btn acj-btn-secondary" onClick={onClose}>
              Cerrar
            </button>
          </div>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {error && <div className="acj-alert acj-alert-error">{error}</div>}

          {/* Estado y metadatos */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 10,
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: 12,
              background: 'var(--acj-surface-subtle)',
              borderRadius: 8,
              border: '1px solid var(--acj-border)',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <TaskStatusBadge status={task.status} />
              <PriorityBadge priority={task.priority} />
              {task.has_difficulty && (
                <span className="acj-badge acj-badge-danger">
                  <AlertTriangle size={12} /> Dificultad informada
                </span>
              )}
            </div>

            {canModify && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 12, color: 'var(--acj-graphite-muted)' }}>Cambiar estado:</span>
                <select
                  className="acj-select"
                  style={{ width: 'auto', padding: '6px 10px' }}
                  value={task.status}
                  disabled={busy}
                  onChange={(e) => handleStatusChange(e.target.value as TaskStatus)}
                >
                  {(Object.keys(TASK_STATUS_LABELS) as TaskStatus[]).map((st) => (
                    <option key={st} value={st}>
                      {TASK_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {task.description && (
            <div>
              <div className="acj-label" style={{ marginBottom: 4 }}>
                Descripción
              </div>
              <p style={{ whiteSpace: 'pre-wrap', fontSize: 13.5 }}>{task.description}</p>
            </div>
          )}

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
              gap: 10,
              fontSize: 12.5,
              color: 'var(--acj-graphite-muted)',
            }}
          >
            <div>
              <strong>Responsable:</strong> {task.assignee?.full_name ?? 'Sin asignar'}
            </div>
            <div>
              <strong>Inicio:</strong> {formatDateAR(task.start_date)}
            </div>
            <div>
              <strong>Vencimiento:</strong> {formatDateAR(task.due_date)}
            </div>
            {task.completed_at && (
              <div>
                <strong>Completada:</strong> {formatDateTimeAR(task.completed_at)}
              </div>
            )}
          </div>

          {/* Fotografías y adjuntos */}
          <div style={{ borderTop: '1px solid var(--acj-border)', paddingTop: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ fontSize: 14.5, fontWeight: 700 }}>Fotografías y adjuntos ({files.length})</h3>
            </div>

            {canModify && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                <input
                  type="text"
                  className="acj-input"
                  style={{ flex: 1, minWidth: 180 }}
                  placeholder="Descripción breve de la foto (opcional)"
                  value={photoCaption}
                  onChange={(e) => setPhotoCaption(e.target.value)}
                />
                <label className="acj-btn acj-btn-secondary acj-btn-sm" style={{ cursor: 'pointer' }}>
                  <Camera size={15} /> Cámara / Foto
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    hidden
                    onChange={handleFileUpload}
                    disabled={busy}
                  />
                </label>
                <label className="acj-btn acj-btn-secondary acj-btn-sm" style={{ cursor: 'pointer' }}>
                  <Upload size={15} /> PDF / Archivo
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    hidden
                    onChange={handleFileUpload}
                    disabled={busy}
                  />
                </label>
              </div>
            )}

            {files.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 10 }}>
                {files.map((f) => {
                  const isImg = f.mime_type?.startsWith('image/');
                  return (
                    <div
                      key={f.id}
                      style={{
                        border: '1px solid var(--acj-border)',
                        borderRadius: 8,
                        overflow: 'hidden',
                        background: 'var(--acj-surface-subtle)',
                      }}
                    >
                      {isImg ? (
                        <SignedImage
                          bucket="task-files"
                          storagePath={f.storage_path}
                          alt={f.caption || f.file_name}
                          style={{ width: '100%', height: 110, objectFit: 'cover', display: 'block' }}
                        />
                      ) : (
                        <div style={{ padding: 14, fontSize: 12, textAlign: 'center' }}>
                          {f.file_name} ({formatFileSize(f.size_bytes)})
                        </div>
                      )}
                      <div style={{ padding: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <button
                          type="button"
                          className="acj-btn acj-btn-ghost acj-btn-sm"
                          style={{ padding: '2px 4px', fontSize: 11.5 }}
                          onClick={async () => {
                            const url = await getSignedFileUrl('task-files', f.storage_path);
                            window.open(url, '_blank', 'noopener,noreferrer');
                          }}
                        >
                          {f.caption || 'Ver archivo'}
                        </button>
                        {(isManager || f.created_by === profile?.id) && (
                          <button
                            type="button"
                            className="acj-btn acj-btn-ghost acj-btn-sm"
                            style={{ color: 'var(--acj-danger)', padding: 4 }}
                            onClick={async () => {
                              await deleteTaskFile(f);
                              loadExtras();
                            }}
                            aria-label="Eliminar archivo"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Comentarios y dificultades */}
          <div style={{ borderTop: '1px solid var(--acj-border)', paddingTop: 14 }}>
            <h3 style={{ fontSize: 14.5, fontWeight: 700, marginBottom: 10 }}>
              <MessageSquare size={15} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
              Comentarios y novedades ({comments.length})
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
              {comments.length === 0 ? (
                <p style={{ fontSize: 12.5, color: 'var(--acj-graphite-muted)' }}>
                  Todavía no hay comentarios en esta tarea.
                </p>
              ) : (
                comments.map((c) => (
                  <div
                    key={c.id}
                    style={{
                      padding: 10,
                      borderRadius: 8,
                      border: `1px solid ${c.is_difficulty ? '#ebc9c9' : 'var(--acj-border)'}`,
                      background: c.is_difficulty ? 'var(--acj-danger-bg)' : 'var(--acj-surface-subtle)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                      <strong>
                        {c.author?.full_name ?? 'Usuario'}
                        {c.is_difficulty && (
                          <span className="acj-badge acj-badge-danger" style={{ marginLeft: 8 }}>
                            Dificultad
                          </span>
                        )}
                      </strong>
                      <span style={{ color: 'var(--acj-graphite-muted)' }}>
                        {formatDateTimeAR(c.created_at)}
                      </span>
                    </div>
                    <p style={{ marginTop: 4, fontSize: 13, whiteSpace: 'pre-wrap' }}>{c.content}</p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAddComment} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <textarea
                className="acj-textarea"
                style={{ minHeight: 68 }}
                placeholder="Escribí un avance, comentario o informá una dificultad..."
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                  <input
                    type="checkbox"
                    checked={isDifficulty}
                    onChange={(e) => setIsDifficulty(e.target.checked)}
                  />
                  Marcar como dificultad / inconveniente técnico
                </label>
                <button type="submit" className="acj-btn acj-btn-primary acj-btn-sm" disabled={busy || !commentText.trim()}>
                  <Send size={14} /> Enviar comentario
                </button>
              </div>
            </form>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmDelete}
        title="Eliminar tarea"
        message={`¿Seguro que querés eliminar la tarea "${task.title}"?`}
        loading={busy}
        onConfirm={handleDeleteTask}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
};
