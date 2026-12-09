import jsPDF from 'jspdf';
import type { DocumentPhoto } from '@/types/database';
import { PDF_GEOMETRY, type PdfPalette, type RgbTuple } from './pdfTheme';

export interface LoadedImageAsset {
  dataUrl: string;
  format: 'PNG' | 'JPEG' | 'WEBP';
}

export interface MetadataField {
  label: string;
  value: string;
}

export interface ParsedTextBlock {
  kind: 'paragraph' | 'bullet' | 'numbered';
  text: string;
  marker?: string;
}

export function parseStructuredText(raw: string): ParsedTextBlock[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: ParsedTextBlock[] = [];
  let paragraphBuf: string[] = [];

  const flushParagraph = () => {
    if (paragraphBuf.length > 0) {
      blocks.push({ kind: 'paragraph', text: paragraphBuf.join(' ').trim() });
      paragraphBuf = [];
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushParagraph();
      continue;
    }

    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      flushParagraph();
      blocks.push({ kind: 'bullet', text: bulletMatch[1].trim() });
      continue;
    }

    const numberedMatch = trimmed.match(/^(\d+[.)])\s+(.+)$/);
    if (numberedMatch) {
      flushParagraph();
      blocks.push({
        kind: 'numbered',
        marker: numberedMatch[1],
        text: numberedMatch[2].trim(),
      });
      continue;
    }

    paragraphBuf.push(trimmed);
  }
  flushParagraph();

  return blocks;
}

export class PdfDocumentBuilder {
  public readonly pdf: jsPDF;
  public readonly pageWidth: number;
  public readonly pageHeight: number;
  public readonly margin: number;
  public readonly contentWidth: number;
  public readonly palette: PdfPalette;
  public readonly font: 'helvetica' | 'times';
  public cursorY: number;

  constructor(palette: PdfPalette, font: 'helvetica' | 'times') {
    this.pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    this.pageWidth = this.pdf.internal.pageSize.getWidth();
    this.pageHeight = this.pdf.internal.pageSize.getHeight();
    this.margin = PDF_GEOMETRY.marginX;
    this.contentWidth = this.pageWidth - this.margin * 2;
    this.palette = palette;
    this.font = font;
    this.cursorY = PDF_GEOMETRY.topPage1;
  }

  public get bottomLimit(): number {
    return this.pageHeight - PDF_GEOMETRY.bottomMargin;
  }

  public ensureSpace(neededHeight: number): boolean {
    if (this.cursorY + neededHeight > this.bottomLimit) {
      this.pdf.addPage();
      this.cursorY = PDF_GEOMETRY.topPageCont;
      return true;
    }
    return false;
  }

  public getImageDimensions(dataUrl: string): { width: number; height: number } {
    try {
      const props = this.pdf.getImageProperties(dataUrl);
      if (props.width > 0 && props.height > 0) {
        return { width: props.width, height: props.height };
      }
    } catch {
      // fallback square
    }
    return { width: 1, height: 1 };
  }

  public drawDocumentTitle(title: string): void {
    this.pdf.setFont(this.font, 'bold');
    this.pdf.setFontSize(16.5);
    this.pdf.setTextColor(...this.palette.textPrimary);
    const lines = this.pdf.splitTextToSize(title || 'Documento sin título', this.contentWidth);
    const height = lines.length * 6.6;
    this.ensureSpace(height + 4);
    this.pdf.text(lines, this.margin, this.cursorY);
    this.cursorY += height + 3;
  }

