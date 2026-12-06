import { supabase } from '@/integrations/supabase/client';
import type {
  Project,
  ProjectFile,
  Task,
  TaskComment,
  TaskFile,
  TaskStatus,
} from '@/types/database';
import { PROJECT_STATUS_LABELS, TASK_STATUS_LABELS } from '@/config/constants';
import { logActivity } from './activityService';
import { createNotification } from './notificationsService';
import { deletePrivateFile, uploadPrivateFile } from './storageService';

export async function fetchProjects(): Promise<Project[]> {
  const { data, error } = await supabase
    .from('projects')
    .select(
      `*,
      client:clients!projects_client_id_fkey(id, business_name),
      lead_user:profiles!projects_lead_user_id_fkey(id, full_name, role),
      members:project_members(user_id, profile:profiles!project_members_user_id_fkey(id, full_name, role)),
      tasks(id, status)`
    )
    .order('updated_at', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as Project[];
}

export async function fetchProjectById(id: string): Promise<Project | null> {
  const { data, error } = await supabase
    .from('projects')
    .select(
      `*,
      client:clients!projects_client_id_fkey(id, business_name),
      lead_user:profiles!projects_lead_user_id_fkey(id, full_name, role),
      members:project_members(user_id, profile:profiles!project_members_user_id_fkey(id, full_name, role)),
      tasks(id, status)`
    )
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data as Project | null;
}

export async function createProject(
  payload: {
    name: string;
    description?: string | null;
    client_id: string;
    location_id?: string | null;
    location_text?: string | null;
    lead_user_id?: string | null;
    source_quote_id?: string | null;
    start_date?: string | null;
    estimated_end_date?: string | null;
    priority: Project['priority'];
    status: Project['status'];
    notes?: string | null;
  },
  memberIds: string[],
  actorId: string
): Promise<Project> {
  const { data, error } = await supabase.from('projects').insert(payload).select('*').single();
  if (error) throw new Error(error.message);
  const project = data as Project;

  const uniqueMembers = Array.from(new Set(memberIds.filter(Boolean)));
  if (uniqueMembers.length > 0) {
    await supabase.from('project_members').insert(
      uniqueMembers.map((uid) => ({
        project_id: project.id,
        user_id: uid,
        created_by: actorId,
      }))
    );

    for (const uid of uniqueMembers) {
      if (uid !== actorId) {
        await createNotification({
          recipient_id: uid,
          type: 'project_created',
          title: 'Nuevo proyecto asignado',
          description: `Fuiste asignado al proyecto "${project.name}".`,
          entity_type: 'project',
          entity_id: project.id,
        });
      }
    }
  }

  if (project.lead_user_id && project.lead_user_id !== actorId && !uniqueMembers.includes(project.lead_user_id)) {
    await createNotification({
      recipient_id: project.lead_user_id,
      type: 'project_created',
      title: 'Responsable de nuevo proyecto',
      description: `Sos responsable del proyecto "${project.name}".`,
      entity_type: 'project',
      entity_id: project.id,
    });
  }

  await logActivity({
    actorId,
    action: 'project_created',
    entityType: 'project',
    entityId: project.id,
    clientId: project.client_id,
    projectId: project.id,
    summary: `Creó el proyecto "${project.name}"`,
  });

  return project;
}

export async function updateProject(
  id: string,
  updates: Partial<Project>,
  memberIds: string[] | null,
  actorId: string
): Promise<void> {
  const { data, error } = await supabase
    .from('projects')
    .update(updates)
    .eq('id', id)
    .select('id, name, client_id, status')
    .single();

  if (error) throw new Error(error.message);

  if (memberIds !== null) {
    await supabase.from('project_members').delete().eq('project_id', id);
    const uniqueMembers = Array.from(new Set(memberIds.filter(Boolean)));
    if (uniqueMembers.length > 0) {
      await supabase.from('project_members').insert(
        uniqueMembers.map((uid) => ({
          project_id: id,
          user_id: uid,
          created_by: actorId,
        }))
      );
    }
  }

  const statusText = updates.status
    ? ` (${PROJECT_STATUS_LABELS[updates.status] ?? updates.status})`
    : '';

  await logActivity({
    actorId,
    action: 'project_updated',
    entityType: 'project',
    entityId: id,
    clientId: data.client_id,
    projectId: id,
    summary: `Actualizó el proyecto "${data.name}"${statusText}`,
  });
}

export async function deleteProject(id: string, name: string, actorId: string): Promise<void> {
  const { error } = await supabase.from('projects').delete().eq('id', id);
  if (error) throw new Error(error.message);
  await logActivity({
    actorId,
    action: 'project_deleted',
    entityType: 'project',
    entityId: id,
    summary: `Eliminó el proyecto "${name}"`,
  });
}

export async function fetchProjectFiles(projectId: string): Promise<ProjectFile[]> {
  const { data, error } = await supabase
    .from('project_files')
    .select('*')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as ProjectFile[];
}

export async function uploadProjectFile(
  projectId: string,
  file: File,
  actorId: string
): Promise<ProjectFile> {
  const storagePath = await uploadPrivateFile('project-files', projectId, file);
  const { data, error } = await supabase
    .from('project_files')
    .insert({
      project_id: projectId,
      file_name: file.name,
      storage_path: storagePath,
      mime_type: file.type || null,
      size_bytes: file.size,
      created_by: actorId,
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as ProjectFile;
}

export async function deleteProjectFile(file: ProjectFile): Promise<void> {
  await deletePrivateFile('project-files', file.storage_path);
  const { error } = await supabase.from('project_files').delete().eq('id', file.id);
  if (error) throw new Error(error.message);
}

// ----------------------------------------------------------------------------
// Tasks
// ----------------------------------------------------------------------------
export async function fetchTasks(filters?: { projectId?: string; clientId?: string }): Promise<Task[]> {
  let query = supabase
    .from('tasks')
    .select(
      `*,
      project:projects!tasks_project_id_fkey(id, name),
      client:clients!tasks_client_id_fkey(id, business_name),
      assignee:profiles!tasks_assigned_to_fkey(id, full_name, role)`
    )
    .order('due_date', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: false });

  if (filters?.projectId) {
    query = query.eq('project_id', filters.projectId);
  }
  if (filters?.clientId) {
    query = query.eq('client_id', filters.clientId);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as Task[];
}

export async function createTask(
  payload: {
    project_id: string;
    client_id: string;
    title: string;
    description?: string | null;
    assigned_to?: string | null;
    start_date?: string | null;
    due_date?: string | null;
    priority: Task['priority'];
    status: TaskStatus;
  },
  actorId: string
): Promise<Task> {
  const { data, error } = await supabase.from('tasks').insert(payload).select('*').single();
  if (error) throw new Error(error.message);
  const task = data as Task;

  await logActivity({
    actorId,
    action: 'task_created',
    entityType: 'task',
    entityId: task.id,
    clientId: task.client_id,
    projectId: task.project_id,
    summary: `Creó la tarea "${task.title}"`,
  });

  return task;
}

export async function updateTask(
  id: string,
  updates: Partial<Task>,
  actorId: string
): Promise<Task> {
  const nextUpdates: Partial<Task> = { ...updates };
  if (updates.status === 'completed') {
    nextUpdates.completed_at = new Date().toISOString();
    nextUpdates.completed_by = actorId;
  } else if (updates.status) {
    nextUpdates.completed_at = null;
    nextUpdates.completed_by = null;
  }

  const { data, error } = await supabase
    .from('tasks')
    .update(nextUpdates)
    .eq('id', id)
    .select(
      `*,
      project:projects!tasks_project_id_fkey(id, name),
      client:clients!tasks_client_id_fkey(id, business_name),
      assignee:profiles!tasks_assigned_to_fkey(id, full_name, role)`
    )
    .single();
  if (error) throw new Error(error.message);
  const updated = data as Task;

  const action = updated.status === 'completed' ? 'task_completed' : 'task_updated';
  const suffix = updates.status ? ` (${TASK_STATUS_LABELS[updates.status]})` : '';
  await logActivity({
    actorId,
    action,
    entityType: 'task',
    entityId: updated.id,
    clientId: updated.client_id,
    projectId: updated.project_id,
    summary: `Actualizó la tarea "${updated.title}"${suffix}`,
  });

  return updated;
}

export async function deleteTask(id: string, title: string, actorId: string): Promise<void> {
  const { error } = await supabase.from('tasks').delete().eq('id', id);
  if (error) throw new Error(error.message);
  await logActivity({
    actorId,
    action: 'task_deleted',
    entityType: 'task',
    entityId: id,
    summary: `Eliminó la tarea "${title}"`,
  });
}

export async function fetchTaskComments(taskId: string): Promise<TaskComment[]> {
  const { data, error } = await supabase
    .from('task_comments')
    .select('*, author:profiles!task_comments_created_by_fkey(id, full_name, role)')
    .eq('task_id', taskId)
    .order('created_at', { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as TaskComment[];
}

export async function addTaskComment(
  taskId: string,
  content: string,
  isDifficulty: boolean,
  actorId: string
): Promise<TaskComment> {
  const { data, error } = await supabase
    .from('task_comments')
    .insert({
      task_id: taskId,
      content,
      is_difficulty: isDifficulty,
      created_by: actorId,
    })
    .select('*, author:profiles!task_comments_created_by_fkey(id, full_name, role)')
    .single();

  if (error) throw new Error(error.message);

  if (isDifficulty) {
    await supabase
      .from('tasks')
      .update({ has_difficulty: true, difficulty_notes: content })
      .eq('id', taskId);
  }

  return data as TaskComment;
}

export async function fetchTaskFiles(taskId: string): Promise<TaskFile[]> {
  const { data, error } = await supabase
    .from('task_files')
    .select('*')
    .eq('task_id', taskId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as TaskFile[];
}

export async function uploadTaskFile(
  taskId: string,
  file: File,
  caption: string,
  actorId: string
): Promise<TaskFile> {
  const storagePath = await uploadPrivateFile('task-files', taskId, file);
  const { data, error } = await supabase
    .from('task_files')
    .insert({
      task_id: taskId,
      file_name: file.name,
      storage_path: storagePath,
      mime_type: file.type || null,
      size_bytes: file.size,
      caption: caption.trim() || null,
      created_by: actorId,
    })
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data as TaskFile;
}

export async function deleteTaskFile(file: TaskFile): Promise<void> {
  await deletePrivateFile('task-files', file.storage_path);
  const { error } = await supabase.from('task_files').delete().eq('id', file.id);
  if (error) throw new Error(error.message);
}

export function calculateProjectProgress(tasks: Array<{ status: TaskStatus }> | undefined): number {
  if (!tasks || tasks.length === 0) return 0;
  const activeTasks = tasks.filter((t) => t.status !== 'cancelled');
  if (activeTasks.length === 0) return 0;
  const completed = activeTasks.filter((t) => t.status === 'completed').length;
  return Math.round((completed / activeTasks.length) * 100);
}
