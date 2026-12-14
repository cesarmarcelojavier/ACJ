import React, { useEffect, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { Download, FileWarning, Lock, Printer } from 'lucide-react';
import type { CompanySettings, DocumentRecord } from '@/types/database';
import {
  fetchSharedDocumentBySlug,
  type SharedDocumentPublicData,
} from '@/services/documentsService';
import { exportDocumentToPdf } from '@/services/pdfService';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { DocumentPreview } from '@/components/documents/DocumentPreview';

export const SharedDocumentPage: React.FC = () => {
  const { shareSlug } = useParams<{ shareSlug: string }>();
  const [data, setData] = useState<SharedDocumentPublicData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const isShareSlugPattern = Boolean(shareSlug && /-[a-z0-9]{5}$/i.test(shareSlug));

  useEffect(() => {
    if (!shareSlug || !isShareSlugPattern) {
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);
    fetchSharedDocumentBySlug(shareSlug)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError((err as Error).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [shareSlug, isShareSlugPattern]);

  if (!isShareSlugPattern) {
    return <Navigate to="/" replace />;
  }

  if (loading) {
    return <LoadingSpinner fullScreen label="Cargando documento..." />;
  }

  if (error || !data) {
    return (
      <div
        style={{
          minHeight: '100vh',
          background: 'var(--acj-surface-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 20,
        }}
      >
        <div
          className="acj-card"
          style={{
            maxWidth: 460,
            width: '100%',
            padding: '32px 24px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <BrandLogo size="sm" />
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: 12,
              background: 'var(--acj-light-gray)',
              color: 'var(--acj-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginTop: 8,
            }}
          >
            <FileWarning size={24} />
          </div>
          <h1 style={{ fontSize: 18, fontWeight: 700, color: 'var(--acj-graphite)' }}>
            Documento no disponible
          </h1>
          <p style={{ fontSize: 13.5, color: 'var(--acj-graphite-muted)' }}>
            {error ||
              'Este enlace no existe o fue desactivado por el emisor. Solicitá un nuevo enlace al equipo de ACJ.'}
          </p>
        </div>
      </div>
    );
  }

  const companySettings: CompanySettings = {
    id: 'shared',
    company_name: data.company.company_name || 'ACJ',
    legal_name: data.company.legal_name,
    cuit: data.company.cuit,
    email: data.company.email,
    phone: data.company.phone,
    address: data.company.address,
    city: data.company.city,
    province: data.company.province,
    website: data.company.website,
    logo_storage_path: null,
    primary_color: data.appearance.primary_color || '#294E79',
    secondary_color: data.appearance.secondary_color || '#657B72',
    accent_color: data.appearance.accent_color || '#D5A66D',
    font_family: data.appearance.font_family || 'Inter',
    pdf_header_text: data.appearance.pdf_header_text,
    pdf_footer_text: data.appearance.pdf_footer_text,
    timezone: 'America/Argentina/Buenos_Aires',
    quote_prefix: 'PRE',
    proposed_work_prefix: 'TP',
    report_prefix: 'REP',
    instruction_prefix: 'INS',
    default_quote_validity_days: 15,
    default_quote_conditions: null,
    created_at: '',
    updated_at: '',
  };

  const docForPdf: DocumentRecord = {
    ...data.document,
    client: data.client
      ? {
          id: '',
          business_name: data.client.business_name,
          cuit: null,
          address: data.client.address,
          city: data.client.city,
          province: data.client.province,
          phone: null,
          email: null,
        }
      : null,
    project: data.project ? { id: '', name: data.project.name } : null,
  };

  const handleDownloadPdf = async () => {
    setExporting(true);
    try {
      await exportDocumentToPdf({
        document: docForPdf,
        items: data.items,
        photos: data.photos,
        companySettings,
        snapshotVersion: null,
        logoSignedUrl: data.appearance.logo_signed_url ?? null,
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'var(--acj-surface-subtle)',
        padding: '24px 16px 40px',
      }}
    >
      <div style={{ maxWidth: 920, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <style>{`@media print { .acj-no-print { display: none !important; } }`}</style>
        <div
          className="acj-card acj-no-print"
          style={{
            padding: '12px 16px',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--acj-graphite-muted)' }}>
            <Lock size={15} color="var(--acj-primary)" />
            <span>Documento compartido en modo <strong>solo lectura</strong> para cliente</span>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="acj-btn acj-btn-secondary acj-btn-sm"
              onClick={() => window.print()}
            >
              <Printer size={14} /> Imprimir
            </button>
            <button
              type="button"
              className="acj-btn acj-btn-primary acj-btn-sm"
              onClick={handleDownloadPdf}
              disabled={exporting}
            >
              <Download size={14} /> {exporting ? 'Generando PDF...' : 'Descargar PDF'}
            </button>
          </div>
        </div>

        <DocumentPreview
          docNumber={data.document.doc_number}
          docType={data.document.doc_type}
          title={data.document.title}
          docDate={data.document.doc_date}
          status={data.document.status}
          validUntil={data.document.valid_until}
          clientName={data.client?.business_name}
          clientAddress={
            data.client
              ? [data.client.address, data.client.city, data.client.province].filter(Boolean).join(', ')
              : null
          }
          projectName={data.project?.name}
          discountType={data.document.discount_type}
          discountValue={Number(data.document.discount_value || 0)}
          conditions={data.document.conditions}
          observations={data.document.observations}
          payload={(data.document.payload ?? {}) as Record<string, unknown>}
          items={data.items}
          photos={data.photos}
          companySettings={companySettings}
          logoUrl={data.appearance.logo_signed_url ?? undefined}
          versionNumber={data.document.current_version}
        />
      </div>
    </div>
  );
};