  public drawMetadataGrid(fields: MetadataField[]): void {
    const clean = fields.filter((f) => f.value && f.value.trim().length > 0);
    if (clean.length === 0) return;

    const colGap = 8;
    const colWidth = (this.contentWidth - colGap - 10) / 2;
    const rows: Array<[MetadataField, MetadataField | null]> = [];
    for (let i = 0; i < clean.length; i += 2) {
      rows.push([clean[i], clean[i + 1] ?? null]);
    }

    // Measure height dynamically so text never overflows
    const rowMetrics = rows.map(([left, right]) => {
      this.pdf.setFont(this.font, 'normal');
      this.pdf.setFontSize(9.2);
      const leftLines = this.pdf.splitTextToSize(left.value.trim(), colWidth);
      const rightLines = right ? this.pdf.splitTextToSize(right.value.trim(), colWidth) : [];
      const maxLines = Math.max(leftLines.length, rightLines.length, 1);
      return {
        left,
        right,
        leftLines,
        rightLines,
        rowHeight: 4 + maxLines * 4.1 + 2.5,
      };
    });

    const totalHeight = 6 + rowMetrics.reduce((acc, r) => acc + r.rowHeight, 0);
    this.ensureSpace(totalHeight + 4);

    const startY = this.cursorY;
    this.pdf.setFillColor(...this.palette.surface);
    this.pdf.setDrawColor(...this.palette.border);
    this.pdf.roundedRect(this.margin, startY, this.contentWidth, totalHeight, 1.8, 1.8, 'FD');

    // Subtle left institutional accent bar
    this.pdf.setFillColor(...this.palette.primary);
    this.pdf.rect(this.margin, startY, 1.1, totalHeight, 'F');

    let y = startY + 5.5;
    for (const row of rowMetrics) {
      const leftX = this.margin + 5;
      const rightX = leftX + colWidth + colGap;

      this.pdf.setFont(this.font, 'bold');
      this.pdf.setFontSize(7.5);
      this.pdf.setTextColor(...this.palette.textSecondary);
      this.pdf.text(row.left.label.toUpperCase(), leftX, y);
      if (row.right) {
        this.pdf.text(row.right.label.toUpperCase(), rightX, y);
      }

      this.pdf.setFont(this.font, 'normal');
      this.pdf.setFontSize(9.2);
      this.pdf.setTextColor(...this.palette.textPrimary);
      this.pdf.text(row.leftLines, leftX, y + 4);
      if (row.right && row.rightLines.length > 0) {
        this.pdf.text(row.rightLines, rightX, y + 4);
      }

      y += row.rowHeight;
    }

    this.cursorY = startY + totalHeight + 7;
  }

  public addDivider(gapAfter = 4.5): void {
    this.ensureSpace(6);
    this.pdf.setDrawColor(...this.palette.border);
    this.pdf.setLineWidth(0.25);
    this.pdf.line(this.margin, this.cursorY, this.pageWidth - this.margin, this.cursorY);
    this.cursorY += gapAfter;
  }

