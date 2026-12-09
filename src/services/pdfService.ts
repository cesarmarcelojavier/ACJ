import jsPDF from 'jspdf';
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
import { fetchStorageImageAsDataUrl } from './storageService';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [41, 78, 121];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [Number.isNaN(r) ? 41 : r, Number.isNaN(g) ? 78 : g, Number.isNaN(b) ? 121 : b];
}

function mapPdfFont(fontFamily: string): 'helvetica' | 'times' {
  if (fontFamily.toLowerCase().includes('serif')) return 'times';
  return 'helvetica';
}

async function fetchPublicLogoAsDataUrl(): Promise<{
  dataUrl: string;
  format: 'JPEG';
} | null> {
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

interface PdfExportOptions {
  document: DocumentRecord;
  items: DocumentItem[];
  photos: DocumentPhoto[];
  companySettings: CompanySettings;
  snapshotVersion?: DocumentVersion | null;
}

export async function exportDocumentToPdf(options: PdfExportOptions): Promise<void> {
  const { document: doc, items, photos, companySettings, snapshotVersion } = options;

  // Use frozen historical snapshot if exporting an issued/historical version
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

  const primaryRgb = hexToRgb(appearance.primary_color || '#294E79');
  const accentRgb = hexToRgb(appearance.accent_color || '#D5A66D');
  const pdfFont = mapPdfFont(appearance.font_family || 'Inter');

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;

  // Load custom logo from Storage or fallback to default ACJ logo from /acj-logo.jpg
  const storageLogo = appearance.logo_storage_path
    ? await fetchStorageImageAsDataUrl('company-assets', appearance.logo_storage_path)
    : null;
  const logoImage = storageLogo ?? (await fetchPublicLogoAsDataUrl());

  const drawHeaderAndFooter = (pageNum: number, totalPages: number) => {
    // Top bar accent
    pdf.setFillColor(...primaryRgb);
    pdf.rect(0, 0, pageWidth, 4, 'F');
    pdf.setFillColor(...accentRgb);
    pdf.rect(0, 4, pageWidth, 1.2, 'F');

    // Logo or geometric ACJ mark
    if (logoImage) {
      pdf.addImage(logoImage.dataUrl, logoImage.format, margin, 10, 16, 16);
    } else {
      pdf.setFillColor(...primaryRgb);
      pdf.roundedRect(margin, 10, 14, 14, 2.5, 2.5, 'F');
      pdf.setTextColor(255, 255, 255);
      pdf.setFont(pdfFont, 'bold');
      pdf.setFontSize(10);
      pdf.text('ACJ', margin + 7, 19, { align: 'center' });
    }

    // Company details (left)
    const textX = margin + (logoImage ? 20 : 18);
    pdf.setTextColor(53, 64, 82);
    pdf.setFont(pdfFont, 'bold');
    pdf.setFontSize(13);
    pdf.text(company.company_name || 'ACJ', textX, 15);

    pdf.setFont(pdfFont, 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(92, 104, 122);
    const contactLine1 = [company.legal_name, company.cuit ? `CUIT: ${company.cuit}` : null]
      .filter(Boolean)
      .join(' · ');
    const contactLine2 = [company.address, company.city, company.province].filter(Boolean).join(', ');
    const contactLine3 = [company.phone, company.email, company.website].filter(Boolean).join(' · ');

    if (contactLine1) pdf.text(contactLine1, textX, 19.5);
    if (contactLine2) pdf.text(contactLine2, textX, 23.3);
    if (contactLine3) pdf.text(contactLine3, textX, 27.1);
    if (appearance.pdf_header_text) {
      pdf.text(appearance.pdf_header_text, textX, 30.8);
    }

    // Document badge (right)
    pdf.setFillColor(233, 238, 244);
    pdf.roundedRect(pageWidth - margin - 62, 10, 62, 22, 2, 2, 'F');
    pdf.setTextColor(...primaryRgb);
    pdf.setFont(pdfFont, 'bold');
    pdf.setFontSize(9.5);
    pdf.text(DOCUMENT_TYPE_LABELS[effectiveDoc.doc_type].toUpperCase(), pageWidth - margin - 59, 15.5);

    pdf.setTextColor(53, 64, 82);
    pdf.setFont(pdfFont, 'bold');
    pdf.setFontSize(11);
    pdf.text(effectiveDoc.doc_number, pageWidth - margin - 59, 21.5);

    pdf.setFont(pdfFont, 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(92, 104, 122);
    pdf.text(
      `Fecha: ${formatDateAR(effectiveDoc.doc_date)} · v${
        snapshotVersion ? snapshotVersion.version_number : effectiveDoc.current_version
      }`,
      pageWidth - margin - 59,
      26.8
    );
    pdf.text(
      `Estado: ${DOCUMENT_STATUS_LABELS[effectiveDoc.status]}`,
      pageWidth - margin - 59,
      30.4
    );

    // Header divider
    pdf.setDrawColor(220, 227, 236);
    pdf.line(margin, 35, pageWidth - margin, 35);

    // Footer
    pdf.setDrawColor(220, 227, 236);
    pdf.line(margin, pageHeight - 16, pageWidth - margin, pageHeight - 16);
    pdf.setFont(pdfFont, 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(110, 122, 138);
    const footerLeft = appearance.pdf_footer_text || `${company.company_name || 'ACJ'} — ${contactLine3}`;
    pdf.text(footerLeft.slice(0, 90), margin, pageHeight - 10.5);
    pdf.text(
      `Generado: ${formatDateTimeAR(new Date().toISOString())} · Página ${pageNum} de ${totalPages}`,
      pageWidth - margin,
      pageHeight - 10.5,
      { align: 'right' }
    );
  };

  let cursorY = 42;

  const ensureSpace = (needed: number) => {
    if (cursorY + needed > pageHeight - 24) {
      pdf.addPage();
      cursorY = 42;
    }
  };

  const addSectionBlock = (heading: string, bodyText: string | null | undefined) => {
    if (!bodyText || !bodyText.trim()) return;
    ensureSpace(18);
    pdf.setFont(pdfFont, 'bold');
    pdf.setFontSize(10);
    pdf.setTextColor(...primaryRgb);
    pdf.text(heading, margin, cursorY);
    cursorY += 4.5;

    pdf.setFont(pdfFont, 'normal');
    pdf.setFontSize(9.5);
    pdf.setTextColor(53, 64, 82);
    const lines = pdf.splitTextToSize(bodyText.trim(), contentWidth);
    for (const line of lines) {
      ensureSpace(6);
      pdf.text(line, margin, cursorY);
      cursorY += 4.5;
    }
    cursorY += 3.5;
  };

  // Title & Client metadata card
  pdf.setFont(pdfFont, 'bold');
  pdf.setFontSize(14);
  pdf.setTextColor(53, 64, 82);
  const titleLines = pdf.splitTextToSize(effectiveDoc.title, contentWidth);
  pdf.text(titleLines, margin, cursorY);
  cursorY += titleLines.length * 6 + 3;

  if (effectiveDoc.client || effectiveDoc.project) {
    pdf.setFillColor(246, 248, 251);
    pdf.setDrawColor(220, 227, 236);
    pdf.roundedRect(margin, cursorY, contentWidth, 18, 2, 2, 'FD');

    pdf.setFont(pdfFont, 'bold');
    pdf.setFontSize(8.5);
    pdf.setTextColor(92, 104, 122);
    pdf.text('CLIENTE', margin + 4, cursorY + 5);
    pdf.text('PROYECTO / REFERENCIA', margin + contentWidth / 2, cursorY + 5);

    pdf.setFont(pdfFont, 'normal');
    pdf.setFontSize(9.5);
    pdf.setTextColor(53, 64, 82);
    pdf.text(effectiveDoc.client?.business_name ?? 'Uso interno', margin + 4, cursorY + 10.5);
    if (effectiveDoc.client?.address) {
      pdf.setFontSize(8.2);
      pdf.setTextColor(92, 104, 122);
      pdf.text(
        [effectiveDoc.client.address, effectiveDoc.client.city].filter(Boolean).join(', '),
        margin + 4,
        cursorY + 15
      );
    }

    pdf.setFontSize(9.5);
    pdf.setTextColor(53, 64, 82);
    pdf.text(
      effectiveDoc.project?.name ?? 'Sin proyecto vinculado',
      margin + contentWidth / 2,
      cursorY + 10.5
    );
    if (effectiveDoc.valid_until) {
      pdf.setFontSize(8.2);
      pdf.setTextColor(92, 104, 122);
      pdf.text(
        `Validez hasta: ${formatDateAR(effectiveDoc.valid_until)}`,
        margin + contentWidth / 2,
        cursorY + 15
      );
    }
    cursorY += 24;
  }

  // Body by Document Type
  if (effectiveDoc.doc_type === 'proposed_work') {
    const p = (effectiveDoc.payload ?? {}) as ProposedWorkPayload;
    addSectionBlock('Descripción de la situación', p.situation_description);
    addSectionBlock('Necesidad detectada', p.detected_need);
    addSectionBlock('Solución propuesta', p.proposed_solution);
    addSectionBlock('Trabajos previstos', p.planned_works);
  } else if (effectiveDoc.doc_type === 'quote') {
    const p = (effectiveDoc.payload ?? {}) as QuotePayload;
    addSectionBlock('Descripción del trabajo', p.work_description);

    if (effectiveItems.length > 0) {
      ensureSpace(25);
      autoTable(pdf, {
        startY: cursorY,
        margin: { left: margin, right: margin, top: 40, bottom: 22 },
        headStyles: {
          fillColor: primaryRgb,
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 8.5,
        },
        bodyStyles: {
          fontSize: 8.5,
          textColor: [53, 64, 82],
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252],
        },
        head: [['Categoría', 'Descripción', 'Cant.', 'Unidad', 'Precio Unit.', 'Subtotal']],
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
          2: { halign: 'right' },
          4: { halign: 'right' },
          5: { halign: 'right', fontStyle: 'bold' },
        },
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      cursorY = ((pdf as any).lastAutoTable?.finalY ?? cursorY) + 8;
    }

    const totals = computeQuoteTotals(
      effectiveItems,
      effectiveDoc.discount_type,
      effectiveDoc.discount_value
    );
    ensureSpace(24);
    const boxW = 74;
    const boxX = pageWidth - margin - boxW;
    pdf.setFillColor(246, 248, 251);
    pdf.setDrawColor(220, 227, 236);
    pdf.roundedRect(boxX, cursorY, boxW, totals.discountAmount > 0 ? 22 : 16, 2, 2, 'FD');

    pdf.setFont(pdfFont, 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(92, 104, 122);
    pdf.text('Subtotal:', boxX + 4, cursorY + 6);
    pdf.text(
      formatCurrencyARS(totals.subtotal, effectiveDoc.currency),
      boxX + boxW - 4,
      cursorY + 6,
      { align: 'right' }
    );

    let totalY = cursorY + 12.5;
    if (totals.discountAmount > 0) {
      pdf.text('Descuento:', boxX + 4, cursorY + 11.5);
      pdf.text(
        `- ${formatCurrencyARS(totals.discountAmount, effectiveDoc.currency)}`,
        boxX + boxW - 4,
        cursorY + 11.5,
        { align: 'right' }
      );
      totalY = cursorY + 18;
    }

    pdf.setFont(pdfFont, 'bold');
    pdf.setFontSize(10.5);
    pdf.setTextColor(...primaryRgb);
    pdf.text('TOTAL:', boxX + 4, totalY);
    pdf.text(
      formatCurrencyARS(totals.total, effectiveDoc.currency),
      boxX + boxW - 4,
      totalY,
      { align: 'right' }
    );
    cursorY += (totals.discountAmount > 0 ? 26 : 20);

    addSectionBlock('Condiciones comerciales', effectiveDoc.conditions);
    if (effectiveDoc.approved_at) {
      addSectionBlock(
        'Registro de aprobación',
        `Aprobado el ${formatDateTimeAR(effectiveDoc.approved_at)}${
          effectiveDoc.approved_by_profile?.full_name
            ? ` por ${effectiveDoc.approved_by_profile.full_name}`
            : ''
        }.`
      );
    }
  } else if (effectiveDoc.doc_type === 'work_report') {
    const p = (effectiveDoc.payload ?? {}) as WorkReportPayload;
    if (p.execution_date) {
      addSectionBlock('Fecha de realización', formatDateAR(p.execution_date));
    }
    addSectionBlock('Descripción del trabajo', p.work_description);
    addSectionBlock('Equipo o materiales utilizados', p.equipment_materials);
    addSectionBlock('Trabajo ejecutado', p.executed_work);
    addSectionBlock('Pruebas realizadas', p.tests_performed);
    addSectionBlock('Resultado', p.result);
    addSectionBlock('Recomendaciones', p.recommendations);
  } else if (effectiveDoc.doc_type === 'instruction') {
    const p = (effectiveDoc.payload ?? {}) as InstructionPayload;
    addSectionBlock('Objetivo', p.objective);
    addSectionBlock('Materiales o herramientas', p.materials_tools);

    if (p.steps && p.steps.length > 0) {
      ensureSpace(14);
      pdf.setFont(pdfFont, 'bold');
      pdf.setFontSize(10);
      pdf.setTextColor(...primaryRgb);
      pdf.text('Procedimiento paso a paso', margin, cursorY);
      cursorY += 5;

      for (const step of p.steps) {
        const lineText = `${step.step_number}. ${step.text}`;
        const wrapped = pdf.splitTextToSize(lineText, contentWidth - 4);
        ensureSpace(wrapped.length * 4.6 + 2);
        pdf.setFont(pdfFont, 'normal');
        pdf.setFontSize(9.5);
        pdf.setTextColor(53, 64, 82);
        pdf.text(wrapped, margin + 2, cursorY);
        cursorY += wrapped.length * 4.6 + 2;
      }
      cursorY += 2;
    }

    addSectionBlock('Advertencias de seguridad', p.warnings);
    addSectionBlock('Recomendaciones', p.recommendations);
  }

  addSectionBlock('Observaciones', effectiveDoc.observations);

  // Photos section
  if (effectivePhotos.length > 0) {
    ensureSpace(20);
    pdf.setFont(pdfFont, 'bold');
    pdf.setFontSize(10.5);
    pdf.setTextColor(...primaryRgb);
    pdf.text('Registro fotográfico', margin, cursorY);
    cursorY += 6;

    for (const photo of effectivePhotos) {
      const img = await fetchStorageImageAsDataUrl('document-files', photo.storage_path);
      if (!img) continue;
      ensureSpace(68);
      pdf.addImage(img.dataUrl, img.format, margin, cursorY, 85, 56);
      if (photo.caption) {
        pdf.setFont(pdfFont, 'normal');
        pdf.setFontSize(8.5);
        pdf.setTextColor(92, 104, 122);
        const capLines = pdf.splitTextToSize(photo.caption, contentWidth - 92);
        pdf.text(capLines, margin + 90, cursorY + 6);
      }
      cursorY += 62;
    }
  }

  // Stamp headers and footers across every page
  const totalPages = pdf.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    pdf.setPage(i);
    drawHeaderAndFooter(i, totalPages);
  }

  pdf.save(`${effectiveDoc.doc_number}_${effectiveDoc.title.slice(0, 30).replace(/\s+/g, '_')}.pdf`);
}
