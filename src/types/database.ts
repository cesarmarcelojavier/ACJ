export type UserRole = 'admin' | 'coordinator' | 'technician';
export type ClientStatus = 'active' | 'inactive';
export type ProjectStatus =
  | 'pending'
  | 'preparing'
  | 'in_progress'
  | 'in_review'
  | 'completed'
  | 'suspended';
export type TaskStatus = 'pending' | 'in_progress' | 'in_review' | 'completed' | 'cancelled';
export type PriorityLevel = 'low' | 'normal' | 'high' | 'urgent';
export type EventStatus =
  | 'scheduled'
  | 'rescheduled'
  | 'in_progress'
  | 'completed'
  | 'cancelled';
export type EventPaymentStatus = 'pending' | 'paid';
export type EventType =
  | 'visit'
  | 'maintenance'
  | 'installation'
  | 'inspection'
  | 'meeting'
  | 'other';
export type DocumentType = 'proposed_work' | 'quote' | 'work_report' | 'instruction';
export type DocumentStatus = 'draft' | 'issued' | 'sent' | 'approved' | 'rejected' | 'expired';
export type DiscountType = 'none' | 'percent' | 'fixed';

export interface PermissionsOverride {
  can_create_reports?: boolean;
  can_view_all_clients?: boolean;
  can_view_quotes?: boolean;
}

export interface NotificationPreferences {
  task_assigned: boolean;
  task_due_soon: boolean;
  task_overdue: boolean;
  status_changes: boolean;
  new_comments: boolean;
  project_created: boolean;
  quote_approved: boolean;
  document_generated: boolean;
  upcoming_events: boolean;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  job_title: string | null;
  role: UserRole;
  is_active: boolean;
  avatar_path: string | null;
  permissions_override: PermissionsOverride;
  notification_preferences: NotificationPreferences;
  last_sign_in_at: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
}

export interface CompanySettings {
  id: string;
  company_name: string;
  legal_name: string | null;
  cuit: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  province: string | null;
  website: string | null;
  logo_storage_path: string | null;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  font_family: string;
  pdf_header_text: string | null;
  pdf_footer_text: string | null;
  timezone: string;
  quote_prefix: string;
  proposed_work_prefix: string;
  report_prefix: string;
  instruction_prefix: string;
  default_quote_validity_days: number;
  default_quote_conditions: string | null;
  created_at: string;
  updated_at: string;
}

export interface Client {
  id: string;
  business_name: string;
  cuit: string | null;
  contact_name: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  province: string | null;
  postal_code: string | null;
  notes: string | null;
  status: ClientStatus;
  registered_at: string;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
}

export interface ClientLocation {
  id: string;
  client_id: string;
  label: string;
  address: string;
  city: string | null;
  province: string | null;
  postal_code: string | null;
  contact_name: string | null;
  phone: string | null;
  notes: string | null;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
}

export interface Project {
  id: string;
  name: string;
  description: string | null;
  client_id: string;
  location_id: string | null;
  location_text: string | null;
  lead_user_id: string | null;
  source_quote_id: string | null;
  start_date: string | null;
  estimated_end_date: string | null;
  priority: PriorityLevel;
  status: ProjectStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
  client?: Pick<Client, 'id' | 'business_name'> | null;
  lead_user?: Pick<Profile, 'id' | 'full_name' | 'role'> | null;
  members?: Array<{ user_id: string; profile?: Pick<Profile, 'id' | 'full_name' | 'role'> | null }>;
  tasks?: Array<Pick<Task, 'id' | 'status'>>;
}

export interface ProjectFile {
  id: string;
  project_id: string;
  file_name: string;
  storage_path: string;
  mime_type: string | null;
  size_bytes: number | null;
  created_at: string;
  created_by: string | null;
}

export interface Task {
  id: string;
  project_id: string;
  client_id: string;
  title: string;
  description: string | null;
  assigned_to: string | null;
  start_date: string | null;
  due_date: string | null;
  priority: PriorityLevel;
  status: TaskStatus;
  has_difficulty: boolean;
  difficulty_notes: string | null;
  completed_at: string | null;
  completed_by: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
  project?: Pick<Project, 'id' | 'name'> | null;
  client?: Pick<Client, 'id' | 'business_name'> | null;
  assignee?: Pick<Profile, 'id' | 'full_name' | 'role'> | null;
}

export interface TaskComment {
  id: string;
  task_id: string;
  content: string;
  is_difficulty: boolean;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  author?: Pick<Profile, 'id' | 'full_name' | 'role'> | null;
}

export interface TaskFile {
  id: string;
  task_id: string;
  file_name: string;
  storage_path: string;
  mime_type: string | null;
  size_bytes: number | null;
  caption: string | null;
  created_at: string;
  created_by: string | null;
}

