import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight,
  BookOpen,
  Check,
  ClipboardCheck,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Search,
  Share2,
  Trash2,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useCompany } from '@/contexts/CompanyContext';
import type { Client, DocumentRecord, DocumentType, Project } from '@/types/database';
import { DOCUMENT_TYPE_LABELS } from '@/config/constants';
import { fetchAllActiveClients } from '@/services/clientsService';
import {
  convertQuoteToProject,
  deleteDocument,
  disableDocumentShareLink,
  enableDocumentShareLink,
  fetchDocumentDetail,
  fetchDocuments,
} from '@/services/documentsService';
import { exportDocumentToPdf } from '@/services/pdfService';
import { fetchProjects } from '@/services/projectsService';
import { formatCurrencyARS, formatDateAR } from '@/utils/date';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { Modal } from '@/components/ui/Modal';
import { DocumentStatusBadge } from '@/components/ui/StatusBadge';
import { DocumentEditorModal } from '@/components/documents/DocumentEditorModal';

export const DocumentationPage: React.FC = () => {
  const { profile, isAdmin, isManager } = useAuth();
  const { settings } = useCompany();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [clients, setClients] = useState<Pick<Client, 'id' | 'business_name' | 'address' | 'city'>[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [category, setCategory] = useState<DocumentType | 'all'>('all');
  const [search, setSearch] = useState('');

  const [editorOpen, setEditorOpen] = useState(false);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [newDocType, setNewDocType] = useState<DocumentType>('proposed_work');
  const [initialProjectId, setInitialProjectId] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<DocumentRecord | null>(null);
  const [shareModalDoc, setShareModalDoc] = useState<DocumentRecord | null>(null);
  const [shareModalUrl, setShareModalUrl] = useState<string>('');
  const [copiedShare, setCopiedShare] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dData, cData, pData] = await Promise.all([
        fetchDocuments({ docType: category }),
        fetchAllActiveClients(),
        fetchProjects(),
      ]);
      setDocs(dData);
      setClients(cData);
      setProjects(pData);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [category]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    const docParam = searchParams.get('doc');
    const projParam = searchParams.get('proyecto');
    if (docParam) {
      setSelectedDocId(docParam);
      setEditorOpen(true);
    } else if (projParam) {
      setSelectedDocId(null);
      setNewDocType('work_report');
      setInitialProjectId(projParam);
      setEditorOpen(true);
    }
  }, [searchParams]);

  const openNewDoc = (type: DocumentType) => {
    setSelectedDocId(null);
    setNewDocType(type);
    setInitialProjectId('');
    setEditorOpen(true);
  };

  const openExistingDoc = (id: string) => {
    setSelectedDocId(id);
    setEditorOpen(true);
  };

  const closeEditor = () => {
    setEditorOpen(false);
    setSelectedDocId(null);
    if (searchParams.has('doc') || searchParams.has('proyecto')) {
      setSearchParams({});
    }
  };

  const handleQuickExport = async (doc: DocumentRecord) => {
    if (!settings) return;
    setBusy(true);
    try {
      const detail = await fetchDocumentDetail(doc.id);
      if (!detail) return;
      const latestSnap = detail.versions[0] ?? null;
      await exportDocumentToPdf({
        document: detail.document,
        items: detail.items,
        photos: detail.photos,
        companySettings: settings,
        snapshotVersion: doc.status !== 'draft' ? latestSnap : null,
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleShareDoc = async (doc: DocumentRecord) => {
    if (!profile) return;
    setBusy(true);
    setError(null);
    try {
      const res = await enableDocumentShareLink(doc, profile.id);
      setShareModalDoc({ ...doc, is_shared: true, share_code: res.share_code, share_slug: res.share_slug });
      setShareModalUrl(res.share_url);
      try {
        await navigator.clipboard.writeText(res.share_url);
        setCopiedShare(true);
        setTimeout(() => setCopiedShare(false), 2500);
      } catch {
        setCopiedShare(false);
      }
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !profile) return;
    setBusy(true);
    try {
      await deleteDocument(deleteTarget.id, deleteTarget.doc_number, profile.id);
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const q = search.trim().toLowerCase();
  const filtered = docs.filter((d) => {
    if (!q) return true;
    return (
      d.doc_number.toLowerCase().includes(q) ||
      d.title.toLowerCase().includes(q) ||
      (d.client?.business_name ?? '').toLowerCase().includes(q)
    );
  });

  const canCreateReports =
    isManager || profile?.permissions_override?.can_create_reports !== false;

  return (
    <div className="acj-page">
      <div className="acj-page-header">
        <div>
          <h1 className="acj-page-title">Documentación</h1>
          <p className="acj-page-subtitle">
            Trabajos propuestos, presupuestos, reportes de trabajo e instructivos con exportación PDF
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {isManager && (
            <>
              <button
                type="button"
                className="acj-btn acj-btn-secondary acj-btn-sm"
                onClick={() => openNewDoc('proposed_work')}
              >
                <FileCheck2 size={15} /> Trabajo propuesto
              </button>
              <button
                type="button"
                className="acj-btn acj-btn-primary acj-btn-sm"
                onClick={() => openNewDoc('quote')}
              >
                <FileSpreadsheet size={15} /> Nuevo presupuesto
              </button>
              <button
                type="button"
                className="acj-btn acj-btn-secondary acj-btn-sm"
                onClick={() => openNewDoc('instruction')}
              >
                <BookOpen size={15} /> Instructivo
              </button>
            </>
          )}
          {canCreateReports && (
            <button
              type="button"
              className="acj-btn acj-btn-secondary acj-btn-sm"
              onClick={() => openNewDoc('work_report')}
            >
              <ClipboardCheck size={15} /> Reporte de trabajo
            </button>
          )}
        </div>
      </div>

      {/* Categorías y buscador */}
      <div className="acj-card acj-card-padded" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="acj-tabs">
          <button
            type="button"
            className={`acj-tab ${category === 'all' ? 'acj-tab-active' : ''}`}
            onClick={() => setCategory('all')}
          >
            Todos
          </button>
          {(Object.keys(DOCUMENT_TYPE_LABELS) as DocumentType[]).map((dt) => (
            <button
              key={dt}
              type="button"
              className={`acj-tab ${category === dt ? 'acj-tab-active' : ''}`}
              onClick={() => setCategory(dt)}
            >
              {DOCUMENT_TYPE_LABELS[dt]}
            </button>
          ))}
        </div>

        <div style={{ position: 'relative', maxWidth: 420 }}>
          <Search
            size={15}
            style={{
              position: 'absolute',
              left: 11,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--acj-graphite-muted)',
            }}
          />
          <input
            type="search"
            className="acj-input"
            style={{ paddingLeft: 34 }}
            placeholder="Buscar por número, título o cliente..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {error && <div className="acj-alert acj-alert-error">{error}</div>}

      {loading ? (
        <LoadingSpinner label="Cargando documentos..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No hay documentos en esta categoría"
          description="Creá trabajos propuestos, presupuestos, reportes de trabajo o instructivos con numeración automática y exportación en PDF."
          actionLabel={isManager ? 'Crear documento' : canCreateReports ? 'Crear reporte de trabajo' : undefined}
          onAction={
            isManager
              ? () => openNewDoc(category === 'all' ? 'proposed_work' : category)
              : canCreateReports
              ? () => openNewDoc('work_report')
              : undefined
          }
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filtered.map((doc) => (
            <div
              key={doc.id}
              className="acj-card"
              style={{
                padding: 16,
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <div style={{ minWidth: 240, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className="acj-badge acj-badge-neutral">{doc.doc_number}</span>
                  <span className="acj-badge acj-badge-sage">
                    {DOCUMENT_TYPE_LABELS[doc.doc_type]}
                  </span>
                  <DocumentStatusBadge status={doc.status} />
                </div>
                <button
                  type="button"
                  style={{
                    border: 'none',
                    background: 'transparent',
                    padding: 0,
                    marginTop: 6,
                    fontSize: 15,
                    fontWeight: 700,
                    color: 'var(--acj-primary)',
                    textAlign: 'left',
                  }}
                  onClick={() => openExistingDoc(doc.id)}
                >
                  {doc.title}
                </button>
                <div style={{ fontSize: 12.5, color: 'var(--acj-graphite-muted)', marginTop: 3 }}>
                  {doc.client?.business_name ?? 'Uso interno'}
                  {doc.project ? ` · ${doc.project.name}` : ''}
                  {` · Fecha: ${formatDateAR(doc.doc_date)} · v${doc.current_version}`}
                  {doc.doc_type === 'quote' ? ` · Total: ${formatCurrencyARS(doc.total, doc.currency)}` : ''}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                {doc.doc_type === 'quote' &&
                  doc.status === 'approved' &&
                  !doc.converted_project_id &&
                  isManager && (
                    <button
                      type="button"
                      className="acj-btn acj-btn-secondary acj-btn-sm"
                      onClick={async () => {
                        if (!profile) return;
                        setBusy(true);
                        try {
                          const pid = await convertQuoteToProject(doc, profile.id, profile.id);
                          navigate(`/proyectos/${pid}`);
                        } catch (err) {
                          setError((err as Error).message);
                        } finally {
                          setBusy(false);
                        }
                      }}
                      disabled={busy}
                    >
                      <ArrowUpRight size={14} /> Crear proyecto
                    </button>
                  )}

                <button
                  type="button"
                  className="acj-btn acj-btn-secondary acj-btn-sm"
                  onClick={() => openExistingDoc(doc.id)}
                >
                  <Edit3 size={14} />
                  Abrir / Editar
                </button>

                <button
                  type="button"
                  className="acj-btn acj-btn-secondary acj-btn-sm"
                  onClick={() => handleShareDoc(doc)}
                  disabled={busy}
                >
                  <Share2 size={14} /> Compartir
                </button>

                <button
                  type="button"
                  className="acj-btn acj-btn-secondary acj-btn-sm"
                  onClick={() => handleQuickExport(doc)}
                  disabled={busy}
                >
                  <Download size={14} /> PDF
                </button>

                {isAdmin && (
                  <button
                    type="button"
                    className="acj-btn acj-btn-ghost acj-btn-sm"
                    style={{ color: 'var(--acj-danger)' }}
                    onClick={() => setDeleteTarget(doc)}
                    aria-label="Eliminar documento"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <DocumentEditorModal
        open={editorOpen}
        documentId={selectedDocId}
        initialDocType={newDocType}
        initialProjectId={initialProjectId}
        clients={clients}
        projects={projects}
        onClose={closeEditor}
        onSaved={loadAll}
        onProjectCreated={(pid) => {
          closeEditor();
          navigate(`/proyectos/${pid}`);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Eliminar documento"
        message={`¿Seguro que querés eliminar el documento ${deleteTarget?.doc_number} ("${deleteTarget?.title}")?`}
        loading={busy}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <Modal
        open={Boolean(shareModalDoc)}
        title="Enlace compartido de solo lectura"
        subtitle={shareModalDoc ? `${shareModalDoc.doc_number} — ${shareModalDoc.title}` : undefined}
        onClose={() => setShareModalDoc(null)}
        maxWidth={560}
        footer={
          <>
            {shareModalDoc && (
              <button
                type="button"
                className="acj-btn acj-btn-ghost"
                style={{ color: 'var(--acj-danger)' }}
                onClick={async () => {
                  if (!profile) return;
                  setBusy(true);
                  try {
                    await disableDocumentShareLink(
                      shareModalDoc.id,
                      shareModalDoc.doc_number,
                      profile.id
                    );
                    setShareModalDoc(null);
                    await loadAll();
                  } catch (err) {
                    setError((err as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
                disabled={busy}
              >
                Desactivar enlace
              </button>
            )}
            <button
              type="button"
              className="acj-btn acj-btn-secondary"
              onClick={() => setShareModalDoc(null)}
            >
              Cerrar
            </button>
          </>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ fontSize: 13, color: 'var(--acj-graphite-muted)' }}>
            El cliente puede consultar el documento y descargar su PDF desde este enlace, sin
            posibilidad de edición ni acceso a la plataforma interna.
          </p>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              type="text"
              className="acj-input"
              style={{ flex: 1, minWidth: 220 }}
              readOnly
              value={shareModalUrl}
              onClick={(e) => (e.target as HTMLInputElement).select()}
            />
            <button
              type="button"
              className="acj-btn acj-btn-primary acj-btn-sm"
              onClick={async () => {
                await navigator.clipboard.writeText(shareModalUrl);
                setCopiedShare(true);
                setTimeout(() => setCopiedShare(false), 2500);
              }}
            >
              {copiedShare ? <Check size={14} /> : <Copy size={14} />}
              {copiedShare ? 'Copiado' : 'Copiar'}
            </button>
            <a
              href={shareModalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="acj-btn acj-btn-secondary acj-btn-sm"
            >
              <ExternalLink size={14} /> Abrir
            </a>
          </div>
        </div>
      </Modal>
    </div>
  );
};