  public addSection(heading: string, rawBody: string | null | undefined): void {
    if (!rawBody || !rawBody.trim()) return;

    const blocks = parseStructuredText(rawBody);
    if (blocks.length === 0) return;

    // Guarantee heading stays with at least the first lines of its first block
    const firstBlock = blocks[0];
    const firstWidth =
      firstBlock.kind === 'paragraph' ? this.contentWidth : this.contentWidth - 6;
    this.pdf.setFont(this.font, 'normal');
    this.pdf.setFontSize(9.5);
    const firstLines = this.pdf.splitTextToSize(firstBlock.text, firstWidth);
    const minBodyKeep = Math.min(firstLines.length, 3) * PDF_GEOMETRY.lineHeightBody;
    this.ensureSpace(8 + minBodyKeep);

    // Section heading with subtle underline accent
    this.pdf.setFont(this.font, 'bold');
    this.pdf.setFontSize(10.5);
    this.pdf.setTextColor(...this.palette.primary);
    this.pdf.text(heading, this.margin, this.cursorY);

    this.pdf.setDrawColor(...this.palette.softBlue);
    this.pdf.setLineWidth(0.5);
    this.pdf.line(this.margin, this.cursorY + 1.8, this.pageWidth - this.margin, this.cursorY + 1.8);
    this.pdf.setLineWidth(0.2);
    this.cursorY += 6.2;

    this.pdf.setFont(this.font, 'normal');
    this.pdf.setFontSize(9.5);
    this.pdf.setTextColor(...this.palette.textPrimary);

    for (let idx = 0; idx < blocks.length; idx++) {
      const block = blocks[idx];
      if (block.kind === 'paragraph') {
        const lines = this.pdf.splitTextToSize(block.text, this.contentWidth);
        for (let i = 0; i < lines.length; i++) {
          // Keep at least last 2 lines together where possible
          this.ensureSpace(PDF_GEOMETRY.lineHeightBody + 1);
          this.pdf.text(lines[i], this.margin, this.cursorY);
          this.cursorY += PDF_GEOMETRY.lineHeightBody;
        }
      } else {
        const indentX = this.margin + 5;
        const lines = this.pdf.splitTextToSize(block.text, this.contentWidth - 6);
        const blockH = lines.length * PDF_GEOMETRY.lineHeightBody;
        if (blockH < 40) {
          this.ensureSpace(blockH + 1.5);
        } else {
          this.ensureSpace(PDF_GEOMETRY.lineHeightBody * 2);
        }

        if (block.kind === 'bullet') {
          this.pdf.setFillColor(...this.palette.secondaryBlue);
          this.pdf.circle(this.margin + 2, this.cursorY - 1.2, 0.75, 'F');
        } else if (block.marker) {
          this.pdf.setFont(this.font, 'bold');
          this.pdf.setTextColor(...this.palette.primary);
          this.pdf.text(block.marker, this.margin, this.cursorY);
          this.pdf.setFont(this.font, 'normal');
          this.pdf.setTextColor(...this.palette.textPrimary);
        }

        for (const line of lines) {
          this.ensureSpace(PDF_GEOMETRY.lineHeightBody + 1);
          this.pdf.text(line, indentX, this.cursorY);
          this.cursorY += PDF_GEOMETRY.lineHeightBody;
        }
      }

      if (idx < blocks.length - 1) {
        this.cursorY += PDF_GEOMETRY.paragraphGap * 0.65;
      }
    }

    this.cursorY += PDF_GEOMETRY.sectionGap;
  }

  public addCallout(
    heading: string,
    rawBody: string | null | undefined,
    tone: 'blue' | 'warning' | 'success' | 'neutral' = 'blue'
  ): void {
    if (!rawBody || !rawBody.trim()) return;

    const bgMap: Record<typeof tone, RgbTuple> = {
      blue: this.palette.softBlue,
      warning: this.palette.warningBg,
      success: this.palette.successBg,
      neutral: this.palette.surface,
    };
    const barMap: Record<typeof tone, RgbTuple> = {
      blue: this.palette.secondaryBlue,
      warning: this.palette.accent,
      success: this.palette.success,
      neutral: this.palette.primary,
    };

    const innerWidth = this.contentWidth - 10;
    this.pdf.setFont(this.font, 'normal');
    this.pdf.setFontSize(9.5);

    const blocks = parseStructuredText(rawBody);
    const prepared = blocks.map((b) => ({
      block: b,
      lines: this.pdf.splitTextToSize(
        b.kind === 'bullet' ? `•  ${b.text}` : b.marker ? `${b.marker} ${b.text}` : b.text,
        innerWidth
      ) as string[],
    }));

    const textHeight = prepared.reduce(
      (acc, p, idx) =>
        acc + p.lines.length * PDF_GEOMETRY.lineHeightBody + (idx > 0 ? 1.8 : 0),
      0
    );
    const totalBoxHeight = 11.5 + textHeight;

    // Keep entire callout intact if it fits on a single page
    if (totalBoxHeight <= this.bottomLimit - PDF_GEOMETRY.topPageCont) {
      this.ensureSpace(totalBoxHeight + 4);
      const startY = this.cursorY;

      this.pdf.setFillColor(...bgMap[tone]);
      this.pdf.setDrawColor(...this.palette.border);
      this.pdf.roundedRect(this.margin, startY, this.contentWidth, totalBoxHeight, 1.8, 1.8, 'FD');

      this.pdf.setFillColor(...barMap[tone]);
      this.pdf.rect(this.margin, startY, 1.3, totalBoxHeight, 'F');

      this.pdf.setFont(this.font, 'bold');
      this.pdf.setFontSize(9.5);
      this.pdf.setTextColor(...barMap[tone]);
      this.pdf.text(heading.toUpperCase(), this.margin + 5.5, startY + 5.8);

      let y = startY + 11;
      this.pdf.setFont(this.font, 'normal');
      this.pdf.setFontSize(9.5);
      this.pdf.setTextColor(...this.palette.textPrimary);

      for (let i = 0; i < prepared.length; i++) {
        for (const line of prepared[i].lines) {
          this.pdf.text(line, this.margin + 5.5, y);
          y += PDF_GEOMETRY.lineHeightBody;
        }
        if (i < prepared.length - 1) y += 1.8;
      }

      this.cursorY = startY + totalBoxHeight + PDF_GEOMETRY.sectionGap;
    } else {
      // Very long callout: fallback to structured section so it never clips
      this.addSection(heading, rawBody);
    }
  }

