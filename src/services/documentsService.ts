import { supabase } from '@/integrations/supabase/client';
import type {
  CompanySettings,
  DiscountType,
  DocumentFile,
  DocumentItem,
  DocumentPhoto,
  DocumentRecord,
  DocumentStatus,
  DocumentType,
  DocumentVersion,
} from '@/types/database';
import { DOCUMENT_TYPE_LABELS, PUBLIC_SHARE_BASE_URL } from '@/config/constants';
import { logActivity } from './activityService';
import { createNotification } from './notificationsService';
import { createProject } from './projectsService';
import { deletePrivateFile, uploadPrivateFile } from './storageService';

export async function fetchDocuments(filters?: {
  docType?: DocumentType | 'all';
  clientId?: string;
  projectId?: string;
}): Promise<DocumentRecord[]> {
  let query = supabase
    .from('documents')
    .select(
      `*,
      client:clients!documents_client_id_fkey(id, business_name, cuit, address, city, province, phone, email),
      project:projects!documents_project_id_fkey(id, name),
      approved_by_profile:profiles!documents_approved_by_fkey(id, full_name)`
    )
    .order('updated_at', { ascending: false });

  if (filters?.docType && filters.docType !== 'all') {
    query = query.eq('doc_type', filters.docType);
  }
  if (filters?.clientId) query = query.eq('client_id', filters.clientId);
  if (filters?.projectId) query = query.eq('project_id', filters.projectId);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as DocumentRecord[];
}

export async function fetchDocumentDetail(id: string): Promise<{
  document: DocumentRecord;
  items: DocumentItem[];
  photos: DocumentPhoto[];
  files: DocumentFile[];
  versions: DocumentVersion[];
} | null> {
  const { data: doc, error } = await supabase
    .from('documents')
    .select(
      `*,
      client:clients!documents_client_id_fkey(id, business_name, cuit, address, city, province, phone, email),
      project:projects!documents_project_id_fkey(id, name),
      approved_by_profile:profiles!documents_approved_by_fkey(id, full_name)`
    )
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!doc) return null;

  const [itemsRes, photosRes, filesRes, versionsRes] = await Promise.all([
    supabase
      .from('document_items')
      .select('*')
      .eq('document_id', id)
      .order('sort_order', { ascending: true }),
    supabase
      .from('document_photos')
      .select('*')
      .eq('document_id', id)
      .order('sort_order', { ascending: true }),
    supabase
      .from('document_files')
      .select('*')
      .eq('document_id', id)
      .order('created_at', { ascending: false }),
    supabase
      .from('document_versions')
      .select('*, author:profiles!document_versions_created_by_fkey(id, full_name)')
      .eq('document_id', id)
      .order('version_number', { ascending: false }),
  ]);

  if (itemsRes.error) throw new Error(itemsRes.error.message);
  if (photosRes.error) throw new Error(photosRes.error.message);
  if (filesRes.error) throw new Error(filesRes.error.message);
  if (versionsRes.error) throw new Error(versionsRes.error.message);

  return {
    document: doc as DocumentRecord,
    items: (itemsRes.data ?? []) as DocumentItem[],
    photos: (photosRes.data ?? []) as DocumentPhoto[],
    files: (filesRes.data ?? []) as DocumentFile[],
    versions: (versionsRes.data ?? []) as DocumentVersion[],
  };
}

export async function generateDocumentNumber(docType: DocumentType): Promise<string> {
  const { data, error } = await supabase.rpc('generate_document_number', {
    p_doc_type: docType,
  });
  if (error) throw new Error(error.message);
  return String(data);
}

export function computeQuoteTotals(
  items: Array<{ quantity: number; unit_price: number }>,
  discountType: DiscountType,
  discountValue: number
): { subtotal: number; discountAmount: number; total: number } {
  const subtotal = items.reduce(
    (sum, item) => sum + Math.round(Number(item.quantity || 0) * Number(item.unit_price || 0) * 100) / 100,
    0
  );
  let discountAmount = 0;
  if (discountType === 'percent') {
    const pct = Math.min(100, Math.max(0, Number(discountValue || 0)));
    discountAmount = Math.round(subtotal * (pct / 100) * 100) / 100;
  } else if (discountType === 'fixed') {
    discountAmount = Math.min(subtotal, Math.max(0, Number(discountValue || 0)));
  }
  const total = Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);
  return { subtotal, discountAmount, total };
}

