import React from 'react';
import type {
  CompanySettings,
  DiscountType,
  DocumentPhoto,
  DocumentStatus,
  DocumentType,
  DocumentVersion,
  InstructionPayload,
  ProposedWorkPayload,
  QuotePayload,
  WorkReportPayload,
} from '@/types/database';
import { DOCUMENT_STATUS_LABELS, DOCUMENT_TYPE_LABELS } from '@/config/constants';
import { computeQuoteTotals } from '@/services/documentsService';
import { formatCurrencyARS, formatDateAR } from '@/utils/date';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { SignedImage } from '@/components/ui/SignedImage';

interface PreviewProps {
  docNumber: string;
  docType: DocumentType;
  title: string;
  docDate: string;
  status: DocumentStatus;
  validUntil?: string | null;
  clientName?: string | null;
  clientAddress?: string | null;
  projectName?: string | null;
  discountType: DiscountType;
  discountValue: number;
  conditions?: string | null;
  observations?: string | null;
  payload: Record<string, unknown>;
  items: Array<{
    item_category: 'material' | 'labor' | 'other';
    description: string;
    quantity: number;
    unit: string;
    unit_price: number;
  }>;
  photos?: DocumentPhoto[];
  companySettings: CompanySettings;
  logoUrl?: string | null;
  versionNumber?: number;
  snapshotVersion?: DocumentVersion | null;
}

