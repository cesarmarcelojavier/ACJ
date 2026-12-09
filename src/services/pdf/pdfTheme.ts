export type RgbTuple = [number, number, number];

export interface PdfPalette {
  primary: RgbTuple;
  secondaryBlue: RgbTuple;
  softBlue: RgbTuple;
  surface: RgbTuple;
  white: RgbTuple;
  textPrimary: RgbTuple;
  textSecondary: RgbTuple;
  border: RgbTuple;
  accent: RgbTuple;
  warningBg: RgbTuple;
  success: RgbTuple;
  successBg: RgbTuple;
}

export const PDF_GEOMETRY = {
  marginX: 16,
  topPage1: 41,
  topPageCont: 22,
  bottomMargin: 20,
  lineHeightBody: 4.6,
  lineHeightSmall: 3.9,
  paragraphGap: 2.6,
  sectionGap: 5.5,
} as const;

export function hexToRgb(hex: string | null | undefined, fallback: RgbTuple = [38, 61, 89]): RgbTuple {
  if (!hex) return fallback;
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return fallback;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return fallback;
  return [r, g, b];
}

export function mapPdfFont(fontFamily: string | null | undefined): 'helvetica' | 'times' {
  if (fontFamily && fontFamily.toLowerCase().includes('serif')) return 'times';
  return 'helvetica';
}

export function buildPdfPalette(
  primaryHex?: string | null,
  accentHex?: string | null
): PdfPalette {
  // Mantiene personalización de empresa si fue configurada; si usa el valor inicial, armoniza con #263D59
  const normalizedPrimary =
    !primaryHex || primaryHex.toUpperCase() === '#294E79' ? '#263D59' : primaryHex;

  return {
    primary: hexToRgb(normalizedPrimary, [38, 61, 89]),
    secondaryBlue: [57, 129, 184], // #3981B8
    softBlue: [234, 240, 246], // #EAF0F6
    surface: [245, 247, 250], // #F5F7FA
    white: [255, 255, 255],
    textPrimary: [36, 48, 64], // #243040
    textSecondary: [90, 103, 120], // #5A6778
    border: [220, 227, 236], // #DCE3EC
    accent: hexToRgb(accentHex, [213, 166, 109]),
    warningBg: [250, 244, 236],
    success: [62, 107, 88],
    successBg: [238, 245, 241],
  };
}
