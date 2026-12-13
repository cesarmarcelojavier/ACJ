import React from 'react';
import type {
  DocumentStatus,
  EventStatus,
  PriorityLevel,
  ProjectStatus,
  TaskStatus,
} from '@/types/database';
import {
  DOCUMENT_STATUS_LABELS,
  EVENT_STATUS_LABELS,
  PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
  TASK_STATUS_LABELS,
} from '@/config/constants';

export const ProjectStatusBadge: React.FC<{ status: ProjectStatus }> = ({ status }) => {
  const map: Record<ProjectStatus, string> = {
    pending: 'acj-badge-neutral',
    preparing: 'acj-badge-sand',
    in_progress: 'acj-badge-primary',
    in_review: 'acj-badge-warning',
    completed: 'acj-badge-success',
    suspended: 'acj-badge-danger',
  };
  return <span className={`acj-badge ${map[status]}`}>{PROJECT_STATUS_LABELS[status]}</span>;
};

export const TaskStatusBadge: React.FC<{ status: TaskStatus }> = ({ status }) => {
  const map: Record<TaskStatus, string> = {
    pending: 'acj-badge-neutral',
    in_progress: 'acj-badge-primary',
    in_review: 'acj-badge-warning',
    completed: 'acj-badge-success',
    cancelled: 'acj-badge-danger',
  };
  return <span className={`acj-badge ${map[status]}`}>{TASK_STATUS_LABELS[status]}</span>;
};

export const PriorityBadge: React.FC<{ priority: PriorityLevel }> = ({ priority }) => {
  const map: Record<PriorityLevel, string> = {
    low: 'acj-badge-neutral',
    normal: 'acj-badge-sage',
    high: 'acj-badge-warning',
    urgent: 'acj-badge-danger',
  };
  return <span className={`acj-badge ${map[priority]}`}>{PRIORITY_LABELS[priority]}</span>;
};

export const EventStatusBadge: React.FC<{ status: EventStatus }> = ({ status }) => {
  const map: Record<EventStatus, string> = {
    scheduled: 'acj-badge-primary',
    rescheduled: 'acj-badge-sand',
    in_progress: 'acj-badge-warning',
    completed: 'acj-badge-success',
    cancelled: 'acj-badge-danger',
  };
  return <span className={`acj-badge ${map[status]}`}>{EVENT_STATUS_LABELS[status]}</span>;
};

export const EventPaymentBadge: React.FC<{
  status: EventStatus;
  paymentStatus?: 'pending' | 'paid';
  overdueDays?: number;
}> = ({ status, paymentStatus = 'pending', overdueDays = 0 }) => {
  if (status !== 'completed') return null;
  if (paymentStatus === 'paid') {
    return <span className="acj-badge acj-badge-success">Pagado</span>;
  }
  return (
    <span className={`acj-badge ${overdueDays > 0 ? 'acj-badge-danger' : 'acj-badge-warning'}`}>
      {overdueDays > 0
        ? `Sin cobrar · ${overdueDays} día${overdueDays === 1 ? '' : 's'} de atraso`
        : 'Pendiente de cobro'}
    </span>
  );
};

export const DocumentStatusBadge: React.FC<{ status: DocumentStatus }> = ({ status }) => {
  const map: Record<DocumentStatus, string> = {
    draft: 'acj-badge-neutral',
    issued: 'acj-badge-primary',
    sent: 'acj-badge-sand',
    approved: 'acj-badge-success',
    rejected: 'acj-badge-danger',
    expired: 'acj-badge-warning',
  };
  return <span className={`acj-badge ${map[status]}`}>{DOCUMENT_STATUS_LABELS[status]}</span>;
};
