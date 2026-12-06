import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Briefcase,
  CheckSquare,
  Kanban,
  ListTodo,
  Plus,
  Search,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import type {
  Client,
  PriorityLevel,
  Profile,
  Project,
  ProjectStatus,
  Task,
  TaskStatus,
} from '@/types/database';
import {
  PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
  TASK_STATUS_LABELS,
} from '@/config/constants';
import { fetchAllActiveClients } from '@/services/clientsService';
import {
  calculateProjectProgress,
  createProject,
  createTask,
  fetchProjects,
  fetchTasks,
  updateProject,
  updateTask,
} from '@/services/projectsService';
import { fetchActiveTeamOptions } from '@/services/teamService';
import { formatDateAR, getTodayArgentinaISO } from '@/utils/date';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { Modal } from '@/components/ui/Modal';
import { PriorityBadge, ProjectStatusBadge, TaskStatusBadge } from '@/components/ui/StatusBadge';
import { TaskDetailModal } from '@/components/projects/TaskDetailModal';
import styles from './ProjectsPage.module.css';

type ViewTab = 'projects' | 'kanban' | 'tasks';

const KANBAN_COLUMNS: TaskStatus[] = [
  'pending',
  'in_progress',
  'in_review',
  'completed',
  'cancelled',
];

export const ProjectsPage: React.FC = () => {
  const { profile, isManager } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialVista = searchParams.get('vista');
  const [view, setView] = useState<ViewTab>(
    initialVista === 'kanban' ? 'kanban' : initialVista === 'tareas' ? 'tasks' : 'projects'
  );

  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [clients, setClients] = useState<Pick<Client, 'id' | 'business_name' | 'address' | 'city'>[]>([]);
  const [team, setTeam] = useState<Pick<Profile, 'id' | 'full_name' | 'role'>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);
  const [projectFilter, setProjectFilter] = useState('');

  // Modals
  const [projModalOpen, setProjModalOpen] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [projForm, setProjForm] = useState({
    name: '',
    description: '',
    client_id: '',
    location_text: '',
    lead_user_id: '',
    member_ids: [] as string[],
    start_date: getTodayArgentinaISO(),
    estimated_end_date: '',
    priority: 'normal' as PriorityLevel,
    status: 'pending' as ProjectStatus,
    notes: '',
  });

  const [taskForm, setTaskForm] = useState({
    project_id: '',
    title: '',
    description: '',
    assigned_to: '',
    start_date: getTodayArgentinaISO(),
    due_date: '',
    priority: 'normal' as PriorityLevel,
    status: 'pending' as TaskStatus,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [projData, taskData, clientData, teamData] = await Promise.all([
        fetchProjects(),
        fetchTasks(),
        fetchAllActiveClients(),
        fetchActiveTeamOptions(),
      ]);
      setProjects(projData);
      setTasks(taskData);
      setClients(clientData);
      setTeam(teamData);
      setSelectedTask((prev) => (prev ? taskData.find((t) => t.id === prev.id) ?? null : null));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSwitchView = (next: ViewTab) => {
    setView(next);
    if (next === 'kanban') setSearchParams({ vista: 'kanban' });
    else if (next === 'tasks') setSearchParams({ vista: 'tareas' });
    else setSearchParams({});
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setFormError(null);

    if (!projForm.name.trim()) {
      setFormError('El nombre del proyecto es obligatorio.');
      return;
    }
    if (!projForm.client_id) {
      setFormError('Seleccioná un cliente.');
      return;
    }

    setSaving(true);
    try {
      await createProject(
        {
          name: projForm.name.trim(),
          description: projForm.description.trim() || null,
          client_id: projForm.client_id,
          location_text: projForm.location_text.trim() || null,
          lead_user_id: projForm.lead_user_id || null,
          start_date: projForm.start_date || null,
          estimated_end_date: projForm.estimated_end_date || null,
          priority: projForm.priority,
          status: projForm.status,
          notes: projForm.notes.trim() || null,
        },
        projForm.member_ids,
        profile.id
      );
      setProjModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setFormError(null);

    const parentProject = projects.find((p) => p.id === taskForm.project_id);
    if (!parentProject) {
      setFormError('Seleccioná un proyecto.');
      return;
    }
    if (!taskForm.title.trim()) {
      setFormError('El título de la tarea es obligatorio.');
      return;
    }

    setSaving(true);
    try {
      await createTask(
        {
          project_id: parentProject.id,
          client_id: parentProject.client_id,
          title: taskForm.title.trim(),
          description: taskForm.description.trim() || null,
          assigned_to: taskForm.assigned_to || null,
          start_date: taskForm.start_date || null,
          due_date: taskForm.due_date || null,
          priority: taskForm.priority,
          status: taskForm.status,
        },
        profile.id
      );
      setTaskModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleQuickTaskStatus = async (task: Task, status: TaskStatus) => {
    if (!profile) return;
    try {
      await updateTask(task.id, { status }, profile.id);
      await loadData();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleQuickProjectStatus = async (project: Project, status: ProjectStatus) => {
    if (!profile) return;
    try {
      await updateProject(project.id, { status }, null, profile.id);
      await loadData();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const q = search.trim().toLowerCase();
  const filteredProjects = projects.filter((p) => {
    if (onlyMine && profile) {
      const isMember =
        p.lead_user_id === profile.id || p.members?.some((m) => m.user_id === profile.id);
      if (!isMember) return false;
    }
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      (p.client?.business_name ?? '').toLowerCase().includes(q)
    );
  });

  const filteredTasks = tasks.filter((t) => {
    if (onlyMine && profile && t.assigned_to !== profile.id) return false;
    if (projectFilter && t.project_id !== projectFilter) return false;
    if (!q) return true;
    return (
      t.title.toLowerCase().includes(q) ||
      (t.project?.name ?? '').toLowerCase().includes(q) ||
      (t.client?.business_name ?? '').toLowerCase().includes(q)
    );
  });

  const todayISO = getTodayArgentinaISO();

  return (
    <div className="acj-page">
      <div className="acj-page-header">
        <div>
          <h1 className="acj-page-title">Proyectos y tareas</h1>
          <p className="acj-page-subtitle">
            Organización de trabajos técnicos, asignaciones y avance
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {isManager && (
            <>
              <button
                type="button"
                className="acj-btn acj-btn-secondary"
                onClick={() => {
                  setFormError(null);
                  setTaskForm({
                    project_id: projects[0]?.id || '',
                    title: '',
                    description: '',
                    assigned_to: '',
                    start_date: todayISO,
                    due_date: '',
                    priority: 'normal',
                    status: 'pending',
                  });
                  setTaskModalOpen(true);
                }}
                disabled={projects.length === 0}
              >
                <Plus size={16} /> Nueva tarea
              </button>
              <button
                type="button"
                className="acj-btn acj-btn-primary"
                onClick={() => {
                  setFormError(null);
                  setProjForm({
                    name: '',
                    description: '',
                    client_id: clients[0]?.id || '',
                    location_text: '',
                    lead_user_id: profile?.id || '',
                    member_ids: [],
                    start_date: todayISO,
                    estimated_end_date: '',
                    priority: 'normal',
                    status: 'pending',
                    notes: '',
                  });
                  setProjModalOpen(true);
                }}
              >
                <Plus size={16} /> Nuevo proyecto
              </button>
            </>
          )}
        </div>
      </div>

      {/* Selector de 3 visualizaciones + filtros */}
      <div className={`acj-card acj-card-padded ${styles.toolbar}`}>
        <div className={styles.viewTabs}>
          <button
            type="button"
            className={`${styles.viewTab} ${view === 'projects' ? styles.viewTabActive : ''}`}
            onClick={() => handleSwitchView('projects')}
          >
            <Briefcase size={15} /> Vista general
          </button>
          <button
            type="button"
            className={`${styles.viewTab} ${view === 'kanban' ? styles.viewTabActive : ''}`}
            onClick={() => handleSwitchView('kanban')}
          >
            <Kanban size={15} /> Tablero Kanban
          </button>
          <button
            type="button"
            className={`${styles.viewTab} ${view === 'tasks' ? styles.viewTabActive : ''}`}
            onClick={() => handleSwitchView('tasks')}
          >
            <ListTodo size={15} /> Listado de tareas
          </button>
        </div>

        <div className={styles.filters}>
          <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--acj-graphite-muted)',
              }}
            />
            <input
              type="search"
              className="acj-input"
              style={{ paddingLeft: 32 }}
              placeholder="Buscar proyecto, tarea o cliente..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {view !== 'projects' && (
            <select
              className="acj-select"
              style={{ width: 'auto', minWidth: 180 }}
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
            >
              <option value="">Todos los proyectos</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={onlyMine}
              onChange={(e) => setOnlyMine(e.target.checked)}
            />
            Mis asignaciones
          </label>
        </div>
      </div>

      {error && <div className="acj-alert acj-alert-error">{error}</div>}

      {loading ? (
        <LoadingSpinner label="Cargando proyectos y tareas..." />
      ) : view === 'projects' ? (
        filteredProjects.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title="No hay proyectos para mostrar"
            description="Creá un proyecto para organizar las tareas técnicas, responsables y documentación del cliente."
            actionLabel={isManager ? 'Crear proyecto' : undefined}
            onAction={isManager ? () => setProjModalOpen(true) : undefined}
          />
        ) : (
          <div className={styles.projectGrid}>
            {filteredProjects.map((proj) => {
              const progress = calculateProjectProgress(proj.tasks);
              const totalTasks = proj.tasks?.filter((t) => t.status !== 'cancelled').length ?? 0;
              return (
                <div key={proj.id} className={`acj-card ${styles.projectCard}`}>
                  <div className={styles.projectCardTop}>
                    <div>
                      <Link to={`/proyectos/${proj.id}`} className={styles.projectTitle}>
                        {proj.name}
                      </Link>
                      <div className={styles.projectClient}>{proj.client?.business_name ?? '—'}</div>
                    </div>
                    <PriorityBadge priority={proj.priority} />
                  </div>

                  {proj.description && <p className={styles.projectDesc}>{proj.description}</p>}

                  <div className={styles.progressRow}>
                    <div className={styles.progressTrack}>
                      <div className={styles.progressFill} style={{ width: `${progress}%` }} />
                    </div>
                    <span className={styles.progressPct}>{progress}%</span>
                  </div>

                  <div className={styles.projectMeta}>
                    <span>Tareas: {totalTasks}</span>
                    <span>Resp.: {proj.lead_user?.full_name ?? 'Sin asignar'}</span>
                  </div>
                  <div className={styles.projectMeta}>
                    <span>Inicio: {formatDateAR(proj.start_date)}</span>
                    <span>Fin est.: {formatDateAR(proj.estimated_end_date)}</span>
                  </div>

                  <div className={styles.projectFooter}>
                    {isManager ? (
                      <select
                        className="acj-select"
                        style={{ padding: '5px 8px', fontSize: 12.5, width: 'auto' }}
                        value={proj.status}
                        onChange={(e) =>
                          handleQuickProjectStatus(proj, e.target.value as ProjectStatus)
                        }
                      >
                        {(Object.keys(PROJECT_STATUS_LABELS) as ProjectStatus[]).map((st) => (
                          <option key={st} value={st}>
                            {PROJECT_STATUS_LABELS[st]}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <ProjectStatusBadge status={proj.status} />
                    )}

                    <Link to={`/proyectos/${proj.id}`} className="acj-btn acj-btn-secondary acj-btn-sm">
                      Abrir proyecto
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : view === 'kanban' ? (
        <div className={styles.kanbanBoard}>
          {KANBAN_COLUMNS.map((colStatus) => {
            const colTasks = filteredTasks.filter((t) => t.status === colStatus);
            return (
              <div key={colStatus} className={`acj-card ${styles.kanbanCol}`}>
                <div className={styles.kanbanHeader}>
                  <span>{TASK_STATUS_LABELS[colStatus]}</span>
                  <span className="acj-badge acj-badge-neutral">{colTasks.length}</span>
                </div>
                <div className={styles.kanbanList}>
                  {colTasks.length === 0 ? (
                    <div className={styles.kanbanEmpty}>Sin tareas</div>
                  ) : (
                    colTasks.map((t) => {
                      const overdue = Boolean(
                        t.due_date &&
                          t.due_date < todayISO &&
                          t.status !== 'completed' &&
                          t.status !== 'cancelled'
                      );
                      return (
                        <div key={t.id} className={styles.kanbanCard}>
                          <button
                            type="button"
                            className={styles.kanbanCardBtn}
                            onClick={() => setSelectedTask(t)}
                          >
                            <div className={styles.kanbanCardTitle}>{t.title}</div>
                            <div className={styles.kanbanCardMeta}>
                              {t.project?.name} · {t.assignee?.full_name ?? 'Sin asignar'}
                            </div>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                              <PriorityBadge priority={t.priority} />
                              {t.has_difficulty && (
                                <span className="acj-badge acj-badge-danger">
                                  <AlertTriangle size={11} /> Dificultad
                                </span>
                              )}
                              {t.due_date && (
                                <span
                                  style={{
                                    fontSize: 11,
                                    color: overdue ? 'var(--acj-danger)' : 'var(--acj-graphite-muted)',
                                    fontWeight: overdue ? 700 : 400,
                                  }}
                                >
                                  Vence {formatDateAR(t.due_date)}
                                </span>
                              )}
                            </div>
                          </button>
                          {(isManager || t.assigned_to === profile?.id) && (
                            <select
                              className="acj-select"
                              style={{ marginTop: 8, padding: '4px 8px', fontSize: 12 }}
                              value={t.status}
                              onChange={(e) =>
                                handleQuickTaskStatus(t, e.target.value as TaskStatus)
                              }
                            >
                              {KANBAN_COLUMNS.map((st) => (
                                <option key={st} value={st}>
                                  {TASK_STATUS_LABELS[st]}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No hay tareas registradas"
          description="Las tareas permiten asignar responsables, fechas de vencimiento y adjuntar fotografías de avance."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filteredTasks.map((t) => {
            const overdue = Boolean(
              t.due_date &&
                t.due_date < todayISO &&
                t.status !== 'completed' &&
                t.status !== 'cancelled'
            );
            return (
              <div
                key={t.id}
                className="acj-card"
                style={{
                  padding: 14,
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div style={{ minWidth: 220, flex: 1 }}>
                  <button
                    type="button"
                    style={{
                      border: 'none',
                      background: 'transparent',
                      padding: 0,
                      fontWeight: 700,
                      fontSize: 14.5,
                      color: 'var(--acj-primary)',
                      textAlign: 'left',
                    }}
                    onClick={() => setSelectedTask(t)}
                  >
                    {t.title}
                  </button>
                  <div style={{ fontSize: 12.5, color: 'var(--acj-graphite-muted)', marginTop: 2 }}>
                    {t.project?.name} · {t.client?.business_name} · Resp.:{' '}
                    {t.assignee?.full_name ?? 'Sin asignar'}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  {t.has_difficulty && (
                    <span className="acj-badge acj-badge-danger">
                      <AlertTriangle size={12} /> Dificultad
                    </span>
                  )}
                  <PriorityBadge priority={t.priority} />
                  {t.due_date && (
                    <span
                      style={{
                        fontSize: 12,
                        color: overdue ? 'var(--acj-danger)' : 'var(--acj-graphite-muted)',
                        fontWeight: overdue ? 700 : 400,
                      }}
                    >
                      Vence: {formatDateAR(t.due_date)}
                    </span>
                  )}
                  {isManager || t.assigned_to === profile?.id ? (
                    <select
                      className="acj-select"
                      style={{ width: 'auto', padding: '5px 8px', fontSize: 12.5 }}
                      value={t.status}
                      onChange={(e) => handleQuickTaskStatus(t, e.target.value as TaskStatus)}
                    >
                      {KANBAN_COLUMNS.map((st) => (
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
            );
          })}
        </div>
      )}

      {/* Modal Nuevo Proyecto */}
      <Modal
        open={projModalOpen}
        title="Nuevo proyecto"
        onClose={() => setProjModalOpen(false)}
        maxWidth={700}
        footer={
          <>
            <button type="button" className="acj-btn acj-btn-secondary" onClick={() => setProjModalOpen(false)}>
              Cancelar
            </button>
            <button type="submit" form="new-project-form" className="acj-btn acj-btn-primary" disabled={saving}>
              {saving ? 'Guardando...' : 'Crear proyecto'}
            </button>
          </>
        }
      >
        <form id="new-project-form" onSubmit={handleCreateProject} className="acj-form-grid">
          {formError && <div className="acj-alert acj-alert-error acj-form-full">{formError}</div>}
          <div className="acj-field acj-form-full">
            <label className="acj-label">Nombre del proyecto *</label>
            <input
              type="text"
              className="acj-input"
              value={projForm.name}
              onChange={(e) => setProjForm({ ...projForm, name: e.target.value })}
              required
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Cliente *</label>
            <select
              className="acj-select"
              value={projForm.client_id}
              onChange={(e) => setProjForm({ ...projForm, client_id: e.target.value })}
              required
            >
              <option value="">Seleccionar cliente...</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.business_name}
                </option>
              ))}
            </select>
          </div>
          <div className="acj-field">
            <label className="acj-label">Ubicación / Sede</label>
            <input
              type="text"
              className="acj-input"
              value={projForm.location_text}
              onChange={(e) => setProjForm({ ...projForm, location_text: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Responsable principal</label>
            <select
              className="acj-select"
              value={projForm.lead_user_id}
              onChange={(e) => setProjForm({ ...projForm, lead_user_id: e.target.value })}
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
              value={projForm.priority}
              onChange={(e) => setProjForm({ ...projForm, priority: e.target.value as PriorityLevel })}
            >
              {(Object.keys(PRIORITY_LABELS) as PriorityLevel[]).map((pr) => (
                <option key={pr} value={pr}>
                  {PRIORITY_LABELS[pr]}
                </option>
              ))}
            </select>
          </div>
          <div className="acj-field">
            <label className="acj-label">Fecha de inicio</label>
            <input
              type="date"
              className="acj-input"
              value={projForm.start_date}
              onChange={(e) => setProjForm({ ...projForm, start_date: e.target.value })}
            />
          </div>
          <div className="acj-field">
            <label className="acj-label">Finalización prevista</label>
            <input
              type="date"
              className="acj-input"
              value={projForm.estimated_end_date}
              onChange={(e) => setProjForm({ ...projForm, estimated_end_date: e.target.value })}
            />
          </div>
          <div className="acj-field acj-form-full">
            <label className="acj-label">Integrantes asignados</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {team.map((m) => {
                const checked = projForm.member_ids.includes(m.id);
                return (
                  <label
                    key={m.id}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '5px 10px',
                      borderRadius: 6,
                      border: `1px solid ${checked ? 'var(--acj-primary)' : 'var(--acj-border)'}`,
                      background: checked ? 'var(--acj-primary-soft)' : 'var(--acj-white)',
                      fontSize: 12.5,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setProjForm((prev) => ({
                          ...prev,
                          member_ids: checked
                            ? prev.member_ids.filter((id) => id !== m.id)
                            : [...prev.member_ids, m.id],
                        }))
                      }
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
              value={projForm.description}
              onChange={(e) => setProjForm({ ...projForm, description: e.target.value })}
            />
          </div>
        </form>
      </Modal>

      {/* Modal Nueva Tarea */}
      <Modal
        open={taskModalOpen}
        title="Nueva tarea"
        onClose={() => setTaskModalOpen(false)}
        footer={
          <>
            <button type="button" className="acj-btn acj-btn-secondary" onClick={() => setTaskModalOpen(false)}>
              Cancelar
            </button>
            <button type="submit" form="new-task-form" className="acj-btn acj-btn-primary" disabled={saving}>
              {saving ? 'Guardando...' : 'Crear tarea'}
            </button>
          </>
        }
      >
        <form id="new-task-form" onSubmit={handleCreateTask} className="acj-form-grid">
          {formError && <div className="acj-alert acj-alert-error acj-form-full">{formError}</div>}
          <div className="acj-field acj-form-full">
            <label className="acj-label">Proyecto *</label>
            <select
              className="acj-select"
              value={taskForm.project_id}
              onChange={(e) => setTaskForm({ ...taskForm, project_id: e.target.value })}
              required
            >
              <option value="">Seleccionar proyecto...</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.client?.business_name})
                </option>
              ))}
            </select>
          </div>
          <div className="acj-field acj-form-full">
            <label className="acj-label">Título de la tarea *</label>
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
            <label className="acj-label">Fecha de inicio</label>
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

      <TaskDetailModal
        task={selectedTask}
        onClose={() => setSelectedTask(null)}
        onUpdated={loadData}
      />
    </div>
  );
};
