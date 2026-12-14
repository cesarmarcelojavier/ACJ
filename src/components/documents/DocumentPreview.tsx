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
import { parseStructuredText } from '@/services/pdf/pdfLayout';
import { formatCurrencyARS, formatDateAR } from '@/utils/date';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { SignedImage } from '@/components/ui/SignedImage';
import styles from './DocumentPreview.module.css';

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

function renderStructuredProse(raw: string, primaryColor: string) {
  const blocks = parseStructuredText(raw);
  return (
    <div className={styles.prose}>
      {blocks.map((block, idx) => {
        if (block.kind === 'bullet') {
          return (
            <div key={idx} className={styles.bulletRow}>
              <span className={styles.bulletDot} />
              <span>{block.text}</span>
            </div>
          );
        }
        if (block.kind === 'numbered') {
          return (
            <div key={idx} className={styles.bulletRow}>
              <span className={styles.numberedMarker} style={{ color: primaryColor }}>
                {block.marker}
              </span>
              <span>{block.text}</span>
            </div>
          );
        }
        return <p key={idx}>{block.text}</p>;
      })}
    </div>
  );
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

  const primaryColor =
    !appearance.primary_color || appearance.primary_color.toUpperCase() === '#294E79'
      ? '#263D59'
      : appearance.primary_color;

  const totals = computeQuoteTotals(items, discountType, discountValue);

  const renderSection = (label: string, text?: string | null) => {
    if (!text || !text.trim()) return null;
    return (
      <section className={styles.section}>
        <div className={styles.sectionTitle} style={{ color: primaryColor }}>
          {label}
        </div>
        {renderStructuredProse(text, primaryColor)}
      </section>
    );
  };

  const renderCallout = (
    label: string,
    text: string | null | undefined,
    tone: 'blue' | 'success' | 'warning' | 'neutral'
  ) => {
    if (!text || !text.trim()) return null;
    const toneClass =
      tone === 'success'
        ? styles.calloutSuccess
        : tone === 'warning'
        ? styles.calloutWarning
        : tone === 'neutral'
        ? styles.calloutNeutral
        : styles.calloutBlue;
    const headingColor =
      tone === 'success'
        ? '#3E6B58'
        : tone === 'warning'
        ? '#9C6D34'
        : tone === 'neutral'
        ? primaryColor
        : '#2C6491';

    return (
      <section className={`${styles.callout} ${toneClass}`}>
        <div className={styles.calloutHeading} style={{ color: headingColor }}>
          {label}
        </div>
        {renderStructuredProse(text, primaryColor)}
      </section>
    );
  };

  // Metadatos reales disponibles (sin campos vacíos)
  const metaItems: Array<{ label: string; value: string }> = [];
  if (clientName) metaItems.push({ label: 'Cliente', value: clientName });
  if (clientAddress) metaItems.push({ label: 'Ubicación / Domicilio', value: clientAddress });
  if (projectName) metaItems.push({ label: 'Proyecto / Referencia', value: projectName });
  if (docType === 'work_report') {
    const execDate = (payload as WorkReportPayload)?.execution_date;
    if (execDate) metaItems.push({ label: 'Fecha de realización', value: formatDateAR(execDate) });
  }
  if (docType === 'quote' && validUntil) {
    metaItems.push({ label: 'Validez del presupuesto', value: formatDateAR(validUntil) });
  }

  return (
    <div
      className={styles.sheet}
      style={{ fontFamily: `'${appearance.font_family}', sans-serif` }}
    >
      <div className={styles.topRulePrimary} style={{ background: primaryColor }} />
      <div className={styles.topRuleSecondary} />

      <div className={styles.inner}>
        {/* Encabezado */}
        <header className={styles.header}>
          <div className={styles.companyBlock}>
            <BrandLogo
              logoUrl={snapshotVersion ? undefined : logoUrl}
              companyName={company.company_name || 'ACJ'}
              primaryColor={primaryColor}
              accentColor={appearance.accent_color}
              size="md"
              showWordmark={false}
            />
            <div>
              <div className={styles.companyName}>{company.company_name || 'ACJ'}</div>
              {(company.legal_name || company.cuit) && (
                <div className={styles.companyMeta}>
                  {[company.legal_name, company.cuit ? `CUIT ${company.cuit}` : null]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              )}
              {(company.address || company.city || company.province) && (
                <div className={styles.companyMeta}>
                  {[company.address, company.city, company.province].filter(Boolean).join(', ')}
                </div>
              )}
              {(company.phone || company.email || company.website) && (
                <div className={styles.companyMeta}>
                  {[company.phone, company.email, company.website].filter(Boolean).join(' · ')}
                </div>
              )}
              {appearance.pdf_header_text && (
                <div className={styles.headerSubtitle}>{appearance.pdf_header_text}</div>
              )}
            </div>
          </div>

          <div className={styles.docBadge}>
            <div className={styles.docBadgeType} style={{ color: primaryColor }}>
              {DOCUMENT_TYPE_LABELS[docType]}
            </div>
            <div className={styles.docBadgeNumber}>{docNumber}</div>
            <div className={styles.docBadgeMeta}>
              Fecha: {formatDateAR(docDate)} · v{versionNumber}
            </div>
            <div className={styles.docBadgeMeta}>Estado: {DOCUMENT_STATUS_LABELS[status]}</div>
          </div>
        </header>

        {/* Título */}
        <h2 className={styles.title}>{title || 'Sin título'}</h2>

        {/* Identificación dinámica */}
        {metaItems.length > 0 && (
          <div
            className={styles.metaGrid}
            style={{ borderLeftColor: primaryColor }}
          >
            {metaItems.map((m, i) => (
              <div key={i}>
                <div className={styles.metaLabel}>{m.label}</div>
                <div className={styles.metaValue}>{m.value}</div>
              </div>
            ))}
          </div>
        )}

        {/* Cuerpo diferenciado por categoría */}
        {docType === 'proposed_work' && (
          <>
            {renderSection(
              'Descripción de la situación',
              (payload as ProposedWorkPayload).situation_description
            )}
            {renderSection('Necesidad detectada', (payload as ProposedWorkPayload).detected_need)}
            {renderCallout(
              'Solución propuesta',
              (payload as ProposedWorkPayload).proposed_solution,
              'blue'
            )}
            {renderSection('Trabajos previstos', (payload as ProposedWorkPayload).planned_works)}
          </>
        )}

        {docType === 'quote' && (
          <>
            {renderSection('Descripción del trabajo', (payload as QuotePayload).work_description)}
            {items.length > 0 && (
              <div className={styles.tableWrap}>
                <table className={styles.quoteTable}>
                  <thead>
                    <tr style={{ background: primaryColor }}>
                      <th>Categoría</th>
                      <th>Descripción</th>
                      <th style={{ textAlign: 'right' }}>Cant.</th>
                      <th style={{ textAlign: 'right' }}>Precio unit.</th>
                      <th style={{ textAlign: 'right' }}>Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((it, idx) => (
                      <tr key={idx}>
                        <td>
                          {it.item_category === 'material'
                            ? 'Material'
                            : it.item_category === 'labor'
                            ? 'Mano de obra'
                            : 'Otro'}
                        </td>
                        <td>{it.description}</td>
                        <td style={{ textAlign: 'right' }}>
                          {it.quantity} {it.unit}
                        </td>
                        <td style={{ textAlign: 'right' }}>{formatCurrencyARS(it.unit_price)}</td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>
                          {formatCurrencyARS(it.quantity * it.unit_price)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className={styles.totalsWrap}>
              <div className={styles.totalsBox}>
                <div className={styles.totalsRow}>
                  <span>Subtotal</span>
                  <span>{formatCurrencyARS(totals.subtotal)}</span>
                </div>
                {totals.discountAmount > 0 && (
                  <div className={styles.totalsRow} style={{ color: '#9E3F3F' }}>
                    <span>Descuento</span>
                    <span>- {formatCurrencyARS(totals.discountAmount)}</span>
                  </div>
                )}
                <div className={styles.totalsGrand} style={{ color: primaryColor }}>
                  <span>TOTAL</span>
                  <span>{formatCurrencyARS(totals.total)}</span>
                </div>
              </div>
            </div>

            {renderCallout('Condiciones comerciales', conditions, 'neutral')}
          </>
        )}

        {docType === 'work_report' && (
          <>
            {renderSection('Descripción del trabajo', (payload as WorkReportPayload).work_description)}
            {renderSection(
              'Equipo o materiales utilizados',
              (payload as WorkReportPayload).equipment_materials
            )}
            {renderSection('Trabajo ejecutado', (payload as WorkReportPayload).executed_work)}
            {renderSection('Pruebas realizadas', (payload as WorkReportPayload).tests_performed)}
            {renderCallout(
              'Resultado de la intervención',
              (payload as WorkReportPayload).result,
              'success'
            )}
            {renderCallout(
              'Recomendaciones técnicas',
              (payload as WorkReportPayload).recommendations,
              'blue'
            )}
          </>
        )}

        {docType === 'instruction' && (
          <>
            {renderCallout('Objetivo', (payload as InstructionPayload).objective, 'blue')}
            {renderSection(
              'Materiales o herramientas',
              (payload as InstructionPayload).materials_tools
            )}
            {(payload as InstructionPayload).steps &&
              (payload as InstructionPayload).steps!.length > 0 && (
                <section className={styles.section}>
                  <div className={styles.sectionTitle} style={{ color: primaryColor }}>
                    Procedimiento paso a paso
                  </div>
                  <div className={styles.stepList}>
                    {(payload as InstructionPayload).steps!.map((st, i) => (
                      <div key={i} className={styles.stepRow}>
                        <span className={styles.stepBadge} style={{ color: primaryColor }}>
                          {st.step_number || i + 1}
                        </span>
                        <span style={{ fontSize: 13.5, lineHeight: 1.55 }}>{st.text}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            {renderCallout(
              'Advertencias de seguridad',
              (payload as InstructionPayload).warnings,
              'warning'
            )}
            {renderSection('Recomendaciones', (payload as InstructionPayload).recommendations)}
          </>
        )}

        {renderSection('Observaciones', observations)}

        {photos.length > 0 && (
          <section className={styles.section}>
            <div className={styles.sectionTitle} style={{ color: primaryColor }}>
              Registro fotográfico
            </div>
            <div className={styles.photoGrid}>
              {photos.map((ph) => (
                <div key={ph.id} className={styles.photoCard}>
                  <div className={styles.photoStage}>
                    {ph.signed_url ? (
                      <img
                        src={ph.signed_url}
                        alt={ph.caption || ph.file_name}
                        style={{
                          maxWidth: '100%',
                          maxHeight: '100%',
                          objectFit: 'contain',
                          display: 'block',
                        }}
                      />
                    ) : (
                      <SignedImage
                        bucket="document-files"
                        storagePath={ph.storage_path}
                        alt={ph.caption || ph.file_name}
                        style={{
                          maxWidth: '100%',
                          maxHeight: '100%',
                          objectFit: 'contain',
                          display: 'block',
                        }}
                      />
                    )}
                  </div>
                  {ph.caption && <div className={styles.photoCaption}>{ph.caption}</div>}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Pie institucional */}
        <footer className={styles.footer}>
          <span>{appearance.pdf_footer_text || company.company_name || 'ACJ'}</span>
          <span>
            {docNumber} · {company.company_name || 'ACJ'}
          </span>
        </footer>
      </div>
    </div>
  );
};
