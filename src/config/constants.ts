import type {
  DocumentStatus,
  DocumentType,
  EventStatus,
  EventType,
  PriorityLevel,
  ProjectStatus,
  TaskStatus,
  UserRole,
} from '@/types/database';

export const APP_TIMEZONE =
  import.meta.env.VITE_APP_TIMEZONE || 'America/Argentina/Buenos_Aires';

export const PUBLIC_SHARE_BASE_URL = (
  import.meta.env.VITE_PUBLIC_SHARE_URL || 'https://plataformaacj.vercel.app'
).replace(/\/+$/, '');

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrador',
  coordinator: 'Coordinador',
  technician: 'Técnico',
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  pending: 'Pendiente',
  preparing: 'En preparación',
  in_progress: 'En ejecución',
  in_review: 'En revisión',
  completed: 'Finalizado',
  suspended: 'Suspendido',
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  pending: 'Pendiente',
  in_progress: 'En curso',
  in_review: 'En revisión',
  completed: 'Completada',
  cancelled: 'Cancelada',
};

export const PRIORITY_LABELS: Record<PriorityLevel, string> = {
  low: 'Baja',
  normal: 'Normal',
  high: 'Alta',
  urgent: 'Urgente',
};

export const EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  scheduled: 'Programado',
  rescheduled: 'Reprogramado',
  in_progress: 'En curso',
  completed: 'Finalizado',
  cancelled: 'Cancelado',
};

export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  visit: 'Visita técnica',
  maintenance: 'Mantenimiento',
  installation: 'Instalación',
  inspection: 'Inspección',
  meeting: 'Reunión',
  other: 'Otra actividad',
};

export const EVENT_TYPE_COLORS: Record<EventType, { bg: string; text: string; border: string }> = {
  visit: { bg: '#EAF0F7', text: '#294E79', border: '#294E79' },
  maintenance: { bg: '#ECF1EF', text: '#4B6359', border: '#657B72' },
  installation: { bg: '#FAF3EA', text: '#8F6229', border: '#D5A66D' },
  inspection: { bg: '#EEF2F6', text: '#354052', border: '#5C687A' },
  meeting: { bg: '#F2EFF7', text: '#4F3E73', border: '#7562A3' },
  other: { bg: '#E9EEF4', text: '#354052', border: '#8C9AAF' },
};

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  proposed_work: 'Trabajo propuesto',
  quote: 'Presupuesto',
  work_report: 'Reporte de trabajo',
  instruction: 'Instructivo',
};

export const DOCUMENT_STATUS_LABELS: Record<DocumentStatus, string> = {
  draft: 'Borrador',
  issued: 'Emitido',
  sent: 'Enviado',
  approved: 'Aprobado',
  rejected: 'Rechazado',
  expired: 'Vencido',
};

export const ARGENTINA_PROVINCES = [
  'Buenos Aires',
  'Ciudad Autónoma de Buenos Aires',
  'Catamarca',
  'Chaco',
  'Chubut',
  'Córdoba',
  'Corrientes',
  'Entre Ríos',
  'Formosa',
  'Jujuy',
  'La Pampa',
  'La Rioja',
  'Mendoza',
  'Misiones',
  'Neuquén',
  'Río Negro',
  'Salta',
  'San Juan',
  'San Luis',
  'Santa Cruz',
  'Santa Fe',
  'Santiago del Estero',
  'Tierra del Fuego',
  'Tucumán',
];

export const FONT_OPTIONS = [
  { value: 'Inter', label: 'Inter (Corporativa moderna)' },
  { value: 'IBM Plex Sans', label: 'IBM Plex Sans (Técnica)' },
  { value: 'Source Serif 4', label: 'Source Serif 4 (Editorial formal)' },
];
