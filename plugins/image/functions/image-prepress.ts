/**
 * Image slice 25: print & prepress verification (§40) — pure catalogue
 * and planners. Colour conversion, screening, trapping and PDF work
 * execute server-side (packages/server/src/image-prepress.ts); this module holds
 * the shared maths and rules both sides agree on.
 */

export type Cmyk = [number, number, number, number];
export type DotShape = 'round' | 'diamond' | 'square' | 'ellipse' | 'line';

export interface PrepressCase {
  id: string;
  group: string;
  label: string;
  detail: string;
  status: 'handled' | 'status';
  procedure: string;
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export const PREPRESS_CASES: PrepressCase[] = [
  {
    id: 'print-preview-proof',
    group: 'preview',
    label: 'Print preview matches proof',
    detail:
      'Proof preview is the CMYK round-trip of the composite, so print preview and soft proof agree pixel for pixel.',
    status: 'handled',
    procedure: 'image.prepressReport',
  },
  {
    id: 'separations-preview',
    group: 'preview',
    label: 'Separations preview per ink',
    detail:
      'Cyan/magenta/yellow/black plates plus spot plates, ink shown black on white with coverage per plate.',
    status: 'handled',
    procedure: 'image.prepressReport',
  },
  {
    id: 'overprint-preview',
    group: 'preview',
    label: 'Overprint preview',
    detail:
      'Inks multiply on paper instead of knocking out, so overprinting black and rich colours preview darker.',
    status: 'handled',
    procedure: 'image.prepressReport',
  },
  {
    id: 'trap-dialog',
    group: 'trap-ink',
    label: 'Trap (CMYK width)',
    detail:
      'Raster edge trap: the lighter colour spreads into the darker neighbour by the trap width in points.',
    status: 'handled',
    procedure: 'image.trapPreview',
  },
  {
    id: 'total-ink-limit',
    group: 'trap-ink',
    label: 'Total ink limit check',
    detail:
      'Maximum and mean total ink plus the share of pixels over the limit; separation caps CMY to honour it.',
    status: 'handled',
    procedure: 'image.prepressReport',
  },
  {
    id: 'rich-black',
    group: 'trap-ink',
    label: 'Rich black handling',
    detail:
      'Cool/warm/rich/registration black recipes with total-ink readout; report flags rich-black areas.',
    status: 'handled',
    procedure: 'image.prepressReport',
  },
  {
    id: 'halftone-screen',
    group: 'screen',
    label: 'Halftone screen dialog',
    detail:
      'Frequency (lpi), angle and dot shape per channel; classic CMYK angles, grey levels and moiré warnings.',
    status: 'handled',
    procedure: 'image.halftonePlate',
  },
  {
    id: 'pdfx-output-intent',
    group: 'pdf',
    label: 'PDF/X export with output intent',
    detail:
      'Press PDF with trim/bleed boxes, output-intent dictionary (embedded ICC when supplied) and PDF/X metadata.',
    status: 'handled',
    procedure: 'image.exportPdfX',
  },
  {
    id: 'press-validation',
    group: 'pdf',
    label: 'Press-ready PDF validation report',
    detail:
      'Rule-by-rule pass/warn/fail over boxes, intent, marks, plates, resolution, fonts and transparency.',
    status: 'handled',
    procedure: 'image.validatePdf',
  },
  {
    id: 'spot-plates',
    group: 'pdf',
    label: 'Spot colour plates in PDF/separations',
    detail:
      'Spot-named channels and duotone inks separate as named plates and export as plate pages.',
    status: 'handled',
    procedure: 'image.exportPdfX',
  },
  {
    id: 'marks',
    group: 'pdf',
    label: 'Registration/crop marks in print + PDF',
    detail: 'Crop marks, registration targets and CMYK colour bars placed outside the trim box.',
    status: 'handled',
    procedure: 'image.exportPdfX',
  },
];

export function searchPrepressCases(query = ''): PrepressCase[] {
  const q = fold(query.trim());
  if (!q) return PREPRESS_CASES;
  return PREPRESS_CASES.filter((c) =>
    fold(`${c.id} ${c.group} ${c.label} ${c.detail}`).includes(q),
  );
}

export function prepressSummary() {
  return {
    cases: PREPRESS_CASES.length,
    handled: PREPRESS_CASES.filter((c) => c.status === 'handled').length,
    status: PREPRESS_CASES.filter((c) => c.status === 'status').length,
  };
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** RGB (0..255) -> CMYK (0..1) with grey-component replacement + ink limit. */
export function rgbToCmykInk(r: number, g: number, b: number, gcr = 1, inkLimit = 3): Cmyk {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const k = (1 - Math.max(rn, gn, bn)) * clamp01(gcr);
  const denom = 1 - k || 1;
  let c = (1 - rn - k) / denom;
  let m = (1 - gn - k) / denom;
  let y = (1 - bn - k) / denom;
  const total = c + m + y + k;
  if (total > inkLimit && total > k) {
    const scale = Math.max(0, (inkLimit - k) / (total - k));
    c *= scale;
    m *= scale;
    y *= scale;
  }
  return [clamp01(c), clamp01(m), clamp01(y), clamp01(k)];
}

export function cmykToRgbInk(cmyk: Cmyk): [number, number, number] {
  const [c, m, y, k] = cmyk;
  return [
    Math.round(255 * (1 - c) * (1 - k)),
    Math.round(255 * (1 - m) * (1 - k)),
    Math.round(255 * (1 - y) * (1 - k)),
  ];
}

export const totalInkPct = (cmyk: Cmyk) => (cmyk[0] + cmyk[1] + cmyk[2] + cmyk[3]) * 100;

export interface RichBlackRecipe {
  id: string;
  label: string;
  cmyk: Cmyk;
  note: string;
}

export const RICH_BLACKS: RichBlackRecipe[] = [
  {
    id: 'rich',
    label: 'Rich black',
    cmyk: [0.6, 0.4, 0.4, 1],
    note: 'Deep neutral black for large areas.',
  },
  { id: 'cool', label: 'Cool black', cmyk: [0.7, 0.35, 0.25, 1], note: 'Cyan-leaning black.' },
  { id: 'warm', label: 'Warm black', cmyk: [0.35, 0.6, 0.4, 1], note: 'Magenta-leaning black.' },
  {
    id: 'registration',
    label: 'Registration black',
    cmyk: [1, 1, 1, 1],
    note: 'All plates 100% — marks only, never artwork (400% ink).',
  },
  { id: 'plain', label: 'Plain black (K only)', cmyk: [0, 0, 0, 1], note: 'Text and fine lines.' },
];

export function richBlackReport(inkLimitPct = 300) {
  return RICH_BLACKS.map((recipe) => ({
    ...recipe,
    totalInkPct: totalInkPct(recipe.cmyk),
    overLimit: totalInkPct(recipe.cmyk) > inkLimitPct,
  }));
}

/** Coverage stats over CMYK quads (0..1 each). */
export function analyzeInk(pixels: Cmyk[], inkLimitPct = 300) {
  const coverage = [0, 0, 0, 0];
  let maxInk = 0;
  let sumInk = 0;
  let over = 0;
  let richBlack = 0;
  for (const px of pixels) {
    px.forEach((v, ch) => {
      coverage[ch]! += v;
    });
    const total = totalInkPct(px);
    maxInk = Math.max(maxInk, total);
    sumInk += total;
    if (total > inkLimitPct) over++;
    if (px[3] > 0.9 && px[0] + px[1] + px[2] > 0.3) richBlack++;
  }
  const n = pixels.length || 1;
  return {
    pixels: pixels.length,
    coveragePct: coverage.map((v) => (v / n) * 100),
    maxInkPct: maxInk,
    meanInkPct: sumInk / n,
    overLimitPct: (over / n) * 100,
    richBlackPct: (richBlack / n) * 100,
    inkLimitPct,
  };
}

/**
 * Overprint composite: inks multiply on paper. Knockout keeps only the
 * top ink quad. Returns RGB 0..255.
 */
export function overprintRgb(
  inks: Cmyk[],
  mode: 'overprint' | 'knockout',
): [number, number, number] {
  if (!inks.length) return [255, 255, 255];
  if (mode === 'knockout') return cmykToRgbInk(inks[inks.length - 1]!);
  const combined: Cmyk = [0, 0, 0, 0];
  for (const ink of inks)
    for (let ch = 0; ch < 4; ch++) combined[ch] = 1 - (1 - combined[ch]!) * (1 - ink[ch]!);
  return cmykToRgbInk(combined);
}

/** Neutral density approximation used for trap order (darker wins). */
export function neutralDensity(cmyk: Cmyk): number {
  const [r, g, b] = cmykToRgbInk(cmyk);
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return -Math.log10(Math.max(0.01, lum));
}

export function trapPlan(
  a: Cmyk,
  b: Cmyk,
  widthPt: number,
  resolutionPpi = 300,
): {
  direction: 'a-spreads' | 'b-spreads' | 'none';
  widthPt: number;
  widthMm: number;
  widthPx: number;
  reason: string;
} {
  const widthPx = Math.max(0, Math.round((widthPt / 72) * resolutionPpi));
  const da = neutralDensity(a);
  const db = neutralDensity(b);
  if (Math.abs(da - db) < 0.05 || widthPx === 0)
    return {
      direction: 'none',
      widthPt,
      widthMm: (widthPt / 72) * 25.4,
      widthPx,
      reason: 'Colours are close in neutral density (or zero width) — no trap needed.',
    };
  const aSpreads = da < db;
  return {
    direction: aSpreads ? 'a-spreads' : 'b-spreads',
    widthPt,
    widthMm: (widthPt / 72) * 25.4,
    widthPx,
    reason: `Lighter colour spreads ${widthPt}pt into the darker neighbour so misregistration shows no paper gap.`,
  };
}

export interface HalftoneScreen {
  channel: string;
  frequencyLpi: number;
  angleDeg: number;
  shape: DotShape;
}

export const CLASSIC_SCREENS: HalftoneScreen[] = [
  { channel: 'cyan', frequencyLpi: 150, angleDeg: 15, shape: 'round' },
  { channel: 'magenta', frequencyLpi: 150, angleDeg: 75, shape: 'round' },
  { channel: 'yellow', frequencyLpi: 150, angleDeg: 0, shape: 'round' },
  { channel: 'black', frequencyLpi: 150, angleDeg: 45, shape: 'round' },
];

export function screenReport(screens: HalftoneScreen[], deviceDpi = 2400) {
  const warnings: string[] = [];
  for (const s of screens) {
    if (s.frequencyLpi < 20 || s.frequencyLpi > 400)
      warnings.push(`${s.channel}: frequency ${s.frequencyLpi}lpi outside the usual 20–400 range.`);
    if (s.angleDeg < 0 || s.angleDeg >= 180)
      warnings.push(`${s.channel}: angle ${s.angleDeg}° outside 0–180.`);
  }
  for (let i = 0; i < screens.length; i++)
    for (let j = i + 1; j < screens.length; j++) {
      const diff = Math.abs(screens[i]!.angleDeg - screens[j]!.angleDeg) % 90;
      const separation = Math.min(diff, 90 - diff);
      if (separation < 15)
        warnings.push(
          `Moiré risk: ${screens[i]!.channel} and ${screens[j]!.channel} screens are ${separation.toFixed(1)}° apart (< 15°).`,
        );
    }
  return {
    screens: screens.map((s) => ({
      ...s,
      greyLevels: Math.min(256, Math.floor((deviceDpi / Math.max(1, s.frequencyLpi)) ** 2) + 1),
      cellPx: deviceDpi / Math.max(1, s.frequencyLpi),
    })),
    deviceDpi,
    warnings,
  };
}

/**
 * Halftone threshold at a pixel: rotated grid cell, dot-shape distance
 * function. Ink where tone > threshold. x/y in device px, cellPx is
 * the screen cell size in px.
 */
export function halftoneThreshold(
  x: number,
  y: number,
  cellPx: number,
  angleDeg: number,
  shape: DotShape,
): number {
  const cell = Math.max(1, cellPx);
  const rad = (angleDeg * Math.PI) / 180;
  const u = (x * Math.cos(rad) + y * Math.sin(rad)) / cell;
  const v = (-x * Math.sin(rad) + y * Math.cos(rad)) / cell;
  const du = Math.abs(u - Math.floor(u) - 0.5) * 2; // 0 centre .. 1 edge
  const dv = Math.abs(v - Math.floor(v) - 0.5) * 2;
  switch (shape) {
    case 'square':
      return Math.max(du, dv) ** 2;
    case 'diamond':
      return (du + dv) ** 2 / 2;
    case 'ellipse':
      return ((du * du * 0.7 + dv * dv * 1.3) * Math.PI) / 4;
    case 'line':
      return dv;
    default:
      return ((du * du + dv * dv) * Math.PI) / 4;
  }
}

export interface MarkSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: 'crop' | 'registration';
}

/** Crop + registration marks for a trim box, all outside the trim. */
export function marksGeometry(
  trim: { x: number; y: number; width: number; height: number },
  offsetPt = 6,
  lengthPt = 24,
): { segments: MarkSegment[]; colorBars: { x: number; y: number; size: number; ink: string }[] } {
  const segments: MarkSegment[] = [];
  const corners: [number, number][] = [
    [trim.x, trim.y],
    [trim.x + trim.width, trim.y],
    [trim.x, trim.y + trim.height],
    [trim.x + trim.width, trim.y + trim.height],
  ];
  for (const [cx, cy] of corners) {
    const sx = cx === trim.x ? -1 : 1;
    const sy = cy === trim.y ? -1 : 1;
    segments.push({
      x1: cx + sx * offsetPt,
      y1: cy,
      x2: cx + sx * (offsetPt + lengthPt),
      y2: cy,
      kind: 'crop',
    });
    segments.push({
      x1: cx,
      y1: cy + sy * offsetPt,
      x2: cx,
      y2: cy + sy * (offsetPt + lengthPt),
      kind: 'crop',
    });
  }
  const regs: [number, number][] = [
    [trim.x + trim.width / 2, trim.y - offsetPt - 12],
    [trim.x + trim.width / 2, trim.y + trim.height + offsetPt + 12],
    [trim.x - offsetPt - 12, trim.y + trim.height / 2],
    [trim.x + trim.width + offsetPt + 12, trim.y + trim.height / 2],
  ];
  for (const [cx, cy] of regs) {
    segments.push({ x1: cx - 10, y1: cy, x2: cx + 10, y2: cy, kind: 'registration' });
    segments.push({ x1: cx, y1: cy - 10, x2: cx, y2: cy + 10, kind: 'registration' });
  }
  const inks = ['cyan', 'magenta', 'yellow', 'black', 'red', 'green', 'blue', 'registration'];
  const colorBars = inks.map((ink, i) => ({
    x: trim.x + i * 14,
    y: trim.y + trim.height + offsetPt + 4,
    size: 12,
    ink,
  }));
  return { segments, colorBars };
}

/** Plate-safe spot ink name (keeps the human name, strips PDF breakers). */
export function spotPlateName(name: string): string {
  const cleaned = name
    .replace(/[()<>[\]{}/%]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'Spot';
}

export interface PdfFacts {
  version: string;
  pdfxVersion: string | null;
  outputIntent: string | null;
  embeddedProfile: boolean;
  trimBox: boolean;
  bleedBox: boolean;
  marks: boolean;
  spotPlates: string[];
  effectivePpi: number | null;
  liveFonts: boolean;
  transparency: boolean;
}

export interface ValidationRule {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export function validatePressPdf(facts: PdfFacts, minPpi = 200): ValidationRule[] {
  const rule = (
    id: string,
    label: string,
    ok: boolean,
    detail: string,
    warnOnly = false,
  ): ValidationRule => ({
    id,
    label,
    status: ok ? 'pass' : warnOnly ? 'warn' : 'fail',
    detail,
  });
  return [
    rule(
      'pdfx-version',
      'PDF/X version declared',
      Boolean(facts.pdfxVersion),
      facts.pdfxVersion
        ? `GTS_PDFXVersion ${facts.pdfxVersion}`
        : 'No GTS_PDFXVersion in metadata.',
    ),
    rule(
      'output-intent',
      'Output intent present',
      Boolean(facts.outputIntent),
      facts.outputIntent ? `Output intent: ${facts.outputIntent}` : 'No output intent dictionary.',
    ),
    rule(
      'embedded-profile',
      'Output profile embedded',
      facts.embeddedProfile,
      facts.embeddedProfile
        ? 'DestOutputProfile ICC stream embedded.'
        : 'No embedded ICC profile — printer uses the named intent.',
      true,
    ),
    rule(
      'trim-box',
      'TrimBox set',
      facts.trimBox,
      facts.trimBox ? 'TrimBox present.' : 'TrimBox missing.',
    ),
    rule(
      'bleed-box',
      'BleedBox set',
      facts.bleedBox,
      facts.bleedBox ? 'BleedBox present.' : 'BleedBox missing.',
      true,
    ),
    rule(
      'marks',
      'Crop/registration marks',
      facts.marks,
      facts.marks ? 'Marks outside trim.' : 'No marks detected.',
      true,
    ),
    rule(
      'spot-plates',
      'Spot plates named',
      true,
      facts.spotPlates.length
        ? `Plates: ${facts.spotPlates.join(', ')}`
        : 'No spot plates (process only).',
    ),
    rule(
      'resolution',
      'Effective resolution',
      facts.effectivePpi === null || facts.effectivePpi >= minPpi,
      facts.effectivePpi === null
        ? 'Resolution not recorded.'
        : `${Math.round(facts.effectivePpi)} ppi effective (min ${minPpi}).`,
      facts.effectivePpi === null,
    ),
    rule(
      'fonts',
      'No live fonts',
      !facts.liveFonts,
      facts.liveFonts
        ? 'Live text fonts present — embed or outline.'
        : 'Raster/flattened content, no live fonts.',
    ),
    rule(
      'transparency',
      'Transparency flattened',
      !facts.transparency,
      facts.transparency
        ? 'Live transparency present (PDF/X-4 allows it; X-1a does not).'
        : 'No live transparency.',
    ),
  ];
}
