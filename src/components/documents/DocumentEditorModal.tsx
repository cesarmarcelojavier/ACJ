import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  History,
  Link2,
  Paperclip,
  Plus,
  RefreshCw,
  Save,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useCompany } from '@/contexts/CompanyContext';
import type {
  Client,
  DiscountType,
  DocumentFile,
  DocumentItem,
  DocumentPhoto,
  DocumentRecord,
  DocumentStatus,
  DocumentType,
  DocumentVersion,
  Project,
} from '@/types/database';
import { DOCUMENT_STATUS_LABELS, DOCUMENT_TYPE_LABELS } from '@/config/constants';
import {
  buildPublicShareUrl,
  computeQuoteTotals,
  convertQuoteToProject,
  deleteDocumentAttachment,
  deleteDocumentPhoto,
  disableDocumentShareLink,
  enableDocumentShareLink,
  fetchDocumentDetail,
  issueDocumentSnapshot,
  saveDocument,
  updatePhotoCaption,
  uploadDocumentAttachment,
  uploadDocumentPhoto,
} from '@/services/documentsService';
import { exportDocumentToPdf, generateDocumentPdfBlob } from '@/services/pdfService';
import { getSignedFileUrl } from '@/services/storageService';
import { addDaysISO, formatCurrencyARS, formatDateTimeAR, getTodayArgentinaISO } from '@/utils/date';
import { formatFileSize } from '@/utils/validators';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { Modal } from '@/components/ui/Modal';
import { SignedImage } from '@/components/ui/SignedImage';
import { DocumentStatusBadge } from '@/components/ui/StatusBadge';
import { DocumentPreview } from './DocumentPreview';
import styles from './DocumentEditorModal.module.css';

interface DocumentEditorModalProps {
  open: boolean;
  documentId: string | null;
  initialDocType?: DocumentType;
  initialProjectId?: string;
  clients: Pick<Client, 'id' | 'business_name' | 'address' | 'city'>[];
  projects: Project[];
  onClose: () => void;
  onSaved: () => void;
  onProjectCreated?: (projectId: string) => void;
}

type EditorTab = 'form' | 'preview' | 'media' | 'history';

interface ItemDraft {
  item_category: 'material' | 'labor' | 'other';
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
}