export interface SaveDocumentInput {
  id?: string;
  doc_type: DocumentType;
  title: string;
  client_id: string | null;
  project_id: string | null;
  doc_date: string;
  status: DocumentStatus;
  valid_until: string | null;
  discount_type: DiscountType;
  discount_value: number;
  conditions: string | null;
  observations: string | null;
  payload: Record<string, unknown>;
  items: Array<{
    item_category: 'material' | 'labor' | 'other';
    description: string;
    quantity: number;
    unit: string;
    unit_price: number;
  }>;
}

export async function saveDocument(
  input: SaveDocumentInput,
  actorId: string
): Promise<DocumentRecord> {
  const { subtotal, total } = computeQuoteTotals(
    input.items,
    input.discount_type,
    input.discount_value
  );

  let docId = input.id;
  let savedDoc: DocumentRecord;

  if (!docId) {
    const docNumber = await generateDocumentNumber(input.doc_type);
    const shareCode = generateShareCode5();
    const shareSlug = buildShareSlug(input.title, shareCode);
    const { data, error } = await supabase
      .from('documents')
      .insert({
        doc_number: docNumber,
        doc_type: input.doc_type,
        title: input.title,
        client_id: input.client_id,
        project_id: input.project_id,
        doc_date: input.doc_date,
        status: input.status,
        valid_until: input.valid_until,
        discount_type: input.discount_type,
        discount_value: input.discount_value,
        subtotal,
        total,
        conditions: input.conditions,
        observations: input.observations,
        payload: input.payload,
        share_code: shareCode,
        share_slug: shareSlug,
      })
      .select('*')
      .single();

    if (error) throw new Error(error.message);
    savedDoc = data as DocumentRecord;
    docId = savedDoc.id;

    await logActivity({
      actorId,
      action: 'document_created',
      entityType: 'document',
      entityId: savedDoc.id,
      clientId: savedDoc.client_id,
      projectId: savedDoc.project_id,
      summary: `Creó ${DOCUMENT_TYPE_LABELS[savedDoc.doc_type]} ${savedDoc.doc_number}: "${savedDoc.title}"`,
    });
  } else {
    const { data, error } = await supabase
      .from('documents')
      .update({
        title: input.title,
        client_id: input.client_id,
        project_id: input.project_id,
        doc_date: input.doc_date,
        status: input.status,
        valid_until: input.valid_until,
        discount_type: input.discount_type,
        discount_value: input.discount_value,
        subtotal,
        total,
        conditions: input.conditions,
        observations: input.observations,
        payload: input.payload,
      })
      .eq('id', docId)
      .select('*')
      .single();

    if (error) throw new Error(error.message);
    savedDoc = data as DocumentRecord;

    await logActivity({
      actorId,
      action: 'document_updated',
      entityType: 'document',
      entityId: savedDoc.id,
      clientId: savedDoc.client_id,
      projectId: savedDoc.project_id,
      summary: `Actualizó ${DOCUMENT_TYPE_LABELS[savedDoc.doc_type]} ${savedDoc.doc_number}`,
    });
  }

  // Sync items if quote (or clean up)
  if (input.doc_type === 'quote') {
    await supabase.from('document_items').delete().eq('document_id', docId);
    if (input.items.length > 0) {
      const { error: itemErr } = await supabase.from('document_items').insert(
        input.items.map((item, idx) => ({
          document_id: docId!,
          sort_order: idx + 1,
          item_category: item.item_category,
          description: item.description,
          quantity: item.quantity,
          unit: item.unit || 'u.',
          unit_price: item.unit_price,
        }))
      );
      if (itemErr) throw new Error(itemErr.message);
    }
  }

  return savedDoc;
}