  public addNumberedSteps(
    heading: string,
    steps: Array<{ step_number: number; text: string }>
  ): void {
    const cleanSteps = steps.filter((s) => s.text && s.text.trim());
    if (cleanSteps.length === 0) return;

    this.ensureSpace(22);

    this.pdf.setFont(this.font, 'bold');
    this.pdf.setFontSize(10.5);
    this.pdf.setTextColor(...this.palette.primary);
    this.pdf.text(heading, this.margin, this.cursorY);
    this.pdf.setDrawColor(...this.palette.softBlue);
    this.pdf.setLineWidth(0.5);
    this.pdf.line(this.margin, this.cursorY + 1.8, this.pageWidth - this.margin, this.cursorY + 1.8);
    this.pdf.setLineWidth(0.2);
    this.cursorY += 7;

    for (let i = 0; i < cleanSteps.length; i++) {
      const step = cleanSteps[i];
      this.pdf.setFont(this.font, 'normal');
      this.pdf.setFontSize(9.5);
      const textWidth = this.contentWidth - 11;
      const lines = this.pdf.splitTextToSize(step.text.trim(), textWidth);
      const stepH = Math.max(7, lines.length * PDF_GEOMETRY.lineHeightBody + 2);

      this.ensureSpace(stepH + 1);

      // Step badge
      this.pdf.setFillColor(...this.palette.softBlue);
      this.pdf.circle(this.margin + 3.2, this.cursorY - 1.2, 3, 'F');
      this.pdf.setFont(this.font, 'bold');
      this.pdf.setFontSize(8.2);
      this.pdf.setTextColor(...this.palette.primary);
      this.pdf.text(String(step.step_number || i + 1), this.margin + 3.2, this.cursorY - 0.3, {
        align: 'center',
      });

      this.pdf.setFont(this.font, 'normal');
      this.pdf.setFontSize(9.5);
      this.pdf.setTextColor(...this.palette.textPrimary);
      this.pdf.text(lines, this.margin + 9.5, this.cursorY);

      this.cursorY += stepH;
    }

    this.cursorY += PDF_GEOMETRY.sectionGap;
  }

