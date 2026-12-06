import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Edit3, FileText, Paperclip, Plus, Trash2, Upload } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import type {
  DocumentRecord,
  PriorityLevel,
  Profile,
  Project,
  ProjectFile,
  ProjectStatus,
  Task,
  TaskStatus,
} from '@/types/database';
import { DOCUMENT_TYPE_LABELS, PRIORITY_LABELS, PROJECT_STATUS_LABELS, TASK_STATUS_LABELS } from '@/config/constants';
import {
  calculateProjectProgress,
  createTask,
  deleteProject,
  deleteProjectFile,
  fetchProjectById,
  fetchProjectFiles,
  fetchTasks,
  updateProject,
  updateTask,
  uploadProjectFile,
} from '@/services/projectsService';
import { fetchDocuments } from '@/services/documentsService';
import { fetchActiveTeamOptions } from '@/services/teamService';
import { getSignedFileUrl } from '@/services/storageService';
import { formatDateAR, getTodayArgentinaISO } from '@/utils/date';
import { formatFileSize } from '@/utils/validators';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { Modal } from '@/components/ui/Modal';
import { DocumentStatusBadge, PriorityBadge, ProjectStatusBadge, TaskStatusBadge } from '@/components/ui/StatusBadge';
import { TaskDetailModal } from '@/components/projects/TaskDetailModal';