export async function issueDocumentSnapshot(
  documentId: string,
  newStatus: DocumentStatus,
  companySettings: CompanySettings,
  actorId: string
): Promise<DocumentVersion> {
  const detail = await fetchDocumentDetail(documentId);
  if (!detail) throw new Error('Documento no encontrado.');

  const nextVersion = (detail.versions[0]?.version_number ?? 0) + 1;

  const { data: version, error: verErr } = await supabase
    .from('document_versions')
    .insert({
      document_id: documentId,
      version_number: nextVersion,
      status_at_snapshot: newStatus,
      doc_snapshot: detail.document as unknown as Record<string, unknown>,
      items_snapshot: detail.items,
      photos_snapshot: detail.photos,
      appearance_snapshot: {
        primary_color: companySettings.primary_color,
        secondary_color: companySettings.secondary_color,
        accent_color: companySettings.accent_color,
        font_family: companySettings.font_family,
        pdf_header_text: companySettings.pdf_header_text,
        pdf_footer_text: companySettings.pdf_footer_text,
        logo_storage_path: companySettings.logo_storage_path,
      },
      company_snapshot: {
        company_name: companySettings.company_name,
        legal_name: companySettings.legal_name,
        cuit: companySettings.cuit,
        email: companySettings.email,
        phone: companySettings.phone,
        address: companySettings.address,
        city: companySettings.city,
        province: companySettings.province,
        website: companySettings.website,
      },
      created_by: actorId,
    })
    .select('*')
    .single();

  if (verErr) throw new Error(verErr.message);

  const updateFields: Partial<DocumentRecord> = {
    status: newStatus,
    current_version: nextVersion,
  };
  if (newStatus === 'issued' || !detail.document.issued_at) {
    updateFields.issued_at = new Date().toISOString();
    updateFields.issued_by = actorId;
  }
  if (newStatus === 'approved') {
    updateFields.approved_at = new Date().toISOString();
    updateFields.approved_by = actorId;
  }

  const { error: docErr } = await supabase
    .from('documents')
    .update(updateFields)
    .eq('id', documentId);

  if (docErr) throw new Error(docErr.message);

  await logActivity({
    actorId,
    action: newStatus === 'approved' ? 'quote_approved' : 'document_issued',
    entityType: 'document',
    entityId: documentId,
    clientId: detail.document.client_id,
    projectId: detail.document.project_id,
    summary: `Emitió versión v${nextVersion} de ${detail.document.doc_number} (${newStatus})`,
  });

  // Notify coordinators/admins if quote was approved
  if (detail.document.doc_type === 'quote' && newStatus === 'approved') {
    const { data: managers } = await supabase
      .from('profiles')
      .select('id')
      .in('role', ['admin', 'coordinator'])
      .eq('is_active', true);

    for (const mgr of managers ?? []) {
      if (mgr.id !== actorId) {
        await createNotification({
          recipient_id: mgr.id,
          type: 'quote_approved',
          title: 'Presupuesto aprobado',
          description: `Se aprobó el presupuesto ${detail.document.doc_number} ("${detail.document.title}").`,
          entity_type: 'document',
          entity_id: documentId,
        });
      }
    }
  }

  return version as DocumentVersion;
}

export async function convertQuoteToProject(
  quote: DocumentRecord,
  leadUserId: string | null,
  actorId: string
): Promise<string> {
  if (!quote.client_id) {
    throw new Error('El presupuesto debe tener un cliente asignado para crear un proyecto.');
  }
  if (quote.converted_project_id) {
    return quote.converted_project_id;
  }

  const payload = (quote.payload ?? {}) as { work_description?: string };

  const project = await createProject(
    {
      name: quote.title,
      description: payload.work_description || `Proyecto generado desde presupuesto ${quote.doc_number}.`,
      client_id: quote.client_id,
      location_text: quote.client?.address
        ? [quote.client.address, quote.client.city].filter(Boolean).join(', ')
        : null,
      lead_user_id: leadUserId,
      source_quote_id: quote.id,
      start_date: null,
      estimated_end_date: null,
      priority: 'normal',
      status: 'preparing',
      notes: quote.observations,
    },
    leadUserId ? [leadUserId] : [],
    actorId
  );

  await supabase
    .from('documents')
    .update({ converted_project_id: project.id, project_id: project.id })
    .eq('id', quote.id);

  return project.id;
}

