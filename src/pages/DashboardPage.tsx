import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  Building2,
  CalendarDays,
  CheckSquare,
  Clock,
  FileText,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import type { ActivityLog, CalendarEvent, Project, Task } from '@/types/database';
import { calculateProjectProgress, fetchProjects, fetchTasks } from '@/services/projectsService';
import { fetchCalendarEvents } from '@/services/agendaService';
import { fetchRecentActivity } from '@/services/activityService';
import { addDaysISO, formatDateAR, formatDateTimeAR, formatTimeShort, getTodayArgentinaISO } from '@/utils/date';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import {
  EventStatusBadge,
  ProjectStatusBadge,
  TaskStatusBadge,
} from '@/components/ui/StatusBadge';
import styles from './DashboardPage.module.css';

export const DashboardPage: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [clientCount, setClientCount] = useState(0);
  const [recentDocsCount, setRecentDocsCount] = useState(0);
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [activities, setActivities] = useState<ActivityLog[]>([]);

  const todayISO = getTodayArgentinaISO();
  const soonISO = addDaysISO(todayISO, 3);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const thirtyDaysAgo = addDaysISO(todayISO, -30);
        const [clientsRes, docsRes, projData, taskData, eventData, actData] = await Promise.all([
          supabase.from('clients').select('*', { count: 'exact', head: true }),
          supabase
            .from('documents')
            .select('*', { count: 'exact', head: true })
            .gte('doc_date', thirtyDaysAgo),
          fetchProjects(),
          fetchTasks(),
          fetchCalendarEvents({ fromDate: todayISO, toDate: addDaysISO(todayISO, 14) }),
          fetchRecentActivity(10),
        ]);

        if (!active) return;
        setClientCount(clientsRes.count ?? 0);
        setRecentDocsCount(docsRes.count ?? 0);
        setProjects(projData);
        setTasks(taskData);
        setEvents(eventData);
        setActivities(actData);
      } catch (err) {
        if (active) setError((err as Error).message);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [todayISO]);

  if (loading) return <LoadingSpinner label="Cargando resumen operativo..." />;

  const activeProjects = projects.filter(
    (p) => p.status !== 'completed' && p.status !== 'suspended'
  );
  const openTasks = tasks.filter(
    (t) => t.status === 'pending' || t.status === 'in_progress' || t.status === 'in_review'
  );
  const overdueTasks = openTasks.filter((t) => t.due_date && t.due_date < todayISO);
  const dueSoonTasks = openTasks.filter(
    (t) => t.due_date && t.due_date >= todayISO && t.due_date <= soonISO
  );
  const activeEventStatuses = new Set(['scheduled', 'rescheduled', 'in_progress']);
  const todayEvents = events.filter(
    (e) => e.event_date === todayISO && activeEventStatuses.has(e.status)
  );
  const upcomingEvents = events
    .filter((e) => activeEventStatuses.has(e.status))
    .slice(0, 6);

  return (
    <div className="acj-page">
      <div className="acj-page-header">
        <div>
          <h1 className="acj-page-title">Panel general</h1>
          <p className="acj-page-subtitle">
            Resumen operativo en tiempo real · {formatDateAR(todayISO)}
          </p>
        </div>
      </div>

      {error && <div className="acj-alert acj-alert-error">{error}</div>}

      {/* Tarjetas de resumen */}
      <div className={styles.kpiGrid}>
        <Link to="/clientes" className={`acj-card ${styles.kpiCard}`}>
          <div className={styles.kpiIcon} style={{ background: 'var(--acj-primary-soft)', color: 'var(--acj-primary)' }}>
            <Building2 size={20} />
          </div>
          <div>
            <div className={styles.kpiValue}>{clientCount}</div>
            <div className={styles.kpiLabel}>Clientes registrados</div>
          </div>
        </Link>

        <Link to="/proyectos" className={`acj-card ${styles.kpiCard}`}>
          <div className={styles.kpiIcon} style={{ background: 'var(--acj-sage-soft)', color: 'var(--acj-sage)' }}>
            <Briefcase size={20} />
          </div>
          <div>
            <div className={styles.kpiValue}>{activeProjects.length}</div>
            <div className={styles.kpiLabel}>Proyectos activos</div>
          </div>
        </Link>

        <Link to="/proyectos?vista=tareas" className={`acj-card ${styles.kpiCard}`}>
          <div className={styles.kpiIcon} style={{ background: 'var(--acj-sand-soft)', color: 'var(--acj-warning)' }}>
            <CheckSquare size={20} />
          </div>
          <div>
            <div className={styles.kpiValue}>{openTasks.length}</div>
            <div className={styles.kpiLabel}>Tareas pendientes</div>
          </div>
        </Link>

        <Link to="/proyectos?vista=tareas" className={`acj-card ${styles.kpiCard}`}>
          <div className={styles.kpiIcon} style={{ background: 'var(--acj-danger-bg)', color: 'var(--acj-danger)' }}>
            <AlertTriangle size={20} />
          </div>
          <div>
            <div className={styles.kpiValue}>{overdueTasks.length}</div>
            <div className={styles.kpiLabel}>Tareas vencidas</div>
          </div>
        </Link>

        <Link to="/agenda" className={`acj-card ${styles.kpiCard}`}>
          <div className={styles.kpiIcon} style={{ background: 'var(--acj-info-bg)', color: 'var(--acj-primary)' }}>
            <CalendarDays size={20} />
          </div>
          <div>
            <div className={styles.kpiValue}>{todayEvents.length}</div>
            <div className={styles.kpiLabel}>Actividades del día</div>
          </div>
        </Link>

        <Link to="/documentacion" className={`acj-card ${styles.kpiCard}`}>
          <div className={styles.kpiIcon} style={{ background: 'var(--acj-light-gray)', color: 'var(--acj-graphite)' }}>
            <FileText size={20} />
          </div>
          <div>
            <div className={styles.kpiValue}>{recentDocsCount}</div>
            <div className={styles.kpiLabel}>Documentos recientes (30d)</div>
          </div>
        </Link>
      </div>

      {/* Secciones principales */}
      <div className={styles.mainGrid}>
        {/* Próximas actividades */}
        <section className="acj-card acj-card-padded">
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Próximas actividades</h2>
            <Link to="/agenda" className={styles.sectionLink}>
              Ver agenda <ArrowRight size={14} />
            </Link>
          </div>
          {upcomingEvents.length === 0 ? (
            <p className={styles.emptyNote}>No hay eventos programados para los próximos 14 días.</p>
          ) : (
            <div className={styles.listStack}>
              {upcomingEvents.map((ev) => (
                <div key={ev.id} className={styles.listItem}>
                  <div className={styles.itemMain}>
                    <div className={styles.itemTitle}>{ev.title}</div>
                    <div className={styles.itemMeta}>
                      <span>{formatDateAR(ev.event_date)}</span>
                      <span>·</span>
                      <span>
                        {formatTimeShort(ev.start_time)} – {formatTimeShort(ev.end_time)}
                      </span>
                      {ev.client && (
                        <>
                          <span>·</span>
                          <span>{ev.client.business_name}</span>
                        </>
                      )}
                    </div>
                    {ev.description && <div className={styles.itemDesc}>{ev.description}</div>}
                    <div className={styles.itemMeta}>
                      Responsable: {ev.responsible_user?.full_name ?? '—'}
                    </div>
                  </div>
                  <EventStatusBadge status={ev.status} />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Tareas pendientes / vencidas / próximas */}
        <section className="acj-card acj-card-padded">
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Tareas pendientes y alertas</h2>
            <Link to="/proyectos?vista=tareas" className={styles.sectionLink}>
              Ver tareas <ArrowRight size={14} />
            </Link>
          </div>
          {openTasks.length === 0 ? (
            <p className={styles.emptyNote}>No hay tareas abiertas en este momento.</p>
          ) : (
            <>
              <div className={styles.taskCounters}>
                <span className="acj-badge acj-badge-neutral">
                  Pendientes: {openTasks.filter((t) => t.status === 'pending').length}
                </span>
                <span className="acj-badge acj-badge-primary">
                  En curso: {openTasks.filter((t) => t.status === 'in_progress').length}
                </span>
                <span className="acj-badge acj-badge-warning">
                  Próximas a vencer: {dueSoonTasks.length}
                </span>
                <span className="acj-badge acj-badge-danger">
                  Vencidas: {overdueTasks.length}
                </span>
              </div>
              <div className={styles.listStack}>
                {openTasks.slice(0, 6).map((t) => {
                  const isOverdue = Boolean(t.due_date && t.due_date < todayISO);
                  return (
                    <div key={t.id} className={styles.listItem}>
                      <div className={styles.itemMain}>
                        <div className={styles.itemTitle}>{t.title}</div>
                        <div className={styles.itemMeta}>
                          <span>{t.project?.name ?? 'Proyecto'}</span>
                          <span>·</span>
                          <span>{t.assignee?.full_name ?? 'Sin asignar'}</span>
                          {t.due_date && (
                            <>
                              <span>·</span>
                              <span style={{ color: isOverdue ? 'var(--acj-danger)' : undefined, fontWeight: isOverdue ? 600 : undefined }}>
                                Vence: {formatDateAR(t.due_date)}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      <TaskStatusBadge status={t.status} />
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* Proyectos activos */}
        <section className="acj-card acj-card-padded">
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Proyectos activos</h2>
            <Link to="/proyectos" className={styles.sectionLink}>
              Ver proyectos <ArrowRight size={14} />
            </Link>
          </div>
          {activeProjects.length === 0 ? (
            <p className={styles.emptyNote}>No hay proyectos activos registrados.</p>
          ) : (
            <div className={styles.listStack}>
              {activeProjects.slice(0, 5).map((p) => {
                const progress = calculateProjectProgress(p.tasks);
                return (
                  <Link
                    key={p.id}
                    to={`/proyectos/${p.id}`}
                    className={styles.projectRow}
                  >
                    <div className={styles.projectTop}>
                      <div>
                        <div className={styles.itemTitle}>{p.name}</div>
                        <div className={styles.itemMeta}>
                          <span>{p.client?.business_name ?? '—'}</span>
                          <span>·</span>
                          <span>Resp.: {p.lead_user?.full_name ?? 'Sin asignar'}</span>
                        </div>
                      </div>
                      <ProjectStatusBadge status={p.status} />
                    </div>
                    <div className={styles.progressRow}>
                      <div className={styles.progressTrack}>
                        <div className={styles.progressFill} style={{ width: `${progress}%` }} />
                      </div>
                      <span className={styles.progressText}>{progress}%</span>
                    </div>
                    <div className={styles.itemMeta}>
                      <span>Inicio: {formatDateAR(p.start_date)}</span>
                      <span>·</span>
                      <span>Fin previsto: {formatDateAR(p.estimated_end_date)}</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Actividad reciente */}
        <section className="acj-card acj-card-padded">
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Actividad reciente</h2>
          </div>
          {activities.length === 0 ? (
            <p className={styles.emptyNote}>Todavía no se registraron movimientos.</p>
          ) : (
            <div className={styles.listStack}>
              {activities.map((act) => (
                <div key={act.id} className={styles.activityItem}>
                  <Clock size={14} style={{ color: 'var(--acj-graphite-muted)', marginTop: 3, flexShrink: 0 }} />
                  <div className={styles.itemMain}>
                    <div style={{ fontSize: 13, color: 'var(--acj-graphite)' }}>
                      <strong>{act.actor?.full_name ?? 'Sistema'}</strong> {act.summary}
                    </div>
                    <div className={styles.itemMeta}>{formatDateTimeAR(act.created_at)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