export const DocumentEditorModal: React.FC<DocumentEditorModalProps> = ({
  open,
  documentId,
  initialDocType = 'proposed_work',
  initialProjectId = '',
  clients,
  projects,
  onClose,
  onSaved,
  onProjectCreated,
}) => {
  const { profile, isManager } = useAuth();
  const { settings, logoUrl } = useCompany();

  const [tab, setTab] = useState<EditorTab>('form');
  const [previewMode, setPreviewMode] = useState<'editorial' | 'pdf'>('editorial');
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [generatingPreview, setGeneratingPreview] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [docRecord, setDocRecord] = useState<DocumentRecord | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [photos, setPhotos] = useState<DocumentPhoto[]>([]);
  const [files, setFiles] = useState<DocumentFile[]>([]);
  const [versions, setVersions] = useState<DocumentVersion[]>([]);
  const [previewVersion, setPreviewVersion] = useState<DocumentVersion | null>(null);

  const todayISO = getTodayArgentinaISO();

  const [docType, setDocType] = useState<DocumentType>(initialDocType);
  const [title, setTitle] = useState('');
  const [clientId, setClientId] = useState('');
  const [projectId, setProjectId] = useState(initialProjectId);
  const [docDate, setDocDate] = useState(todayISO);
  const [status, setStatus] = useState<DocumentStatus>('draft');
  const [validUntil, setValidUntil] = useState(
    addDaysISO(todayISO, settings?.default_quote_validity_days ?? 15)
  );
  const [discountType, setDiscountType] = useState<DiscountType>('none');
  const [discountValue, setDiscountValue] = useState(0);
  const [conditions, setConditions] = useState(settings?.default_quote_conditions ?? '');
  const [observations, setObservations] = useState('');

  // Structured payloads by category
  const [pwPayload, setPwPayload] = useState({
    situation_description: '',
    detected_need: '',
    proposed_solution: '',
    planned_works: '',
  });
  const [quoteWorkDesc, setQuoteWorkDesc] = useState('');
  const [items, setItems] = useState<ItemDraft[]>([
    { item_category: 'material', description: '', quantity: 1, unit: 'u.', unit_price: 0 },
  ]);
  const [reportPayload, setReportPayload] = useState({
    execution_date: todayISO,
    work_description: '',
    equipment_materials: '',
    executed_work: '',
    tests_performed: '',
    result: '',
    recommendations: '',
  });
  const [instrPayload, setInstrPayload] = useState({
    objective: '',
    materials_tools: '',
    steps: [{ step_number: 1, text: '' }],
    warnings: '',
    recommendations: '',
  });

  const [newPhotoCaption, setNewPhotoCaption] = useState('');

  const loadExisting = useCallback(async () => {
    if (!open) return;
    setError(null);
    setInfoMsg(null);
    setPreviewVersion(null);

    if (!documentId) {
      setDocRecord(null);
      setShareUrl(null);
      setCopiedLink(false);
      setPhotos([]);
      setFiles([]);
      setVersions([]);
      setTab('form');
      setPreviewMode('editorial');
      setPdfPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setDocType(initialDocType);
      setTitle('');
      const linkedProj = projects.find((p) => p.id === initialProjectId);
      setClientId(linkedProj?.client_id || '');
      setProjectId(initialProjectId || '');
      setDocDate(todayISO);
      setStatus('draft');
      setValidUntil(addDaysISO(todayISO, settings?.default_quote_validity_days ?? 15));
      setDiscountType('none');
      setDiscountValue(0);
      setConditions(settings?.default_quote_conditions ?? '');
      setObservations('');
      setPwPayload({
        situation_description: '',
        detected_need: '',
        proposed_solution: '',
        planned_works: '',
      });
      setQuoteWorkDesc('');
      setItems([
        { item_category: 'material', description: '', quantity: 1, unit: 'u.', unit_price: 0 },
      ]);
      setReportPayload({
        execution_date: todayISO,
        work_description: '',
        equipment_materials: '',
        executed_work: '',
        tests_performed: '',
        result: '',
        recommendations: '',
      });
      setInstrPayload({
        objective: '',
        materials_tools: '',
        steps: [{ step_number: 1, text: '' }],
        warnings: '',
        recommendations: '',
      });
      return;
    }

    setLoading(true);
    try {
      const detail = await fetchDocumentDetail(documentId);
      if (!detail) {
        setError('No se encontró el documento.');
        return;
      }
      const d = detail.document;
      setDocRecord(d);
      setShareUrl(d.is_shared && d.share_slug ? buildPublicShareUrl(d.share_slug) : null);
      setCopiedLink(false);
      setPhotos(detail.photos);
      setFiles(detail.files);
      setVersions(detail.versions);

      setDocType(d.doc_type);
      setTitle(d.title);
      setClientId(d.client_id || '');
      setProjectId(d.project_id || '');
      setDocDate(d.doc_date);
      setStatus(d.status);
      setValidUntil(d.valid_until || '');
      setDiscountType(d.discount_type);
      setDiscountValue(Number(d.discount_value || 0));
      setConditions(d.conditions || '');
      setObservations(d.observations || '');

      const p = (d.payload || {}) as Record<string, unknown>;
      if (d.doc_type === 'proposed_work') {
        setPwPayload({
          situation_description: String(p.situation_description || ''),
          detected_need: String(p.detected_need || ''),
          proposed_solution: String(p.proposed_solution || ''),
          planned_works: String(p.planned_works || ''),
        });
      } else if (d.doc_type === 'quote') {
        setQuoteWorkDesc(String(p.work_description || ''));
        setItems(
          detail.items.length > 0
            ? detail.items.map((it) => ({
                item_category: it.item_category,
                description: it.description,
                quantity: Number(it.quantity),
                unit: it.unit,
                unit_price: Number(it.unit_price),
              }))
            : [{ item_category: 'material', description: '', quantity: 1, unit: 'u.', unit_price: 0 }]
        );
      } else if (d.doc_type === 'work_report') {
        setReportPayload({
          execution_date: String(p.execution_date || d.doc_date),
          work_description: String(p.work_description || ''),
          equipment_materials: String(p.equipment_materials || ''),
          executed_work: String(p.executed_work || ''),
          tests_performed: String(p.tests_performed || ''),
          result: String(p.result || ''),
          recommendations: String(p.recommendations || ''),
        });
      } else if (d.doc_type === 'instruction') {
        const rawSteps = Array.isArray(p.steps)
          ? (p.steps as Array<{ step_number: number; text: string }>)
          : [];
        setInstrPayload({
          objective: String(p.objective || ''),
          materials_tools: String(p.materials_tools || ''),
          steps: rawSteps.length > 0 ? rawSteps : [{ step_number: 1, text: '' }],
          warnings: String(p.warnings || ''),
          recommendations: String(p.recommendations || ''),
        });
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [open, documentId, initialDocType, initialProjectId, projects, settings, todayISO]);

  useEffect(() => {
    loadExisting();
  }, [loadExisting]);

  const currentPayload = (): Record<string, unknown> => {
    if (docType === 'proposed_work') return pwPayload;
    if (docType === 'quote') return { work_description: quoteWorkDesc };
    if (docType === 'work_report') return reportPayload;
    return {
      ...instrPayload,
      steps: instrPayload.steps
        .filter((s) => s.text.trim())
        .map((s, idx) => ({ step_number: idx + 1, text: s.text.trim() })),
    };
  };

  const persistDocument = async (targetStatus?: DocumentStatus): Promise<DocumentRecord | null> => {
    if (!profile) return null;
    setError(null);
    setInfoMsg(null);

    if (!title.trim()) {
      setError('El título del documento es obligatorio.');
      return null;
    }
    if (docType !== 'instruction' && !clientId) {
      setError('Seleccioná un cliente.');
      return null;
    }
    const cleanItems =
      docType === 'quote'
        ? items.filter((i) => i.description.trim())
        : [];
    if (docType === 'quote' && cleanItems.length === 0) {
      setError('Agregá al menos un ítem válido al presupuesto.');
      return null;
    }

    setSaving(true);
    try {
      const saved = await saveDocument(
        {
          id: docRecord?.id,
          doc_type: docType,
          title: title.trim(),
          client_id: clientId || null,
          project_id: projectId || null,
          doc_date: docDate,
          status: targetStatus ?? status,
          valid_until: docType === 'quote' ? validUntil || null : null,
          discount_type: docType === 'quote' ? discountType : 'none',
          discount_value: docType === 'quote' ? discountValue : 0,
          conditions: docType === 'quote' ? conditions.trim() || null : null,
          observations: observations.trim() || null,
          payload: currentPayload(),
          items: cleanItems,
        },
        profile.id
      );

      if (targetStatus && targetStatus !== 'draft' && settings) {
        await issueDocumentSnapshot(saved.id, targetStatus, settings, profile.id);
      }

      const refreshed = await fetchDocumentDetail(saved.id);
      if (refreshed) {
        setDocRecord(refreshed.document);
        setVersions(refreshed.versions);
        setStatus(refreshed.document.status);
      }
      setInfoMsg(
        targetStatus && targetStatus !== 'draft'
          ? 'Documento emitido y versión histórica congelada correctamente.'
          : 'Documento guardado correctamente.'
      );
      onSaved();
      return saved;
    } catch (err) {
      setError((err as Error).message);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleExportPdf = async (specificVersion?: DocumentVersion | null) => {
    if (!settings) return;
    setExporting(true);
    setError(null);
    try {
      let currentDoc = docRecord;
      if (!currentDoc) {
        currentDoc = await persistDocument();
        if (!currentDoc) {
          setExporting(false);
          return;
        }
      }
      const detail = await fetchDocumentDetail(currentDoc.id);
      if (!detail) return;
      await exportDocumentToPdf({
        document: detail.document,
        items: detail.items,
        photos: detail.photos,
        companySettings: settings,
        snapshotVersion: specificVersion ?? null,
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setExporting(false);
    }
  };

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile) return;
    let doc = docRecord;
    if (!doc) {
      doc = await persistDocument('draft');
      if (!doc) return;
    }
    setSaving(true);
    try {
      await uploadDocumentPhoto(doc.id, file, newPhotoCaption, photos.length + 1, profile.id);
      setNewPhotoCaption('');
      const refreshed = await fetchDocumentDetail(doc.id);
      if (refreshed) setPhotos(refreshed.photos);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
      e.target.value = '';
    }
  };

  const handleUploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile) return;
    let doc = docRecord;
    if (!doc) {
      doc = await persistDocument('draft');
      if (!doc) return;
    }
    setSaving(true);
    try {
      await uploadDocumentAttachment(doc.id, file, profile.id);
      const refreshed = await fetchDocumentDetail(doc.id);
      if (refreshed) setFiles(refreshed.files);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
      e.target.value = '';
    }
  };

  const handleConvertToProject = async () => {
    if (!docRecord || !profile) return;
    setSaving(true);
    setError(null);
    try {
      const projId = await convertQuoteToProject(docRecord, profile.id, profile.id);
      setInfoMsg('Proyecto creado a partir del presupuesto aprobado.');
      onSaved();
      onProjectCreated?.(projId);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateShareLink = async () => {
    if (!profile) return;
    setSaving(true);
    setError(null);
    try {
      const currentDoc = await persistDocument();
      if (!currentDoc) {
        setSaving(false);
        return;
      }
      const res = await enableDocumentShareLink(currentDoc, profile.id);
      setShareUrl(res.share_url);
      setDocRecord((prev) =>
        prev
          ? { ...prev, share_code: res.share_code, share_slug: res.share_slug, is_shared: true }
          : prev
      );
      try {
        await navigator.clipboard.writeText(res.share_url);
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2500);
      } catch {
        // clipboard permission optional
      }
      setInfoMsg('Enlace de solo lectura generado y listo para compartir con el cliente.');
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDisableShareLink = async () => {
    if (!docRecord || !profile) return;
    setSaving(true);
    setError(null);
    try {
      await disableDocumentShareLink(docRecord.id, docRecord.doc_number, profile.id);
      setShareUrl(null);
      setDocRecord((prev) => (prev ? { ...prev, is_shared: false } : prev));
      setInfoMsg('Enlace compartido desactivado.');
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const selectedClient = clients.find((c) => c.id === clientId);
  const selectedProject = projects.find((p) => p.id === projectId);
  const quoteTotals = computeQuoteTotals(items, discountType, discountValue);

  useEffect(() => {
    return () => {
      if (pdfPreviewUrl) {
        URL.revokeObjectURL(pdfPreviewUrl);
      }
    };
  }, [pdfPreviewUrl]);

  const buildPdfPreview = useCallback(
    async (specificVersion?: DocumentVersion | null) => {
      if (!settings) return;
      setGeneratingPreview(true);
      setError(null);
      try {
        const cleanItems: DocumentItem[] = items
          .filter((i) => i.description.trim())
          .map((i, idx) => ({
            id: `preview-${idx}`,
            document_id: docRecord?.id ?? 'draft',
            sort_order: idx + 1,
            item_category: i.item_category,
            description: i.description,
            quantity: Number(i.quantity || 0),
            unit: i.unit || 'u.',
            unit_price: Number(i.unit_price || 0),
            subtotal: Math.round(Number(i.quantity || 0) * Number(i.unit_price || 0) * 100) / 100,
          }));

        const draftDoc: DocumentRecord = {
          id: docRecord?.id ?? 'draft',
          doc_number: docRecord?.doc_number ?? 'BORRADOR',
          doc_type: docType,
          title: title.trim() || 'Documento sin título',
          client_id: clientId || null,
          project_id: projectId || null,
          doc_date: docDate,
          status: specificVersion ? specificVersion.status_at_snapshot : status,
          valid_until: docType === 'quote' ? validUntil || null : null,
          discount_type: docType === 'quote' ? discountType : 'none',
          discount_value: docType === 'quote' ? discountValue : 0,
          subtotal: quoteTotals.subtotal,
          total: quoteTotals.total,
          currency: docRecord?.currency ?? 'ARS',
          conditions: docType === 'quote' ? conditions.trim() || null : null,
          observations: observations.trim() || null,
          payload: currentPayload(),
          current_version: docRecord?.current_version ?? 1,
          issued_at: docRecord?.issued_at ?? null,
          issued_by: docRecord?.issued_by ?? null,
          approved_at: docRecord?.approved_at ?? null,
          approved_by: docRecord?.approved_by ?? null,
          converted_project_id: docRecord?.converted_project_id ?? null,
          share_code: docRecord?.share_code ?? null,
          share_slug: docRecord?.share_slug ?? null,
          is_shared: docRecord?.is_shared ?? false,
          shared_at: docRecord?.shared_at ?? null,
          shared_by: docRecord?.shared_by ?? null,
          created_at: docRecord?.created_at ?? new Date().toISOString(),
          updated_at: docRecord?.updated_at ?? new Date().toISOString(),
          created_by: docRecord?.created_by ?? null,
          updated_by: docRecord?.updated_by ?? null,
          client: selectedClient
            ? {
                id: selectedClient.id,
                business_name: selectedClient.business_name,
                cuit: null,
                address: selectedClient.address,
                city: selectedClient.city,
                province: null,
                phone: null,
                email: null,
              }
            : null,
          project: selectedProject ? { id: selectedProject.id, name: selectedProject.name } : null,
          approved_by_profile: docRecord?.approved_by_profile ?? null,
        };

        const { blob } = await generateDocumentPdfBlob({
          document: draftDoc,
          items: specificVersion ? (specificVersion.items_snapshot as DocumentItem[]) : cleanItems,
          photos: specificVersion ? specificVersion.photos_snapshot : photos,
          companySettings: settings,
          snapshotVersion: specificVersion ?? null,
        });
        const nextUrl = URL.createObjectURL(blob);
        setPdfPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return nextUrl;
        });
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setGeneratingPreview(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      settings,
      items,
      docRecord,
      docType,
      title,
      clientId,
      projectId,
      docDate,
      status,
      validUntil,
      discountType,
      discountValue,
      quoteTotals.subtotal,
      quoteTotals.total,
      conditions,
      observations,
      pwPayload,
      quoteWorkDesc,
      reportPayload,
      instrPayload,
      selectedClient,
      selectedProject,
      photos,
    ]
  );

  return (
    <Modal
      open={open}
      title={
        docRecord
          ? `${docRecord.doc_number} — ${DOCUMENT_TYPE_LABELS[docType]}`
          : `Nuevo ${DOCUMENT_TYPE_LABELS[docType]}`
      }
      subtitle={docRecord ? `Versión actual v${docRecord.current_version}` : 'Borrador nuevo'}
      onClose={onClose}
      maxWidth={960}
      footer={
        <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="acj-btn acj-btn-secondary"
              onClick={() => handleExportPdf(previewVersion)}
              disabled={exporting || saving}
            >
              <Download size={15} /> {exporting ? 'Generando PDF...' : 'Exportar PDF'}
            </button>
            <button
              type="button"
              className="acj-btn acj-btn-secondary"
              onClick={handleGenerateShareLink}
              disabled={saving}
            >
              <Link2 size={15} /> {shareUrl ? 'Copiar enlace cliente' : 'Generar enlace'}
            </button>
            {docType === 'quote' &&
              status === 'approved' &&
              docRecord &&
              !docRecord.converted_project_id &&
              isManager && (
                <button
                  type="button"
                  className="acj-btn acj-btn-secondary"
                  onClick={handleConvertToProject}
                  disabled={saving}
                >
                  <ArrowUpRight size={15} /> Crear proyecto desde presupuesto
                </button>
              )}
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="acj-btn acj-btn-secondary"
              onClick={() => persistDocument()}
              disabled={saving}
            >
              <Save size={15} /> Guardar
            </button>
            {isManager && status === 'draft' && (
              <button
                type="button"
                className="acj-btn acj-btn-primary"
                onClick={() => persistDocument('issued')}
                disabled={saving}
              >
                <Send size={15} /> Emitir versión final
              </button>
            )}
            {isManager && docType === 'quote' && status !== 'approved' && docRecord && (
              <button
                type="button"
                className="acj-btn acj-btn-primary"
                style={{ background: 'var(--acj-success)' }}
                onClick={() => persistDocument('approved')}
                disabled={saving}
              >
                <CheckCircle2 size={15} /> Aprobar presupuesto
              </button>
            )}
          </div>
        </div>
      }
    >
      {loading ? (
        <LoadingSpinner label="Cargando editor..." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {error && <div className="acj-alert acj-alert-error">{error}</div>}
          {infoMsg && <div className="acj-alert acj-alert-success">{infoMsg}</div>}
          {shareUrl && (
            <div
              className="acj-alert acj-alert-info"
              style={{
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <div style={{ minWidth: 200, flex: 1, wordBreak: 'break-all', fontSize: 12.5 }}>
                <strong>Enlace de solo lectura para cliente:</strong>{' '}
                <span>{shareUrl}</span>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="acj-btn acj-btn-secondary acj-btn-sm"
                  disabled={saving}
                  onClick={async () => {
                    const saved = await persistDocument();
                    if (!saved) return;
                    await navigator.clipboard.writeText(shareUrl);
                    setCopiedLink(true);
                    setTimeout(() => setCopiedLink(false), 2500);
                  }}
                >
                  {copiedLink ? <Check size={13} /> : <Copy size={13} />}
                  {copiedLink ? 'Copiado' : 'Copiar'}
                </button>
                <a
                  href={shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="acj-btn acj-btn-secondary acj-btn-sm"
                >
                  <ExternalLink size={13} /> Abrir
                </a>
                <button
                  type="button"
                  className="acj-btn acj-btn-ghost acj-btn-sm"
                  style={{ color: 'var(--acj-danger)' }}
                  onClick={handleDisableShareLink}
                  disabled={saving}
                >
                  Desactivar
                </button>
              </div>
            </div>
          )}

          <div className="acj-tabs">
            <button
              type="button"
              className={`acj-tab ${tab === 'form' ? 'acj-tab-active' : ''}`}
              onClick={() => setTab('form')}
            >
              Edición
            </button>
            <button
              type="button"
              className={`acj-tab ${tab === 'preview' ? 'acj-tab-active' : ''}`}
              onClick={() => {
                setPreviewVersion(null);
                setTab('preview');
              }}
            >
              <Eye size={14} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} />
              Vista previa
            </button>
            <button
              type="button"
              className={`acj-tab ${tab === 'media' ? 'acj-tab-active' : ''}`}
              onClick={() => setTab('media')}
            >
              Fotos y adjuntos ({photos.length + files.length})
            </button>
            <button
              type="button"
              className={`acj-tab ${tab === 'history' ? 'acj-tab-active' : ''}`}
              onClick={() => setTab('history')}
            >
              <History size={14} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} />
              Historial ({versions.length})
            </button>
          </div>

          {tab === 'form' && (
            <div className={styles.formSections}>
              {/* Bloque 1: Identificación y referencia */}
              <div className={styles.formGroup}>
                <div className={styles.groupHeader}>
                  <span className={styles.groupTitle}>1. Identificación y referencia</span>
                  <span className={styles.groupSubtitle}>
                    Datos generales, cliente y vínculo con proyecto
                  </span>
                </div>
                <div className="acj-form-grid">
                  {!docRecord && isManager && (
                    <div className="acj-field">
                      <label className="acj-label">Categoría</label>
                      <select
                        className="acj-select"
                        value={docType}
                        onChange={(e) => setDocType(e.target.value as DocumentType)}
                      >
                        {(Object.keys(DOCUMENT_TYPE_LABELS) as DocumentType[]).map((dt) => (
                          <option key={dt} value={dt}>
                            {DOCUMENT_TYPE_LABELS[dt]}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="acj-field">
                    <label className="acj-label">Estado</label>
                    <select
                      className="acj-select"
                      value={status}
                      onChange={(e) => setStatus(e.target.value as DocumentStatus)}
                    >
                      {(Object.keys(DOCUMENT_STATUS_LABELS) as DocumentStatus[]).map((st) => (
                        <option key={st} value={st}>
                          {DOCUMENT_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="acj-field acj-form-full">
                    <label className="acj-label">Título del documento *</label>
                    <input
                      type="text"
                      className="acj-input"
                      placeholder="Ej.: Adecuación de tablero eléctrico y CCTV"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      required
                    />
                  </div>

                  <div className="acj-field">
                    <label className="acj-label">
                      Cliente {docType === 'instruction' ? '(opcional)' : '*'}
                    </label>
                    <select
                      className="acj-select"
                      value={clientId}
                      onChange={(e) => setClientId(e.target.value)}
                    >
                      <option value="">
                        {docType === 'instruction' ? 'Sin cliente' : 'Seleccionar...'}
                      </option>
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.business_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="acj-field">
                    <label className="acj-label">Proyecto relacionado (opcional)</label>
                    <select
                      className="acj-select"
                      value={projectId}
                      onChange={(e) => setProjectId(e.target.value)}
                    >
                      <option value="">Sin proyecto</option>
                      {projects
                        .filter((p) => !clientId || p.client_id === clientId)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="acj-field">
                    <label className="acj-label">Fecha</label>
                    <input
                      type="date"
                      className="acj-input"
                      value={docDate}
                      onChange={(e) => setDocDate(e.target.value)}
                    />
                  </div>

                  {docType === 'quote' && (
                    <div className="acj-field">
                      <label className="acj-label">Validez del presupuesto</label>
                      <input
                        type="date"
                        className="acj-input"
                        value={validUntil}
                        onChange={(e) => setValidUntil(e.target.value)}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Bloque 2: Contenido específico */}
              <div className={styles.formGroup}>
                <div className={styles.groupHeader}>
                  <span className={styles.groupTitle}>
                    2. Contenido — {DOCUMENT_TYPE_LABELS[docType]}
                  </span>
                  <span className={styles.groupSubtitle}>
                    Podés usar saltos de línea, guiones (-) o numeración (1.) para organizar listas
                    en el PDF
                  </span>
                </div>
                <div className="acj-form-grid">

              {/* Campos específicos por categoría */}
              {docType === 'proposed_work' && (
                <>
                  <div className="acj-field acj-form-full">
                    <label className="acj-label">Descripción de la situación</label>
                    <textarea
                      className="acj-textarea"
                      value={pwPayload.situation_description}
                      onChange={(e) =>
                        setPwPayload({ ...pwPayload, situation_description: e.target.value })
                      }
                    />
                  </div>
                  <div className="acj-field acj-form-full">
                    <label className="acj-label">Necesidad detectada</label>
                    <textarea
                      className="acj-textarea"
                      value={pwPayload.detected_need}
                      onChange={(e) =>
                        setPwPayload({ ...pwPayload, detected_need: e.target.value })
                      }
                    />
                  </div>
                  <div className="acj-field acj-form-full">
                    <label className="acj-label">Solución propuesta</label>
                    <textarea
                      className="acj-textarea"
                      value={pwPayload.proposed_solution}
                      onChange={(e) =>
                        setPwPayload({ ...pwPayload, proposed_solution: e.target.value })
                      }
                    />
                  </div>
                  <div className="acj-field acj-form-full">
                    <label className="acj-label">Trabajos previstos</label>
                    <textarea
                      className="acj-textarea"
                      value={pwPayload.planned_works}
                      onChange={(e) =>
                        setPwPayload({ ...pwPayload, planned_works: e.target.value })
                      }
                    />
                  </div>
                </>
              )}

              {docType === 'quote' && (
                <>
                  <div className="acj-field acj-form-full">
                    <label className="acj-label">Descripción del trabajo</label>
                    <textarea
                      className="acj-textarea"
                      value={quoteWorkDesc}
                      onChange={(e) => setQuoteWorkDesc(e.target.value)}
                    />
                  </div>

                  <div className="acj-field acj-form-full">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <label className="acj-label">Materiales y mano de obra</label>
                      <button
                        type="button"
                        className="acj-btn acj-btn-secondary acj-btn-sm"
                        onClick={() =>
                          setItems((prev) => [
                            ...prev,
                            {
                              item_category: 'material',
                              description: '',
                              quantity: 1,
                              unit: 'u.',
                              unit_price: 0,
                            },
                          ])
                        }
                      >
                        <Plus size={14} /> Agregar ítem
                      </button>
                    </div>

                    <div className={styles.quoteItemsList}>
                      {items.map((it, idx) => (
                        <div key={idx} className={styles.quoteItemRow}>
                          <select
                            className="acj-select"
                            value={it.item_category}
                            onChange={(e) => {
                              const next = [...items];
                              next[idx].item_category = e.target.value as ItemDraft['item_category'];
                              setItems(next);
                            }}
                          >
                            <option value="material">Material</option>
                            <option value="labor">Mano de obra</option>
                            <option value="other">Otro</option>
                          </select>
                          <input
                            type="text"
                            className={`acj-input ${styles.quoteItemDesc}`}
                            placeholder="Descripción"
                            value={it.description}
                            onChange={(e) => {
                              const next = [...items];
                              next[idx].description = e.target.value;
                              setItems(next);
                            }}
                          />
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            className="acj-input"
                            placeholder="Cant."
                            value={it.quantity}
                            onChange={(e) => {
                              const next = [...items];
                              next[idx].quantity = Number(e.target.value);
                              setItems(next);
                            }}
                          />
                          <input
                            type="text"
                            className="acj-input"
                            placeholder="Unid."
                            value={it.unit}
                            onChange={(e) => {
                              const next = [...items];
                              next[idx].unit = e.target.value;
                              setItems(next);
                            }}
                          />
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            className="acj-input"
                            placeholder="Precio u."
                            value={it.unit_price}
                            onChange={(e) => {
                              const next = [...items];
                              next[idx].unit_price = Number(e.target.value);
                              setItems(next);
                            }}
                          />
                          <button
                            type="button"
                            className="acj-btn acj-btn-ghost acj-btn-sm"
                            style={{ color: 'var(--acj-danger)' }}
                            onClick={() =>
                              setItems((prev) =>
                                prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev
                              )
                            }
                            aria-label="Quitar ítem"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="acj-field">
                    <label className="acj-label">Descuento</label>
                    <select
                      className="acj-select"
                      value={discountType}
                      onChange={(e) => setDiscountType(e.target.value as DiscountType)}
                    >
                      <option value="none">Sin descuento</option>
                      <option value="percent">Porcentaje (%)</option>
                      <option value="fixed">Monto fijo ($)</option>
                    </select>
                  </div>

                  <div className="acj-field">
                    <label className="acj-label">Valor del descuento</label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      className="acj-input"
                      disabled={discountType === 'none'}
                      value={discountValue}
                      onChange={(e) => setDiscountValue(Number(e.target.value))}
                    />
                  </div>

                  <div className={`acj-form-full ${styles.quoteTotalsBar}`}>
                    <span>
                      Subtotal: <strong>{formatCurrencyARS(quoteTotals.subtotal)}</strong>
                    </span>
                    <span>
                      Descuento: <strong>- {formatCurrencyARS(quoteTotals.discountAmount)}</strong>
                    </span>
                    <span style={{ color: 'var(--acj-primary)', fontSize: 15 }}>
                      Total general: <strong>{formatCurrencyARS(quoteTotals.total)}</strong>
                    </span>
                  </div>

                  <div className="acj-field acj-form-full">
                    <label className="acj-label">Condiciones</label>
                    <textarea
                      className="acj-textarea"
                      value={conditions}
                      onChange={(e) => setConditions(e.target.value)}
                    />
                  </div>
                </>
              )}

              {docType === 'work_report' && (
                <>
                  <div className="acj-field">
                    <label className="acj-label">Fecha de realización</label>
                    <input
                      type="date"
                      className="acj-input"
                      value={reportPayload.execution_date}
                      onChange={(e) =>
                        setReportPayload({ ...reportPayload, execution_date: e.target.value })
                      }
                    />
                  </div>
                  <div className="acj-field acj-form-full">
                    <label className="acj-label">Descripción del trabajo</label>
                    <textarea
                      className="acj-textarea"
                      value={reportPayload.work_description}
                      onChange={(e) =>
                        setReportPayload({ ...reportPayload, work_description: e.target.value })
                      }
                    />
                  </div>
                  <div className="acj-field acj-form-full">
                    <label className="acj-label">Equipo o materiales utilizados</label>
                    <textarea
                      className="acj-textarea"
                      value={reportPayload.equipment_materials}
                      onChange={(e) =>
                        setReportPayload({
                          ...reportPayload,
                          equipment_materials: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className="acj-field acj-form-full">
                    <label className="acj-label">Trabajo ejecutado</label>
                    <textarea
                      className="acj-textarea"
                      value={reportPayload.executed_work}
                      onChange={(e) =>
                        setReportPayload({ ...reportPayload, executed_work: e.target.value })
                      }
                    />
                  </div>
                  <div className="acj-field">
                    <label className="acj-label">Pruebas realizadas</label>
                    <textarea
                      className="acj-textarea"
                      value={reportPayload.tests_performed}
                      onChange={(e) =>
                        setReportPayload({ ...reportPayload, tests_performed: e.target.value })
                      }
                    />
                  </div>
                  <div className="acj-field">
                    <label className="acj-label">Resultado</label>
                    <textarea
                      className="acj-textarea"
                      value={reportPayload.result}
                      onChange={(e) =>
                        setReportPayload({ ...reportPayload, result: e.target.value })
                      }
                    />
                  </div>
                  <div className="acj-field acj-form-full">
                    <label className="acj-label">Recomendaciones</label>
                    <textarea
                      className="acj-textarea"
                      value={reportPayload.recommendations}
                      onChange={(e) =>
                        setReportPayload({ ...reportPayload, recommendations: e.target.value })
                      }
                    />
                  </div>
                </>
              )}

              {docType === 'instruction' && (
                <>
                  <div className="acj-field acj-form-full">
                    <label className="acj-label">Objetivo</label>
                    <textarea
                      className="acj-textarea"
                      value={instrPayload.objective}
                      onChange={(e) =>
                        setInstrPayload({ ...instrPayload, objective: e.target.value })
                      }
                    />
                  </div>
                  <div className="acj-field acj-form-full">
                    <label className="acj-label">Materiales o herramientas</label>
                    <textarea
                      className="acj-textarea"
                      value={instrPayload.materials_tools}
                      onChange={(e) =>
                        setInstrPayload({ ...instrPayload, materials_tools: e.target.value })
                      }
                    />
                  </div>
                  <div className="acj-field acj-form-full">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <label className="acj-label">Procedimiento paso a paso (numeración automática)</label>
                      <button
                        type="button"
                        className="acj-btn acj-btn-secondary acj-btn-sm"
                        onClick={() =>
                          setInstrPayload((prev) => ({
                            ...prev,
                            steps: [
                              ...prev.steps,
                              { step_number: prev.steps.length + 1, text: '' },
                            ],
                          }))
                        }
                      >
                        <Plus size={14} /> Agregar paso
                      </button>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
                      {instrPayload.steps.map((st, idx) => (
                        <div key={idx} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <span
                            className="acj-badge acj-badge-primary"
                            style={{ minWidth: 32, justifyContent: 'center' }}
                          >
                            {idx + 1}
                          </span>
                          <input
                            type="text"
                            className="acj-input"
                            placeholder={`Describir paso ${idx + 1}...`}
                            value={st.text}
                            onChange={(e) => {
                              const next = [...instrPayload.steps];
                              next[idx].text = e.target.value;
                              setInstrPayload({ ...instrPayload, steps: next });
                            }}
                          />
                          <button
                            type="button"
                            className="acj-btn acj-btn-ghost acj-btn-sm"
                            style={{ color: 'var(--acj-danger)' }}
                            onClick={() =>
                              setInstrPayload((prev) => ({
                                ...prev,
                                steps:
                                  prev.steps.length > 1
                                    ? prev.steps
                                        .filter((_, i) => i !== idx)
                                        .map((s, i) => ({ ...s, step_number: i + 1 }))
                                    : prev.steps,
                              }))
                            }
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="acj-field">
                    <label className="acj-label">Advertencias</label>
                    <textarea
                      className="acj-textarea"
                      value={instrPayload.warnings}
                      onChange={(e) =>
                        setInstrPayload({ ...instrPayload, warnings: e.target.value })
                      }
                    />
                  </div>
                  <div className="acj-field">
                    <label className="acj-label">Recomendaciones</label>
                    <textarea
                      className="acj-textarea"
                      value={instrPayload.recommendations}
                      onChange={(e) =>
                        setInstrPayload({ ...instrPayload, recommendations: e.target.value })
                      }
                    />
                  </div>
                </>
              )}

                </div>
              </div>

              {/* Bloque 3: Observaciones */}
              <div className={styles.formGroup}>
                <div className={styles.groupHeader}>
                  <span className={styles.groupTitle}>3. Cierre y observaciones</span>
                </div>
                <div className="acj-field">
                  <label className="acj-label">Observaciones generales</label>
                  <textarea
                    className="acj-textarea"
                    value={observations}
                    onChange={(e) => setObservations(e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}

          {tab === 'preview' && settings && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className={styles.previewToolbar}>
                <div className={styles.previewModeSwitch}>
                  <button
                    type="button"
                    className={`${styles.previewModeBtn} ${
                      previewMode === 'editorial' ? styles.previewModeBtnActive : ''
                    }`}
                    onClick={() => setPreviewMode('editorial')}
                  >
                    Vista lectura
                  </button>
                  <button
                    type="button"
                    className={`${styles.previewModeBtn} ${
                      previewMode === 'pdf' ? styles.previewModeBtnActive : ''
                    }`}
                    onClick={() => {
                      setPreviewMode('pdf');
                      buildPdfPreview(previewVersion);
                    }}
                  >
                    Vista PDF real (A4)
                  </button>
                </div>

                {previewMode === 'pdf' && (
                  <button
                    type="button"
                    className="acj-btn acj-btn-secondary acj-btn-sm"
                    onClick={() => buildPdfPreview(previewVersion)}
                    disabled={generatingPreview}
                  >
                    <RefreshCw size={14} />{' '}
                    {generatingPreview ? 'Generando...' : 'Actualizar PDF'}
                  </button>
                )}
              </div>

              {previewVersion && (
                <div className="acj-alert acj-alert-info">
                  Estás viendo la versión histórica congelada{' '}
                  <strong>v{previewVersion.version_number}</strong> emitida el{' '}
                  {formatDateTimeAR(previewVersion.created_at)}. Su apariencia original se conserva
                  intacta.
                </div>
              )}

              {previewMode === 'editorial' ? (
                <DocumentPreview
                  docNumber={docRecord?.doc_number ?? 'BORRADOR'}
                  docType={docType}
                  title={title}
                  docDate={docDate}
                  status={previewVersion ? previewVersion.status_at_snapshot : status}
                  validUntil={docType === 'quote' ? validUntil : null}
                  clientName={selectedClient?.business_name}
                  clientAddress={
                    selectedClient
                      ? [selectedClient.address, selectedClient.city].filter(Boolean).join(', ')
                      : null
                  }
                  projectName={selectedProject?.name}
                  discountType={discountType}
                  discountValue={discountValue}
                  conditions={conditions}
                  observations={observations}
                  payload={
                    previewVersion
                      ? (previewVersion.doc_snapshot.payload as Record<string, unknown>)
                      : currentPayload()
                  }
                  items={
                    previewVersion
                      ? (previewVersion.items_snapshot as DocumentItem[])
                      : items.filter((i) => i.description.trim())
                  }
                  photos={previewVersion ? previewVersion.photos_snapshot : photos}
                  companySettings={settings}
                  logoUrl={logoUrl}
                  versionNumber={previewVersion?.version_number ?? docRecord?.current_version ?? 1}
                  snapshotVersion={previewVersion}
                />
              ) : generatingPreview ? (
                <LoadingSpinner label="Renderizando páginas A4..." />
              ) : pdfPreviewUrl ? (
                <>
                  <div className={styles.pdfFrameWrap}>
                    <iframe
                      title="Vista previa PDF real"
                      src={pdfPreviewUrl}
                      className={styles.pdfFrame}
                    />
                  </div>
                  <div className={styles.mobilePdfFallback}>
                    <p style={{ fontSize: 13, color: 'var(--acj-graphite)' }}>
                      En dispositivos móviles el visor embebido puede no estar disponible. Descargá el
                      PDF generado para revisar su paginación exacta.
                    </p>
                    <button
                      type="button"
                      className="acj-btn acj-btn-primary acj-btn-sm"
                      onClick={() => handleExportPdf(previewVersion)}
                      disabled={exporting}
                    >
                      <Download size={14} /> Descargar PDF
                    </button>
                  </div>
                </>
              ) : null}
            </div>
          )}

          {tab === 'media' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <h3 style={{ fontSize: 14.5, fontWeight: 700, marginBottom: 8 }}>
                  Registro fotográfico ({photos.length})
                </h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                  <input
                    type="text"
                    className="acj-input"
                    style={{ flex: 1, minWidth: 200 }}
                    placeholder="Descripción individual de la fotografía"
                    value={newPhotoCaption}
                    onChange={(e) => setNewPhotoCaption(e.target.value)}
                  />
                  <label className="acj-btn acj-btn-secondary acj-btn-sm" style={{ cursor: 'pointer' }}>
                    <Camera size={14} /> Tomar / Subir foto
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      capture="environment"
                      hidden
                      onChange={handleUploadPhoto}
                      disabled={saving}
                    />
                  </label>
                </div>

                {photos.length === 0 ? (
                  <p style={{ fontSize: 13, color: 'var(--acj-graphite-muted)' }}>
                    Todavía no se adjuntaron fotografías.
                  </p>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 12 }}>
                    {photos.map((ph) => (
                      <div
                        key={ph.id}
                        style={{
                          border: '1px solid var(--acj-border)',
                          borderRadius: 8,
                          overflow: 'hidden',
                          background: 'var(--acj-surface-subtle)',
                        }}
                      >
                        <SignedImage
                          bucket="document-files"
                          storagePath={ph.storage_path}
                          alt={ph.caption || ph.file_name}
                          style={{ width: '100%', height: 130, objectFit: 'cover', display: 'block' }}
                        />
                        <div style={{ padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                          <input
                            type="text"
                            className="acj-input"
                            style={{ padding: '5px 8px', fontSize: 12 }}
                            defaultValue={ph.caption || ''}
                            placeholder="Descripción..."
                            onBlur={(e) => updatePhotoCaption(ph.id, e.target.value)}
                          />
                          <button
                            type="button"
                            className="acj-btn acj-btn-ghost acj-btn-sm"
                            style={{ color: 'var(--acj-danger)', alignSelf: 'flex-end' }}
                            onClick={async () => {
                              await deleteDocumentPhoto(ph);
                              if (docRecord) {
                                const r = await fetchDocumentDetail(docRecord.id);
                                if (r) setPhotos(r.photos);
                              }
                            }}
                          >
                            <Trash2 size={13} /> Quitar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ borderTop: '1px solid var(--acj-border)', paddingTop: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <h3 style={{ fontSize: 14.5, fontWeight: 700 }}>Archivos adjuntos ({files.length})</h3>
                  <label className="acj-btn acj-btn-secondary acj-btn-sm" style={{ cursor: 'pointer' }}>
                    <Upload size={14} /> Adjuntar archivo
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.pdf,.docx,.xlsx"
                      hidden
                      onChange={handleUploadAttachment}
                      disabled={saving}
                    />
                  </label>
                </div>
                {files.length === 0 ? (
                  <p style={{ fontSize: 13, color: 'var(--acj-graphite-muted)' }}>Sin adjuntos.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {files.map((f) => (
                      <div
                        key={f.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '8px 10px',
                          borderRadius: 6,
                          border: '1px solid var(--acj-border)',
                          background: 'var(--acj-surface-subtle)',
                        }}
                      >
                        <button
                          type="button"
                          style={{
                            border: 'none',
                            background: 'transparent',
                            padding: 0,
                            color: 'var(--acj-primary)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                          }}
                          onClick={async () => {
                            const url = await getSignedFileUrl('document-files', f.storage_path);
                            window.open(url, '_blank', 'noopener,noreferrer');
                          }}
                        >
                          <Paperclip size={13} /> {f.file_name} ({formatFileSize(f.size_bytes)})
                        </button>
                        <button
                          type="button"
                          className="acj-btn acj-btn-ghost acj-btn-sm"
                          style={{ color: 'var(--acj-danger)' }}
                          onClick={async () => {
                            await deleteDocumentAttachment(f);
                            if (docRecord) {
                              const r = await fetchDocumentDetail(docRecord.id);
                              if (r) setFiles(r.files);
                            }
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'history' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {versions.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--acj-graphite-muted)' }}>
                  Todavía no hay versiones emitidas. Al emitir el documento se guarda una copia
                  inmutable con la identidad visual y datos vigentes en ese momento.
                </p>
              ) : (
                versions.map((v) => (
                  <div
                    key={v.id}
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
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong>Versión v{v.version_number}</strong>
                        <DocumentStatusBadge status={v.status_at_snapshot} />
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--acj-graphite-muted)', marginTop: 2 }}>
                        Emitida el {formatDateTimeAR(v.created_at)}
                        {v.author ? ` por ${v.author.full_name}` : ''}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        className="acj-btn acj-btn-secondary acj-btn-sm"
                        onClick={() => {
                          setPreviewVersion(v);
                          setPreviewMode('editorial');
                          setTab('preview');
                        }}
                      >
                        <Eye size={14} /> Ver snapshot
                      </button>
                      <button
                        type="button"
                        className="acj-btn acj-btn-secondary acj-btn-sm"
                        onClick={() => handleExportPdf(v)}
                      >
                        <Download size={14} /> PDF original
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
};