export async function uploadDocumentPhoto(
  documentId: string,
  file: File,
  caption: string,
  sortOrder: number,
  actorId: string
): Promise<DocumentPhoto> {
  const storagePath = await uploadPrivateFile('document-files', documentId, file);
  const { data, error } = await supabase
    .from('document_photos')
    .insert({
      document_id: documentId,
      storage_path: storagePath,
      file_name: file.name,
      caption: caption.trim() || null,
      sort_order: sortOrder,
      created_by: actorId,
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as DocumentPhoto;
}

export async function updatePhotoCaption(photoId: string, caption: string): Promise<void> {
  const { error } = await supabase
    .from('document_photos')
    .update({ caption: caption.trim() || null })
    .eq('id', photoId);
  if (error) throw new Error(error.message);
}

export async function deleteDocumentPhoto(photo: DocumentPhoto): Promise<void> {
  await deletePrivateFile('document-files', photo.storage_path);
  const { error } = await supabase.from('document_photos').delete().eq('id', photo.id);
  if (error) throw new Error(error.message);
}

export async function uploadDocumentAttachment(
  documentId: string,
  file: File,
  actorId: string
): Promise<DocumentFile> {
  const storagePath = await uploadPrivateFile('document-files', documentId, file);
  const { data, error } = await supabase
    .from('document_files')
    .insert({
      document_id: documentId,
      storage_path: storagePath,
      file_name: file.name,
      mime_type: file.type || null,
      size_bytes: file.size,
      created_by: actorId,
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as DocumentFile;
}

export async function deleteDocumentAttachment(file: DocumentFile): Promise<void> {
  await deletePrivateFile('document-files', file.storage_path);
  const { error } = await supabase.from('document_files').delete().eq('id', file.id);
  if (error) throw new Error(error.message);
}

export async function deleteDocument(id: string, docNumber: string, actorId: string): Promise<void> {
  const { error } = await supabase.from('documents').delete().eq('id', id);
  if (error) throw new Error(error.message);
  await logActivity({
    actorId,
    action: 'document_deleted',
    entityType: 'document',
    entityId: id,
    summary: `Eliminó el documento ${docNumber}`,
  });
}

// ----------------------------------------------------------------------------
// Read-only client sharing links
// ----------------------------------------------------------------------------
export function generateShareCode5(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

export function slugifyDocTitle(title: string): string {
  const normalized = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70);
  return normalized || 'documento';
}

export function buildShareSlug(title: string, shareCode: string): string {
  return `${slugifyDocTitle(title)}-${shareCode}`;
}

export function buildPublicShareUrl(shareSlug: string): string {
  return `${PUBLIC_SHARE_BASE_URL}/${shareSlug}`;
}

export async function enableDocumentShareLink(
  doc: Pick<DocumentRecord, 'id' | 'title' | 'doc_number' | 'share_code' | 'share_slug'>,
  actorId: string
): Promise<{ share_code: string; share_slug: string; share_url: string }> {
  const code = doc.share_code || generateShareCode5();
  const slug = doc.share_slug || buildShareSlug(doc.title, code);

  const { error } = await supabase
    .from('documents')
    .update({
      share_code: code,
      share_slug: slug,
      is_shared: true,
      shared_at: new Date().toISOString(),
      shared_by: actorId,
    })
    .eq('id', doc.id);

  if (error) throw new Error(error.message);

  await logActivity({
    actorId,
    action: 'document_shared',
    entityType: 'document',
    entityId: doc.id,
    summary: `Habilitó enlace de lectura para ${doc.doc_number}`,
  });

  return {
    share_code: code,
    share_slug: slug,
    share_url: buildPublicShareUrl(slug),
  };
}

export async function disableDocumentShareLink(
  docId: string,
  docNumber: string,
  actorId: string
): Promise<void> {
  const { error } = await supabase
    .from('documents')
    .update({ is_shared: false })
    .eq('id', docId);

  if (error) throw new Error(error.message);

  await logActivity({
    actorId,
    action: 'document_unshared',
    entityType: 'document',
    entityId: docId,
    summary: `Desactivó enlace compartido de ${docNumber}`,
  });
}

export interface SharedDocumentPublicData {
  document: DocumentRecord;
  client: {
    business_name: string;
    address: string | null;
    city: string | null;
    province: string | null;
  } | null;
  project: { name: string } | null;
  items: DocumentItem[];
  photos: DocumentPhoto[];
  appearance: {
    primary_color: string;
    secondary_color: string;
    accent_color: string;
    font_family: string;
    pdf_header_text: string | null;
    pdf_footer_text: string | null;
    logo_storage_path: string | null;
    logo_signed_url?: string | null;
  };
  company: {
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
}

export async function fetchSharedDocumentBySlug(
  shareSlug: string
): Promise<SharedDocumentPublicData | null> {
  const { data: fnData, error: fnErr } = await supabase.functions.invoke('get-shared-document', {
    body: { shareSlug },
  });

  if (!fnErr && fnData && typeof fnData === 'object' && 'data' in fnData) {
    return (fnData as { data: SharedDocumentPublicData | null }).data;
  }

  // Fallback si la Edge Function aún no fue desplegada
  const { data, error } = await supabase.rpc('get_shared_document', {
    p_share_slug: shareSlug,
  });
  if (error) throw new Error(error.message);
  if (!data) return null;

  const parsed = data as SharedDocumentPublicData;
  if (parsed.document?.id) {
    const { data: livePhotos } = await supabase
      .from('document_photos')
      .select('*')
      .eq('document_id', parsed.document.id)
      .order('sort_order', { ascending: true });
    if (Array.isArray(livePhotos)) {
      parsed.photos = livePhotos as DocumentPhoto[];
    }
  }
  return parsed;
}
