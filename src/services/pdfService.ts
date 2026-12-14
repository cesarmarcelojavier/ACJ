import autoTable from 'jspdf-autotable';
import type {
  CompanySettings,
  DocumentItem,
  DocumentPhoto,
  DocumentRecord,
  DocumentVersion,
  InstructionPayload,
  ProposedWorkPayload,
  QuotePayload,
  WorkReportPayload,
} from '@/types/database';
import { DOCUMENT_STATUS_LABELS, DOCUMENT_TYPE_LABELS } from '@/config/constants';
import { formatCurrencyARS, formatDateAR, formatDateTimeAR } from '@/utils/date';
import { computeQuoteTotals } from './documentsService';
import { fetchStorageImageAsDataUrl, fetchUrlAsDataUrl } from './storageService';
import {
  PdfDocumentBuilder,
  type LoadedImageAsset,
  type MetadataField,
} from './pdf/pdfLayout';
import { buildPdfPalette, mapPdfFont, PDF_GEOMETRY } from './pdf/pdfTheme';

async function fetchPublicLogoAsDataUrl(): Promise<LoadedImageAsset | null> {
  try {
    const res = await fetch('/acj-logo.jpg');
    if (!res.ok) return null;
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error('Error leyendo logotipo'));
      reader.readAsDataURL(blob);
    });
    return { dataUrl, format: 'JPEG' };
  } catch {
    return null;
  }
}

export interface PdfExportOptions {
  document: DocumentRecord;
  items: DocumentItem[];
  photos: DocumentPhoto[];
  companySettings: CompanySettings;
  snapshotVersion?: DocumentVersion | null;
  logoSignedUrl?: string | null;
}