export const ProjectDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile, isAdmin, isManager } = useAuth();

  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [team, setTeam] = useState<Pick<Profile, 'id' | 'full_name' | 'role'>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    assigned_to: '',
    start_date: getTodayArgentinaISO(),
    due_date: '',
    priority: 'normal' as PriorityLevel,
  });

  const [editForm, setEditForm] = useState({
    name: '',
    description: '',
    location_text: '',
    lead_user_id: '',
    member_ids: [] as string[],
    start_date: '',
    estimated_end_date: '',
    priority: 'normal' as PriorityLevel,
    status: 'pending' as ProjectStatus,
    notes: '',
  });

  const loadAll = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [p, t, f, d, tm] = await Promise.all([
        fetchProjectById(id),
        fetchTasks({ projectId: id }),
        fetchProjectFiles(id),
        fetchDocuments({ projectId: id }),
        fetchActiveTeamOptions(),
      ]);
      setProject(p);
      setTasks(t);
      setFiles(f);
      setDocs(d);
      setTeam(tm);
      setSelectedTask((prev) => (prev ? t.find((item) => item.id === prev.id) ?? null : null));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (loading) return <LoadingSpinner label="Cargando proyecto..." />;
  if (!project) {
    return (
      <div className="acj-page">
        <div className="acj-alert acj-alert-error">
          Proyecto no encontrado o sin permisos de acceso.
        </div>
        <Link to="/proyectos" className="acj-btn acj-btn-secondary" style={{ alignSelf: 'flex-start' }}>
          <ArrowLeft size={15} /> Volver a proyectos
        </Link>
      </div>
    );
  }

  const progress = calculateProjectProgress(tasks);

  const openEdit = () => {
    setEditForm({
      name: project.name,
      description: project.description || '',
      location_text: project.location_text || '',
      lead_user_id: project.lead_user_id || '',
      member_ids: project.members?.map((m) => m.user_id) ?? [],
      start_date: project.start_date || '',
      estimated_end_date: project.estimated_end_date || '',
      priority: project.priority,
      status: project.status,
      notes: project.notes || '',
    });
    setEditModalOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !editForm.name.trim()) return;
    setBusy(true);
    try {
      await updateProject(
        project.id,
        {
          name: editForm.name.trim(),
          description: editForm.description.trim() || null,
          location_text: editForm.location_text.trim() || null,
          lead_user_id: editForm.lead_user_id || null,
          start_date: editForm.start_date || null,
          estimated_end_date: editForm.estimated_end_date || null,
          priority: editForm.priority,
          status: editForm.status,
          notes: editForm.notes.trim() || null,
        },
        editForm.member_ids,
        profile.id
      );
      setEditModalOpen(false);
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !taskForm.title.trim()) return;
    setBusy(true);
    try {
      await createTask(
        {
          project_id: project.id,
          client_id: project.client_id,
          title: taskForm.title.trim(),
          description: taskForm.description.trim() || null,
          assigned_to: taskForm.assigned_to || null,
          start_date: taskForm.start_date || null,
          due_date: taskForm.due_date || null,
          priority: taskForm.priority,
          status: 'pending',
        },
        profile.id
      );
      setTaskModalOpen(false);
      setTaskForm({
        title: '',
        description: '',
        assigned_to: '',
        start_date: getTodayArgentinaISO(),
        due_date: '',
        priority: 'normal',
      });
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile) return;
    setBusy(true);
    try {
      await uploadProjectFile(project.id, file, profile.id);
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleDeleteProject = async () => {
    if (!profile) return;
    setBusy(true);
    try {
      await deleteProject(project.id, project.name, profile.id);
      navigate('/proyectos');
    } catch (err) {
      setError((err as Error).message);
      setDeleteOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="acj-page">
      <div className="acj-page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Link to="/proyectos" className="acj-btn acj-btn-secondary acj-btn-sm">
            <ArrowLeft size={15} />
          </Link>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h1 className="acj-page-title">{project.name}</h1>
              <ProjectStatusBadge status={project.status} />
              <PriorityBadge priority={project.priority} />
            </div>
            <p className="acj-page-subtitle">
              Cliente: <Link to={`/clientes/${project.client_id}`} style={{ color: 'var(--acj-primary)', fontWeight: 600 }}>{project.client?.business_name}</Link>
              {project.location_text ? ` · ${project.location_text}` : ''}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {isManager && (
            <>
              <button type="button" className="acj-btn acj-btn-secondary" onClick={openEdit}>
                <Edit3 size={15} /> Editar proyecto
              </button>
              <button type="button" className="acj-btn acj-btn-primary" onClick={() => setTaskModalOpen(true)}>
                <Plus size={15} /> Agregar tarea
              </button>
            </>
          )}
          {isAdmin && (
            <button
              type="button"
              className="acj-btn acj-btn-ghost"
              style={{ color: 'var(--acj-danger)' }}
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
      </div>

      {error && <div className="acj-alert acj-alert-error">{error}</div>}

      {/* Info + Progreso */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
        <div className="acj-card acj-card-padded">
          <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Detalles del proyecto</h2>
          <p style={{ fontSize: 13.5, marginBottom: 12, whiteSpace: 'pre-wrap' }}>
            {project.description || 'Sin descripción cargada.'}
          </p>
          <div style={{ fontSize: 12.5, color: 'var(--acj-graphite-muted)', display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div><strong>Responsable principal:</strong> {project.lead_user?.full_name ?? 'Sin asignar'}</div>
            <div>
              <strong>Integrantes:</strong>{' '}
              {project.members && project.members.length > 0
                ? project.members.map((m) => m.profile?.full_name).filter(Boolean).join(', ')
                : 'Sin integrantes adicionales'}
            </div>
            <div>
              <strong>Fechas:</strong> Inicio {formatDateAR(project.start_date)} · Fin previsto{' '}
              {formatDateAR(project.estimated_end_date)}
            </div>
            {project.notes && <div><strong>Observaciones:</strong> {project.notes}</div>}
          </div>
        </div>

        <div className="acj-card acj-card-padded">
          <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Avance y adjuntos</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <div style={{ flex: 1, height: 9, background: 'var(--acj-light-gray)', borderRadius: 999, overflow: 'hidden' }}>
              <div style={{ width: `${progress}%`, height: '100%', background: 'var(--acj-primary)' }} />
            </div>
            <strong>{progress}%</strong>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>Archivos adjuntos ({files.length})</span>
            <label className="acj-btn acj-btn-secondary acj-btn-sm" style={{ cursor: 'pointer' }}>
              <Upload size={14} /> Adjuntar
              <input type="file" hidden onChange={handleUploadFile} disabled={busy} />
            </label>
          </div>
          {files.length === 0 ? (
            <p style={{ fontSize: 12.5, color: 'var(--acj-graphite-muted)' }}>Sin archivos adjuntos.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {files.map((f) => (
                <div
                  key={f.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '6px 10px',
                    borderRadius: 6,
                    background: 'var(--acj-surface-subtle)',
                    border: '1px solid var(--acj-border)',
                  }}
                >
                  <button
                    type="button"
                    style={{
                      border: 'none',
                      background: 'transparent',
                      padding: 0,
                      color: 'var(--acj-primary)',
                      fontSize: 12.5,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                    onClick={async () => {
                      const url = await getSignedFileUrl('project-files', f.storage_path);
                      window.open(url, '_blank', 'noopener,noreferrer');
                    }}
                  >
                    <Paperclip size={13} /> {f.file_name} ({formatFileSize(f.size_bytes)})
                  </button>
                  {(isManager || f.created_by === profile?.id) && (
                    <button
                      type="button"
                      className="acj-btn acj-btn-ghost acj-btn-sm"
                      style={{ color: 'var(--acj-danger)', padding: 4 }}
                      onClick={async () => {
                        await deleteProjectFile(f);
                        loadAll();
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Tareas del proyecto */}
      <section className="acj-card acj-card-padded">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2 style={{ fontSize: 15.5, fontWeight: 700 }}>Tareas del proyecto ({tasks.length})</h2>
        </div>
        {tasks.length === 0 ? (
          <p style={{ fontSize: 13, color: 'var(--acj-graphite-muted)' }}>
            Todavía no se agregaron tareas en este proyecto.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {tasks.map((t) => (
              <div
                key={t.id}
                style={{
                  padding: 12,
                  borderRadius: 8,
                  border: '1px solid var(--acj-border)',
                  background: 'var(--acj-surface-subtle)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                <div>
                  <button
                    type="button"
                    style={{
                      border: 'none',
                      background: 'transparent',
                      padding: 0,
                      fontWeight: 600,
                      color: 'var(--acj-primary)',
                      fontSize: 14,
                    }}
                    onClick={() => setSelectedTask(t)}
                  >
                    {t.title}
                  </button>
                  <div style={{ fontSize: 12, color: 'var(--acj-graphite-muted)', marginTop: 2 }}>
                    Resp.: {t.assignee?.full_name ?? 'Sin asignar'} · Vence: {formatDateAR(t.due_date)}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <PriorityBadge priority={t.priority} />
                  {isManager || t.assigned_to === profile?.id ? (
                    <select
                      className="acj-select"
                      style={{ width: 'auto', padding: '5px 8px', fontSize: 12.5 }}
                      value={t.status}
                      onChange={async (e) => {
                        if (!profile) return;
                        await updateTask(t.id, { status: e.target.value as TaskStatus }, profile.id);
                        loadAll();
                      }}
                    >
                      {(Object.keys(TASK_STATUS_LABELS) as TaskStatus[]).map((st) => (
                        <option key={st} value={st}>
                          {TASK_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <TaskStatusBadge status={t.status} />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Documentos vinculados */}
      <section className="acj-card acj-card-padded">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2 style={{ fontSize: 15.5, fontWeight: 700 }}>Documentación vinculada ({docs.length})</h2>
          <Link to={`/documentacion?proyecto=${project.id}`} className="acj-btn acj-btn-secondary acj-btn-sm">
            <FileText size={14} /> Nuevo documento
          </Link>
        </div>
        {docs.length === 0 ? (
          <p style={{ fontSize: 13, color: 'var(--acj-graphite-muted)' }}>No hay documentos asociados.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {docs.map((d) => (
              <Link
                key={d.id}
                to={`/documentacion?doc=${d.id}`}
                style={{
                  padding: 10,
                  borderRadius: 8,
                  border: '1px solid var(--acj-border)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <strong>{d.doc_number}</strong> — {d.title}{' '}
                  <span style={{ fontSize: 12, color: 'var(--acj-graphite-muted)' }}>
                    ({DOCUMENT_TYPE_LABELS[d.doc_type]})
                  </span>
                </div>
                <DocumentStatusBadge status={d.status} />
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Modales */}
      <Modal
        open={taskModalOpen}
        title="Agregar tarea al proyecto"
        onClose={() => setTaskModalOpen(false)}
        footer={
          <>
            <button type="button" className="acj-btn acj-btn-secondary" onClick={() => setTaskModalOpen(false)}>
              Cancelar
            </button>
            <button type="submit" form="proj-task-form" className="acj-btn acj-btn-primary" disabled={busy}>
              Guardar tarea
            </button>
          </>
        }
      >
        <form id="proj-task-form" onSubmit={handleCreateTask} className="acj-form-grid">
          <div className="acj-field acj-form-full">
            <label className="acj-label">Título *</label>
            <input
              type="text"
              className="acj-input"
              value={taskForm.title}
              onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
              required
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Responsable</label>
            <select
              className="acj-select"
              value={taskForm.assigned_to}
              onChange={(e) => setTaskForm({ ...taskForm, assigned_to: e.target.value })}
            >
              <option value="">Sin asignar</option>
              {team.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name}
                </option>
              ))}
            </select>
          </div>
          <div className="acj-field">
            <label className="acj-label">Prioridad</label>
            <select
              className="acj-select"
              value={taskForm.priority}
              onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value as PriorityLevel })}
            >
              {(Object.keys(PRIORITY_LABELS) as PriorityLevel[]).map((pr) => (
                <option key={pr} value={pr}>
                  {PRIORITY_LABELS[pr]}
                </option>
              ))}
            </select>
          </div>
          <div className="acj-field">
            <label className="acj-label">Inicio</label>
            <input
              type="date"
              className="acj-input"
              value={taskForm.start_date}
              onChange={(e) => setTaskForm({ ...taskForm, start_date: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Vencimiento</label>
            <input
              type="date"
              className="acj-input"
              value={taskForm.due_date}
              onChange={(e) => setTaskForm({ ...taskForm, due_date: e.target.value })}
            />
          </div>
          <div className="acj-field acj-form-full">
            <label className="acj-label">Descripción</label>
            <textarea
              className="acj-textarea"
              value={taskForm.description}
              onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
            />
          </div>
        </form>
      </Modal>

      <Modal
        open={editModalOpen}
        title="Editar proyecto"
        onClose={() => setEditModalOpen(false)}
        maxWidth={680}
        footer={
          <>
            <button type="button" className="acj-btn acj-btn-secondary" onClick={() => setEditModalOpen(false)}>
              Cancelar
            </button>
            <button type="submit" form="edit-proj-form" className="acj-btn acj-btn-primary" disabled={busy}>
              Guardar cambios
            </button>
          </>
        }
      >
        <form id="edit-proj-form" onSubmit={handleSaveEdit} className="acj-form-grid">
          <div className="acj-field acj-form-full">
            <label className="acj-label">Nombre *</label>
            <input
              type="text"
              className="acj-input"
              value={editForm.name}
              onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
              required
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Estado</label>
            <select
              className="acj-select"
              value={editForm.status}
              onChange={(e) => setEditForm({ ...editForm, status: e.target.value as ProjectStatus })}
            >
              {(Object.keys(PROJECT_STATUS_LABELS) as ProjectStatus[]).map((st) => (
                <option key={st} value={st}>
                  {PROJECT_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>
          <div className="acj-field">
            <label className="acj-label">Prioridad</label>
            <select
              className="acj-select"
              value={editForm.priority}
              onChange={(e) => setEditForm({ ...editForm, priority: e.target.value as PriorityLevel })}
            >
              {(Object.keys(PRIORITY_LABELS) as PriorityLevel[]).map((pr) => (
                <option key={pr} value={pr}>
                  {PRIORITY_LABELS[pr]}
                </option>
              ))}
            </select>
          </div>
          <div className="acj-field">
            <label className="acj-label">Responsable principal</label>
            <select
              className="acj-select"
              value={editForm.lead_user_id}
              onChange={(e) => setEditForm({ ...editForm, lead_user_id: e.target.value })}
            >
              <option value="">Sin asignar</option>
              {team.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name}
                </option>
              ))}
            </select>
          </div>
          <div className="acj-field">
            <label className="acj-label">Ubicación</label>
            <input
              type="text"
              className="acj-input"
              value={editForm.location_text}
              onChange={(e) => setEditForm({ ...editForm, location_text: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Inicio</label>
            <input
              type="date"
              className="acj-input"
              value={editForm.start_date}
              onChange={(e) => setEditForm({ ...editForm, start_date: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Fin previsto</label>
            <input
              type="date"
              className="acj-input"
              value={editForm.estimated_end_date}
              onChange={(e) => setEditForm({ ...editForm, estimated_end_date: e.target.value })}
            />
          </div>
          <div className="acj-field acj-form-full">
            <label className="acj-label">Descripción</label>
            <textarea
              className="acj-textarea"
              value={editForm.description}
              onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
            />
          </div>
        </form>
      </Modal>

      <TaskDetailModal
        task={selectedTask}
        onClose={() => setSelectedTask(null)}
        onUpdated={loadAll}
      />

      <ConfirmDialog
        open={deleteOpen}
        title="Eliminar proyecto"
        message={`¿Seguro que querés eliminar el proyecto "${project.name}" y todas sus tareas?`}
        loading={busy}
        onConfirm={handleDeleteProject}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
};