export const DocumentPreview: React.FC<PreviewProps> = ({
  docNumber,
  docType,
  title,
  docDate,
  status,
  validUntil,
  clientName,
  clientAddress,
  projectName,
  discountType,
  discountValue,
  conditions,
  observations,
  payload,
  items,
  photos = [],
  companySettings,
  logoUrl,
  versionNumber = 1,
  snapshotVersion,
}) => {
  const appearance = snapshotVersion
    ? snapshotVersion.appearance_snapshot
    : {
        primary_color: companySettings.primary_color,
        accent_color: companySettings.accent_color,
        font_family: companySettings.font_family,
        pdf_header_text: companySettings.pdf_header_text,
        pdf_footer_text: companySettings.pdf_footer_text,
      };
  const company = snapshotVersion ? snapshotVersion.company_snapshot : companySettings;

  const totals = computeQuoteTotals(items, discountType, discountValue);

  const renderSection = (label: string, text?: string | null) => {
    if (!text || !text.trim()) return null;
    return (
      <div style={{ marginBottom: 14 }}>
        <div
          style={{
            fontSize: 12,
            fontWeight: 700,
            color: appearance.primary_color,
            textTransform: 'uppercase',
            letterSpacing: '0.03em',
            marginBottom: 4,
          }}
        >
          {label}
        </div>
        <div style={{ fontSize: 13.5, whiteSpace: 'pre-wrap', color: '#354052', lineHeight: 1.55 }}>
          {text}
        </div>
      </div>
    );
  };

  return (
    <div
      style={{
        background: '#FFFFFF',
        border: '1px solid var(--acj-border)',
        borderRadius: 10,
        overflow: 'hidden',
        fontFamily: `'${appearance.font_family}', sans-serif`,
        boxShadow: 'var(--acj-shadow-sm)',
      }}
    >
      {/* Barra superior institucional */}
      <div style={{ height: 5, background: appearance.primary_color }} />
      <div style={{ height: 3, background: appearance.accent_color }} />

      <div style={{ padding: '24px 26px' }}>
        {/* Encabezado */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: 16,
            paddingBottom: 16,
            borderBottom: '1px solid #DCE3EC',
            marginBottom: 18,
          }}
        >
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <BrandLogo
              logoUrl={snapshotVersion ? undefined : logoUrl}
              companyName={company.company_name || 'ACJ'}
              primaryColor={appearance.primary_color}
              accentColor={appearance.accent_color}
              size="md"
              showWordmark={false}
            />
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: '#354052' }}>
                {company.company_name || 'ACJ'}
              </div>
              <div style={{ fontSize: 11.5, color: '#5C687A' }}>
                {[company.legal_name, company.cuit ? `CUIT ${company.cuit}` : null]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
              <div style={{ fontSize: 11.5, color: '#5C687A' }}>
                {[company.address, company.city, company.province].filter(Boolean).join(', ')}
              </div>
              <div style={{ fontSize: 11.5, color: '#5C687A' }}>
                {[company.phone, company.email].filter(Boolean).join(' · ')}
              </div>
              {appearance.pdf_header_text && (
                <div style={{ fontSize: 11, color: '#657B72', marginTop: 2 }}>
                  {appearance.pdf_header_text}
                </div>
              )}
            </div>
          </div>

          <div
            style={{
              background: '#E9EEF4',
              padding: '10px 14px',
              borderRadius: 8,
              minWidth: 195,
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, color: appearance.primary_color }}>
              {DOCUMENT_TYPE_LABELS[docType].toUpperCase()}
            </div>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#354052', marginTop: 2 }}>
              {docNumber}
            </div>
            <div style={{ fontSize: 11.5, color: '#5C687A', marginTop: 3 }}>
              Fecha: {formatDateAR(docDate)} · v{versionNumber}
            </div>
            <div style={{ fontSize: 11.5, color: '#5C687A' }}>
              Estado: {DOCUMENT_STATUS_LABELS[status]}
            </div>
          </div>
        </div>

        {/* Título y cliente */}
        <h2 style={{ fontSize: 18, fontWeight: 700, color: '#354052', marginBottom: 12 }}>
          {title || 'Sin título'}
        </h2>

        {(clientName || projectName) && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: 12,
              padding: '10px 14px',
              background: '#F6F8FB',
              border: '1px solid #DCE3EC',
              borderRadius: 8,
              marginBottom: 18,
              fontSize: 12.5,
            }}
          >
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#5C687A' }}>CLIENTE</div>
              <div style={{ fontWeight: 600 }}>{clientName || 'Uso interno'}</div>
              {clientAddress && <div style={{ color: '#5C687A', fontSize: 11.5 }}>{clientAddress}</div>}
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#5C687A' }}>PROYECTO</div>
              <div style={{ fontWeight: 600 }}>{projectName || 'Sin proyecto vinculado'}</div>
              {validUntil && (
                <div style={{ color: '#5C687A', fontSize: 11.5 }}>
                  Válido hasta: {formatDateAR(validUntil)}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Contenido específico */}
        {docType === 'proposed_work' && (
          <>
            {renderSection(
              'Descripción de la situación',
              (payload as ProposedWorkPayload).situation_description
            )}
            {renderSection('Necesidad detectada', (payload as ProposedWorkPayload).detected_need)}
            {renderSection('Solución propuesta', (payload as ProposedWorkPayload).proposed_solution)}
            {renderSection('Trabajos previstos', (payload as ProposedWorkPayload).planned_works)}
          </>
        )}

        {docType === 'quote' && (
          <>
            {renderSection('Descripción del trabajo', (payload as QuotePayload).work_description)}
            {items.length > 0 && (
              <div style={{ overflowX: 'auto', marginBottom: 14 }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                  <thead>
                    <tr style={{ background: appearance.primary_color, color: '#FFFFFF' }}>
                      <th style={{ textAlign: 'left', padding: '8px 10px' }}>Categoría</th>
                      <th style={{ textAlign: 'left', padding: '8px 10px' }}>Descripción</th>
                      <th style={{ textAlign: 'right', padding: '8px 10px' }}>Cant.</th>
                      <th style={{ textAlign: 'right', padding: '8px 10px' }}>Precio unit.</th>
                      <th style={{ textAlign: 'right', padding: '8px 10px' }}>Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((it, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid #E9EEF4' }}>
                        <td style={{ padding: '8px 10px' }}>
                          {it.item_category === 'material'
                            ? 'Material'
                            : it.item_category === 'labor'
                            ? 'Mano de obra'
                            : 'Otro'}
                        </td>
                        <td style={{ padding: '8px 10px' }}>{it.description}</td>
                        <td style={{ padding: '8px 10px', textAlign: 'right' }}>
                          {it.quantity} {it.unit}
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'right' }}>
                          {formatCurrencyARS(it.unit_price)}
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 600 }}>
                          {formatCurrencyARS(it.quantity * it.unit_price)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 16 }}>
              <div
                style={{
                  minWidth: 230,
                  padding: '10px 14px',
                  background: '#F6F8FB',
                  border: '1px solid #DCE3EC',
                  borderRadius: 8,
                  fontSize: 13,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Subtotal:</span>
                  <span>{formatCurrencyARS(totals.subtotal)}</span>
                </div>
                {totals.discountAmount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#9E3F3F' }}>
                    <span>Descuento:</span>
                    <span>- {formatCurrencyARS(totals.discountAmount)}</span>
                  </div>
                )}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    marginTop: 6,
                    paddingTop: 6,
                    borderTop: '1px solid #DCE3EC',
                    fontWeight: 700,
                    fontSize: 14.5,
                    color: appearance.primary_color,
                  }}
                >
                  <span>TOTAL:</span>
                  <span>{formatCurrencyARS(totals.total)}</span>
                </div>
              </div>
            </div>

            {renderSection('Condiciones', conditions)}
          </>
        )}

        {docType === 'work_report' && (
          <>
            {(payload as WorkReportPayload).execution_date &&
              renderSection(
                'Fecha de realización',
                formatDateAR((payload as WorkReportPayload).execution_date)
              )}
            {renderSection('Descripción del trabajo', (payload as WorkReportPayload).work_description)}
            {renderSection(
              'Equipo o materiales utilizados',
              (payload as WorkReportPayload).equipment_materials
            )}
            {renderSection('Trabajo ejecutado', (payload as WorkReportPayload).executed_work)}
            {renderSection('Pruebas realizadas', (payload as WorkReportPayload).tests_performed)}
            {renderSection('Resultado', (payload as WorkReportPayload).result)}
            {renderSection('Recomendaciones', (payload as WorkReportPayload).recommendations)}
          </>
        )}

        {docType === 'instruction' && (
          <>
            {renderSection('Objetivo', (payload as InstructionPayload).objective)}
            {renderSection(
              'Materiales o herramientas',
              (payload as InstructionPayload).materials_tools
            )}
            {(payload as InstructionPayload).steps &&
              (payload as InstructionPayload).steps!.length > 0 && (
                <div style={{ marginBottom: 14 }}>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: appearance.primary_color,
                      textTransform: 'uppercase',
                      marginBottom: 6,
                    }}
                  >
                    Procedimiento paso a paso
                  </div>
                  <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 5 }}>
                    {(payload as InstructionPayload).steps!.map((st, i) => (
                      <li key={i} style={{ fontSize: 13.5, color: '#354052' }}>
                        {st.text}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            {renderSection('Advertencias', (payload as InstructionPayload).warnings)}
            {renderSection('Recomendaciones', (payload as InstructionPayload).recommendations)}
          </>
        )}

        {renderSection('Observaciones', observations)}

        {photos.length > 0 && (
          <div style={{ marginTop: 14 }}>
            <div
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: appearance.primary_color,
                textTransform: 'uppercase',
                marginBottom: 8,
              }}
            >
              Registro fotográfico
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 10 }}>
              {photos.map((ph) => (
                <div key={ph.id} style={{ border: '1px solid #DCE3EC', borderRadius: 6, overflow: 'hidden' }}>
                  <SignedImage
                    bucket="document-files"
                    storagePath={ph.storage_path}
                    alt={ph.caption || ph.file_name}
                    style={{ width: '100%', height: 120, objectFit: 'cover', display: 'block' }}
                  />
                  {ph.caption && (
                    <div style={{ padding: 6, fontSize: 11.5, color: '#5C687A' }}>{ph.caption}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Pie institucional */}
        <div
          style={{
            marginTop: 22,
            paddingTop: 10,
            borderTop: '1px solid #DCE3EC',
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            fontSize: 11,
            color: '#6B7787',
          }}
        >
          <span>{appearance.pdf_footer_text || company.company_name}</span>
          <span>Página 1 de 1</span>
        </div>
      </div>
    </div>
  );
};