export async function generateDocumentPdfBlob(
  options: PdfExportOptions
): Promise<{ blob: Blob; filename: string }> {
  const { document: doc, items, photos, companySettings, snapshotVersion } = options;

  // Respetar snapshot histórico cuando se exporta una versión emitida
  const effectiveDoc = snapshotVersion
    ? ({ ...doc, ...snapshotVersion.doc_snapshot } as DocumentRecord)
    : doc;
  const effectiveItems = snapshotVersion ? snapshotVersion.items_snapshot : items;
  const effectivePhotos = snapshotVersion ? snapshotVersion.photos_snapshot : photos;
  const appearance = snapshotVersion
    ? snapshotVersion.appearance_snapshot
    : {
        primary_color: companySettings.primary_color,
        secondary_color: companySettings.secondary_color,
        accent_color: companySettings.accent_color,
        font_family: companySettings.font_family,
        pdf_header_text: companySettings.pdf_header_text,
        pdf_footer_text: companySettings.pdf_footer_text,
        logo_storage_path: companySettings.logo_storage_path,
      };
  const company = snapshotVersion
    ? snapshotVersion.company_snapshot
    : {
        company_name: companySettings.company_name,
        legal_name: companySettings.legal_name,
        cuit: companySettings.cuit,
        email: companySettings.email,
        phone: companySettings.phone,
        address: companySettings.address,
        city: companySettings.city,
        province: companySettings.province,
        website: companySettings.website,
      };

  const palette = buildPdfPalette(appearance.primary_color, appearance.accent_color);
  const pdfFont = mapPdfFont(appearance.font_family);
  const builder = new PdfDocumentBuilder(palette, pdfFont);

  // Cargar logotipo personalizado o predeterminado ACJ
  const storageLogo = options.logoSignedUrl
    ? await fetchUrlAsDataUrl(options.logoSignedUrl)
    : appearance.logo_storage_path
      ? await fetchStorageImageAsDataUrl('company-assets', appearance.logo_storage_path)
      : null;
  const logoImage = storageLogo ?? (await fetchPublicLogoAsDataUrl());

  // Título editorial
  builder.drawDocumentTitle(effectiveDoc.title);

  // Grilla dinámica de identificación (únicamente datos reales disponibles)
  const metadataFields: MetadataField[] = [];
  if (effectiveDoc.client?.business_name) {
    metadataFields.push({ label: 'Cliente', value: effectiveDoc.client.business_name });
  }
  const clientAddress = effectiveDoc.client
    ? [effectiveDoc.client.address, effectiveDoc.client.city, effectiveDoc.client.province]
        .filter(Boolean)
        .join(', ')
    : '';
  if (clientAddress) {
    metadataFields.push({ label: 'Ubicación / Domicilio', value: clientAddress });
  }
  if (effectiveDoc.project?.name) {
    metadataFields.push({ label: 'Proyecto / Referencia', value: effectiveDoc.project.name });
  }
  if (effectiveDoc.doc_type === 'work_report') {
    const execDate = (effectiveDoc.payload as WorkReportPayload | undefined)?.execution_date;
    if (execDate) {
      metadataFields.push({ label: 'Fecha de realización', value: formatDateAR(execDate) });
    }
  }
  if (effectiveDoc.doc_type === 'quote' && effectiveDoc.valid_until) {
    metadataFields.push({
      label: 'Validez del presupuesto',
      value: formatDateAR(effectiveDoc.valid_until),
    });
  }
  builder.drawMetadataGrid(metadataFields);

  // Composición diferenciada según categoría documental
  if (effectiveDoc.doc_type === 'proposed_work') {
    const p = (effectiveDoc.payload ?? {}) as ProposedWorkPayload;
    builder.addSection('Descripción de la situación', p.situation_description);
    builder.addSection('Necesidad detectada', p.detected_need);
    builder.addCallout('Solución propuesta', p.proposed_solution, 'blue');
    builder.addSection('Trabajos previstos', p.planned_works);
  } else if (effectiveDoc.doc_type === 'quote') {
    const p = (effectiveDoc.payload ?? {}) as QuotePayload;
    builder.addSection('Descripción del trabajo', p.work_description);

    if (effectiveItems.length > 0) {
      builder.ensureSpace(28);
      autoTable(builder.pdf, {
        startY: builder.cursorY,
        margin: {
          left: builder.margin,
          right: builder.margin,
          top: PDF_GEOMETRY.topPageCont,
          bottom: PDF_GEOMETRY.bottomMargin,
        },
        rowPageBreak: 'avoid',
        headStyles: {
          fillColor: palette.primary,
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 8.4,
          cellPadding: { top: 3, right: 3, bottom: 3, left: 3 },
        },
        bodyStyles: {
          fontSize: 8.6,
          textColor: palette.textPrimary,
          cellPadding: { top: 2.8, right: 3, bottom: 2.8, left: 3 },
          lineColor: palette.border,
          lineWidth: 0.15,
        },
        alternateRowStyles: {
          fillColor: palette.surface,
        },
        head: [['Categoría', 'Descripción', 'Cant.', 'Unid.', 'Precio Unit.', 'Subtotal']],
        body: effectiveItems.map((it) => [
          it.item_category === 'material'
            ? 'Material'
            : it.item_category === 'labor'
            ? 'Mano de obra'
            : 'Otro',
          it.description,
          String(it.quantity),
          it.unit,
          formatCurrencyARS(it.unit_price, effectiveDoc.currency),
          formatCurrencyARS(it.subtotal, effectiveDoc.currency),
        ]),
        columnStyles: {
          0: { cellWidth: 25 },
          2: { halign: 'right', cellWidth: 16 },
          3: { cellWidth: 15 },
          4: { halign: 'right', cellWidth: 28 },
          5: { halign: 'right', fontStyle: 'bold', cellWidth: 28 },
        },
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      builder.cursorY = ((builder.pdf as any).lastAutoTable?.finalY ?? builder.cursorY) + 7;
    }

    const totals = computeQuoteTotals(
      effectiveItems,
      effectiveDoc.discount_type,
      effectiveDoc.discount_value
    );
    const boxW = 82;
    const boxH = totals.discountAmount > 0 ? 25 : 18.5;
    builder.ensureSpace(boxH + 6);

    const boxX = builder.pageWidth - builder.margin - boxW;
    const boxY = builder.cursorY;

    builder.pdf.setFillColor(...palette.surface);
    builder.pdf.setDrawColor(...palette.border);
    builder.pdf.roundedRect(boxX, boxY, boxW, boxH, 1.8, 1.8, 'FD');

    builder.pdf.setFont(pdfFont, 'normal');
    builder.pdf.setFontSize(9);
    builder.pdf.setTextColor(...palette.textSecondary);
    builder.pdf.text('Subtotal', boxX + 4.5, boxY + 6);
    builder.pdf.text(
      formatCurrencyARS(totals.subtotal, effectiveDoc.currency),
      boxX + boxW - 4.5,
      boxY + 6,
      { align: 'right' }
    );

    let totalY = boxY + 13.5;
    if (totals.discountAmount > 0) {
      builder.pdf.text('Descuento', boxX + 4.5, boxY + 11.5);
      builder.pdf.text(
        `- ${formatCurrencyARS(totals.discountAmount, effectiveDoc.currency)}`,
        boxX + boxW - 4.5,
        boxY + 11.5,
        { align: 'right' }
      );
      totalY = boxY + 19.5;
    }

    builder.pdf.setDrawColor(...palette.border);
    builder.pdf.line(boxX + 4, totalY - 4.5, boxX + boxW - 4, totalY - 4.5);

    builder.pdf.setFont(pdfFont, 'bold');
    builder.pdf.setFontSize(11);
    builder.pdf.setTextColor(...palette.primary);
    builder.pdf.text('TOTAL', boxX + 4.5, totalY);
    builder.pdf.text(
      formatCurrencyARS(totals.total, effectiveDoc.currency),
      boxX + boxW - 4.5,
      totalY,
      { align: 'right' }
    );
    builder.cursorY = boxY + boxH + 7;

    builder.addCallout('Condiciones comerciales', effectiveDoc.conditions, 'neutral');
    if (effectiveDoc.approved_at) {
      builder.addCallout(
        'Registro de aprobación',
        `Aprobado el ${formatDateTimeAR(effectiveDoc.approved_at)}${
          effectiveDoc.approved_by_profile?.full_name
            ? ` por ${effectiveDoc.approved_by_profile.full_name}`
            : ''
        }.`,
        'success'
      );
    }
  } else if (effectiveDoc.doc_type === 'work_report') {
    const p = (effectiveDoc.payload ?? {}) as WorkReportPayload;
    builder.addSection('Descripción del trabajo', p.work_description);
    builder.addSection('Equipo o materiales utilizados', p.equipment_materials);
    builder.addSection('Trabajo ejecutado', p.executed_work);
    builder.addSection('Pruebas realizadas', p.tests_performed);
    builder.addCallout('Resultado de la intervención', p.result, 'success');
    builder.addCallout('Recomendaciones técnicas', p.recommendations, 'blue');
  } else if (effectiveDoc.doc_type === 'instruction') {
    const p = (effectiveDoc.payload ?? {}) as InstructionPayload;
    builder.addCallout('Objetivo', p.objective, 'blue');
    builder.addSection('Materiales o herramientas', p.materials_tools);
    if (p.steps && p.steps.length > 0) {
      builder.addNumberedSteps('Procedimiento paso a paso', p.steps);
    }
    builder.addCallout('Advertencias de seguridad', p.warnings, 'warning');
    builder.addSection('Recomendaciones', p.recommendations);
  }

  builder.addSection('Observaciones', effectiveDoc.observations);

  // Registro fotográfico proporcional (grilla de 2 columnas)
  if (effectivePhotos.length > 0) {
    const loadedPhotos: Array<{ photo: DocumentPhoto; asset: LoadedImageAsset }> = [];
    for (const photo of effectivePhotos) {
      const asset = photo.signed_url
        ? await fetchUrlAsDataUrl(photo.signed_url)
        : await fetchStorageImageAsDataUrl('document-files', photo.storage_path);
      if (asset) {
        loadedPhotos.push({ photo, asset });
      }
    }
    if (loadedPhotos.length > 0) {
      builder.addPhotoGrid('Registro fotográfico', loadedPhotos);
    }
  }

  // Estampar encabezados (pág. 1 completo, pág. 2+ compacto) y pie de página en todas las hojas
  const addressLine = [company.address, company.city, company.province].filter(Boolean).join(', ');
  const contactLine = [company.phone, company.email, company.website].filter(Boolean).join(' · ');

  builder.stampHeadersAndFooters({
    companyName: company.company_name || 'ACJ',
    legalName: company.legal_name,
    cuit: company.cuit,
    addressLine,
    contactLine,
    headerSubtitle: appearance.pdf_header_text,
    footerText: appearance.pdf_footer_text,
    docTypeLabel: DOCUMENT_TYPE_LABELS[effectiveDoc.doc_type],
    docNumber: effectiveDoc.doc_number,
    docDateLabel: formatDateAR(effectiveDoc.doc_date),
    versionNumber: snapshotVersion ? snapshotVersion.version_number : effectiveDoc.current_version,
    statusLabel: DOCUMENT_STATUS_LABELS[effectiveDoc.status],
    logoImage,
  });

  const filename = `${effectiveDoc.doc_number}_${effectiveDoc.title
    .slice(0, 32)
    .replace(/\s+/g, '_')}.pdf`;
  const blob = builder.pdf.output('blob');
  return { blob, filename };
}

export async function exportDocumentToPdf(options: PdfExportOptions): Promise<void> {
  const { blob, filename } = await generateDocumentPdfBlob(options);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