  public addPhotoGrid(
    heading: string,
    photosWithAssets: Array<{ photo: DocumentPhoto; asset: LoadedImageAsset }>
  ): void {
    if (photosWithAssets.length === 0) return;

    const colGap = 8;
    const cardW = (this.contentWidth - colGap) / 2;
    const imgMaxW = cardW - 6;
    const imgMaxH = 54;

    // Build rows of 2 photos and measure exact row height
    const rows: Array<
      Array<{
        photo: DocumentPhoto;
        asset: LoadedImageAsset;
        drawW: number;
        drawH: number;
        capLines: string[];
      }>
    > = [];

    const measured = photosWithAssets.map(({ photo, asset }) => {
      const dims = this.getImageDimensions(asset.dataUrl);
      const ratio = Math.min(imgMaxW / dims.width, imgMaxH / dims.height);
      const drawW = dims.width * ratio;
      const drawH = dims.height * ratio;
      this.pdf.setFont(this.font, 'normal');
      this.pdf.setFontSize(8.2);
      const capLines = photo.caption
        ? (this.pdf.splitTextToSize(photo.caption.trim(), cardW - 6) as string[])
        : [];
      return { photo, asset, drawW, drawH, capLines };
    });

    for (let i = 0; i < measured.length; i += 2) {
      rows.push(measured.slice(i, i + 2));
    }

    // Keep heading with at least first photo row
    const firstRow = rows[0];
    const firstRowH =
      4 +
      imgMaxH +
      3 +
      Math.max(...firstRow.map((item) => item.capLines.length * 3.6)) +
      5;
    this.ensureSpace(12 + firstRowH);

    this.pdf.setFont(this.font, 'bold');
    this.pdf.setFontSize(10.5);
    this.pdf.setTextColor(...this.palette.primary);
    this.pdf.text(heading, this.margin, this.cursorY);
    this.pdf.setDrawColor(...this.palette.softBlue);
    this.pdf.setLineWidth(0.5);
    this.pdf.line(this.margin, this.cursorY + 1.8, this.pageWidth - this.margin, this.cursorY + 1.8);
    this.pdf.setLineWidth(0.2);
    this.cursorY += 7;

    for (const row of rows) {
      const maxCapH = Math.max(0, ...row.map((item) => item.capLines.length * 3.6));
      const cardH = 3 + imgMaxH + (maxCapH > 0 ? 4 + maxCapH : 2) + 3;

      this.ensureSpace(cardH + 4);
      const rowY = this.cursorY;

      row.forEach((item, colIdx) => {
        const cardX = this.margin + colIdx * (cardW + colGap);
        this.pdf.setFillColor(...this.palette.white);
        this.pdf.setDrawColor(...this.palette.border);
        this.pdf.roundedRect(cardX, rowY, cardW, cardH, 1.5, 1.5, 'FD');

        // Subtle image stage
        this.pdf.setFillColor(...this.palette.surface);
        this.pdf.rect(cardX + 3, rowY + 3, imgMaxW, imgMaxH, 'F');

        const offsetX = cardX + 3 + (imgMaxW - item.drawW) / 2;
        const offsetY = rowY + 3 + (imgMaxH - item.drawH) / 2;
        this.pdf.addImage(item.asset.dataUrl, item.asset.format, offsetX, offsetY, item.drawW, item.drawH);

        if (item.capLines.length > 0) {
          this.pdf.setFont(this.font, 'normal');
          this.pdf.setFontSize(8.2);
          this.pdf.setTextColor(...this.palette.textSecondary);
          this.pdf.text(item.capLines, cardX + 3, rowY + 3 + imgMaxH + 4.5);
        }
      });

      this.cursorY = rowY + cardH + 5;
    }
  }