export interface CalendarEvent {
  id: string;
  title: string;
  description: string | null;
  event_date: string;
  start_time: string;
  end_time: string;
  event_type: EventType;
  client_id: string | null;
  project_id: string | null;
  responsible_user_id: string;
  location: string | null;
  notes: string | null;
  status: EventStatus;
  finished_date?: string | null;
  payment_status?: EventPaymentStatus;
  paid_at?: string | null;
  paid_by?: string | null;
  rescheduled_from_date?: string | null;
  reminder_minutes: number | null;
  created_at: string;
  updated_at: string;
  client?: Pick<Client, 'id' | 'business_name'> | null;
  project?: Pick<Project, 'id' | 'name'> | null;
  responsible_user?: Pick<Profile, 'id' | 'full_name'> | null;
  members?: Array<{ user_id: string; profile?: Pick<Profile, 'id' | 'full_name'> | null }>;
}

export interface ProposedWorkPayload {
  situation_description?: string;
  detected_need?: string;
  proposed_solution?: string;
  planned_works?: string;
}

export interface QuotePayload {
  work_description?: string;
}

export interface WorkReportPayload {
  execution_date?: string;
  work_description?: string;
  equipment_materials?: string;
  executed_work?: string;
  tests_performed?: string;
  result?: string;
  recommendations?: string;
}

export interface InstructionPayload {
  objective?: string;
  materials_tools?: string;
  steps?: Array<{ step_number: number; text: string }>;
  warnings?: string;
  recommendations?: string;
}

export type DocumentPayload =
  | ProposedWorkPayload
  | QuotePayload
  | WorkReportPayload
  | InstructionPayload
  | Record<string, unknown>;

export interface DocumentItem {
  id: string;
  document_id: string;
  sort_order: number;
  item_category: 'material' | 'labor' | 'other';
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
  subtotal: number;
}

export interface DocumentPhoto {
  id: string;
  document_id: string;
  storage_path: string;
  file_name: string;
  caption: string | null;
  sort_order: number;
  created_at: string;
  signed_url?: string | null;
}

export interface DocumentFile {
  id: string;
  document_id: string;
  storage_path: string;
  file_name: string;
  mime_type: string | null;
  size_bytes: number | null;
  created_at: string;
}

export interface DocumentRecord {
  id: string;
  doc_number: string;
  doc_type: DocumentType;
  title: string;
  client_id: string | null;
  project_id: string | null;
  doc_date: string;
  status: DocumentStatus;
  valid_until: string | null;
  discount_type: DiscountType;
  discount_value: number;
  subtotal: number;
  total: number;
  currency: string;
  conditions: string | null;
  observations: string | null;
  payload: DocumentPayload;
  current_version: number;
  issued_at: string | null;
  issued_by: string | null;
  approved_at: string | null;
  approved_by: string | null;
  converted_project_id: string | null;
  share_code: string | null;
  share_slug: string | null;
  is_shared: boolean;
  shared_at: string | null;
  shared_by: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
  client?: Pick<Client, 'id' | 'business_name' | 'cuit' | 'address' | 'city' | 'province' | 'phone' | 'email'> | null;
  project?: Pick<Project, 'id' | 'name'> | null;
  approved_by_profile?: Pick<Profile, 'id' | 'full_name'> | null;
}

export interface DocumentVersion {
  id: string;
  document_id: string;
  version_number: number;
  status_at_snapshot: DocumentStatus;
  doc_snapshot: Record<string, unknown>;
  items_snapshot: DocumentItem[];
  photos_snapshot: DocumentPhoto[];
  appearance_snapshot: {
    primary_color: string;
    secondary_color: string;
    accent_color: string;
    font_family: string;
    pdf_header_text: string | null;
    pdf_footer_text: string | null;
    logo_storage_path: string | null;
  };
  company_snapshot: {
    company_name: string;
    legal_name: string | null;
    cuit: string | null;
    email: string | null;
    phone: string | null;
    address: string | null;
    city: string | null;
    province: string | null;
    website: string | null;
  };
  created_at: string;
  created_by: string | null;
  author?: Pick<Profile, 'id' | 'full_name'> | null;
}

export interface NotificationRecord {
  id: string;
  recipient_id: string;
  type: string;
  title: string;
  description: string;
  entity_type: string | null;
  entity_id: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  client_id: string | null;
  project_id: string | null;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
  actor?: Pick<Profile, 'id' | 'full_name' | 'role'> | null;
}

export interface VaultEntry {
  id: string;
  site_name: string;
  address: string | null;
  channels_count: number | null;
  serial_number: string | null;
  installation_date: string | null;
  qr_image_path: string | null;
  pattern_image_path: string | null;
  admin_user: string | null;
  admin_password: string | null;
  user1: string | null;
  password1: string | null;
  user2: string | null;
  password2: string | null;
  notes: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
}

export type VaultEntryInput = Omit<
  VaultEntry,
  'id' | 'deleted_at' | 'created_at' | 'updated_at' | 'created_by' | 'updated_by'
>;