  public stampHeadersAndFooters(params: {
    companyName: string;
    legalName?: string | null;
    cuit?: string | null;
    addressLine?: string;
    contactLine?: string;
    headerSubtitle?: string | null;
    footerText?: string | null;
    docTypeLabel: string;
    docNumber: string;
    docDateLabel: string;
    versionNumber: number;
    statusLabel: string;
    logoImage: LoadedImageAsset | null;
  }): void {
    const totalPages = this.pdf.getNumberOfPages();
    const logoDims = params.logoImage ? this.getImageDimensions(params.logoImage.dataUrl) : null;

    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      this.pdf.setPage(pageNum);

      if (pageNum === 1) {
        // Page 1 full institutional header
        this.pdf.setFillColor(...this.palette.primary);
        this.pdf.rect(0, 0, this.pageWidth, 2.4, 'F');
        this.pdf.setFillColor(...this.palette.secondaryBlue);
        this.pdf.rect(0, 2.4, this.pageWidth, 0.8, 'F');

        let logoWidthUsed = 0;
        if (params.logoImage && logoDims) {
          const maxBox = 16.5;
          const ratio = Math.min(maxBox / logoDims.width, maxBox / logoDims.height);
          const w = logoDims.width * ratio;
          const h = logoDims.height * ratio;
          this.pdf.addImage(params.logoImage.dataUrl, params.logoImage.format, this.margin, 9.5, w, h);
          logoWidthUsed = w + 4;
        }

        const textX = this.margin + logoWidthUsed;
        this.pdf.setFont(this.font, 'bold');
        this.pdf.setFontSize(12.5);
        this.pdf.setTextColor(...this.palette.textPrimary);
        this.pdf.text(params.companyName || 'ACJ', textX, 14);

        this.pdf.setFont(this.font, 'normal');
        this.pdf.setFontSize(8.2);
        this.pdf.setTextColor(...this.palette.textSecondary);

        const infoLines = [
          [params.legalName, params.cuit ? `CUIT ${params.cuit}` : null].filter(Boolean).join(' · '),
          params.addressLine || '',
          params.contactLine || '',
          params.headerSubtitle || '',
        ].filter((l) => l.trim().length > 0);

        let lineY = 18.2;
        for (const line of infoLines.slice(0, 3)) {
          this.pdf.text(line, textX, lineY);
          lineY += 3.7;
        }

        // Right-aligned document reference box
        const boxW = 62;
        const boxX = this.pageWidth - this.margin - boxW;
        this.pdf.setFillColor(...this.palette.softBlue);
        this.pdf.setDrawColor(...this.palette.border);
        this.pdf.roundedRect(boxX, 9.2, boxW, 21.5, 1.8, 1.8, 'FD');

        this.pdf.setFont(this.font, 'bold');
        this.pdf.setFontSize(8);
        this.pdf.setTextColor(...this.palette.primary);
        this.pdf.text(params.docTypeLabel.toUpperCase(), boxX + 4, 14.2);

        this.pdf.setFontSize(11);
        this.pdf.setTextColor(...this.palette.textPrimary);
        this.pdf.text(params.docNumber, boxX + 4, 19.8);

        this.pdf.setFont(this.font, 'normal');
        this.pdf.setFontSize(8);
        this.pdf.setTextColor(...this.palette.textSecondary);
        this.pdf.text(`Fecha: ${params.docDateLabel} · v${params.versionNumber}`, boxX + 4, 24.6);
        this.pdf.text(`Estado: ${params.statusLabel}`, boxX + 4, 28.4);

        this.pdf.setDrawColor(...this.palette.border);
        this.pdf.setLineWidth(0.3);
        this.pdf.line(this.margin, 33.8, this.pageWidth - this.margin, 33.8);
      } else {
        // Compact continuation header on pages 2+
        this.pdf.setFillColor(...this.palette.primary);
        this.pdf.rect(0, 0, this.pageWidth, 1.5, 'F');

        this.pdf.setFont(this.font, 'bold');
        this.pdf.setFontSize(9);
        this.pdf.setTextColor(...this.palette.primary);
        this.pdf.text(params.companyName || 'ACJ', this.margin, 10.5);

        this.pdf.setFont(this.font, 'normal');
        this.pdf.setFontSize(8.2);
        this.pdf.setTextColor(...this.palette.textSecondary);
        this.pdf.text(
          `${params.docTypeLabel} · ${params.docNumber}`,
          this.pageWidth - this.margin,
          10.5,
          { align: 'right' }
        );

        this.pdf.setDrawColor(...this.palette.border);
        this.pdf.setLineWidth(0.25);
        this.pdf.line(this.margin, 13.5, this.pageWidth - this.margin, 13.5);
      }

      // Consistent sober footer
      const footerLineY = this.pageHeight - 14.5;
      this.pdf.setDrawColor(...this.palette.border);
      this.pdf.setLineWidth(0.25);
      this.pdf.line(this.margin, footerLineY, this.pageWidth - this.margin, footerLineY);

      this.pdf.setFont(this.font, 'normal');
      this.pdf.setFontSize(7.8);
      this.pdf.setTextColor(...this.palette.textSecondary);

      const leftFooter =
        params.footerText?.trim() ||
        [params.companyName || 'ACJ', params.contactLine].filter(Boolean).join(' · ');
      this.pdf.text(leftFooter.slice(0, 88), this.margin, this.pageHeight - 9.5);
      this.pdf.text(
        `${params.docNumber} · Página ${pageNum} de ${totalPages}`,
        this.pageWidth - this.margin,
        this.pageHeight - 9.5,
        { align: 'right' }
      );
    }
  }
}
