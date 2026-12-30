import type { VectorDocument } from './model';
import { unitToPoints } from './unit-to-points';

const mm = (v: number) => unitToPoints(v, 'mm');

const inch = (v: number) => v * 72;

export type DocumentUnit = 'pt' | 'px' | 'mm' | 'cm' | 'in' | 'ft-in' | 'pica';

export const DOCUMENT_UNITS: DocumentUnit[] = ['pt', 'px', 'mm', 'cm', 'in', 'ft-in', 'pica'];

/** Points per unit (CSS px at 72dpi = 1pt; pica = 12pt). */
export const POINTS_PER_UNIT: Record<DocumentUnit, number> = {
  pt: 1,
  px: 1,
  mm: 72 / 25.4,
  cm: 72 / 2.54,
  in: 72,
  'ft-in': 72,
  pica: 12,
};

export type DocumentIntent = 'print' | 'web' | 'mobile' | 'film-video' | 'art-illustration';

export interface IntentPreset {
  id: string;
  intent: DocumentIntent;
  name: string;
  width: number; // points
  height: number;
  unit: DocumentUnit;
  colorMode: 'rgb' | 'cmyk';
  rasterEffectsResolution: number;
  bleed: number; // points, all sides
}

export const INTENT_PRESETS: [IntentPreset, ...IntentPreset[]] = [
  {
    id: 'print-a4',
    intent: 'print',
    name: 'A4',
    width: mm(210),
    height: mm(297),
    unit: 'mm',
    colorMode: 'cmyk',
    rasterEffectsResolution: 300,
    bleed: mm(3),
  },
  {
    id: 'print-a3',
    intent: 'print',
    name: 'A3',
    width: mm(297),
    height: mm(420),
    unit: 'mm',
    colorMode: 'cmyk',
    rasterEffectsResolution: 300,
    bleed: mm(3),
  },
  {
    id: 'print-letter',
    intent: 'print',
    name: 'Letter',
    width: inch(8.5),
    height: inch(11),
    unit: 'in',
    colorMode: 'cmyk',
    rasterEffectsResolution: 300,
    bleed: inch(0.125),
  },
  {
    id: 'print-tabloid',
    intent: 'print',
    name: 'Tabloid',
    width: inch(11),
    height: inch(17),
    unit: 'in',
    colorMode: 'cmyk',
    rasterEffectsResolution: 300,
    bleed: inch(0.125),
  },
  {
    id: 'web-1920',
    intent: 'web',
    name: 'Web 1920 × 1080',
    width: 1920,
    height: 1080,
    unit: 'px',
    colorMode: 'rgb',
    rasterEffectsResolution: 72,
    bleed: 0,
  },
  {
    id: 'web-1366',
    intent: 'web',
    name: 'Web 1366 × 768',
    width: 1366,
    height: 768,
    unit: 'px',
    colorMode: 'rgb',
    rasterEffectsResolution: 72,
    bleed: 0,
  },
  {
    id: 'web-common',
    intent: 'web',
    name: 'Common 1024 × 768',
    width: 1024,
    height: 768,
    unit: 'px',
    colorMode: 'rgb',
    rasterEffectsResolution: 72,
    bleed: 0,
  },
  {
    id: 'mobile-iphone',
    intent: 'mobile',
    name: 'iPhone',
    width: 390,
    height: 844,
    unit: 'px',
    colorMode: 'rgb',
    rasterEffectsResolution: 72,
    bleed: 0,
  },
  {
    id: 'mobile-ipad',
    intent: 'mobile',
    name: 'iPad',
    width: 820,
    height: 1180,
    unit: 'px',
    colorMode: 'rgb',
    rasterEffectsResolution: 72,
    bleed: 0,
  },
  {
    id: 'mobile-android',
    intent: 'mobile',
    name: 'Android',
    width: 412,
    height: 915,
    unit: 'px',
    colorMode: 'rgb',
    rasterEffectsResolution: 72,
    bleed: 0,
  },
  {
    id: 'film-hd',
    intent: 'film-video',
    name: 'HDTV 1080',
    width: 1920,
    height: 1080,
    unit: 'px',
    colorMode: 'rgb',
    rasterEffectsResolution: 72,
    bleed: 0,
  },
  {
    id: 'film-4k',
    intent: 'film-video',
    name: '4K UHD',
    width: 3840,
    height: 2160,
    unit: 'px',
    colorMode: 'rgb',
    rasterEffectsResolution: 72,
    bleed: 0,
  },
  {
    id: 'film-dv',
    intent: 'film-video',
    name: 'DV NTSC',
    width: 720,
    height: 480,
    unit: 'px',
    colorMode: 'rgb',
    rasterEffectsResolution: 72,
    bleed: 0,
  },
  {
    id: 'art-square',
    intent: 'art-illustration',
    name: 'Square 1000',
    width: 1000,
    height: 1000,
    unit: 'px',
    colorMode: 'rgb',
    rasterEffectsResolution: 150,
    bleed: 0,
  },
  {
    id: 'art-poster',
    intent: 'art-illustration',
    name: 'Poster 11 × 17 in',
    width: inch(11),
    height: inch(17),
    unit: 'in',
    colorMode: 'rgb',
    rasterEffectsResolution: 300,
    bleed: inch(0.125),
  },
  {
    id: 'art-canvas',
    intent: 'art-illustration',
    name: 'Canvas 24 × 36 in',
    width: inch(24),
    height: inch(36),
    unit: 'in',
    colorMode: 'rgb',
    rasterEffectsResolution: 150,
    bleed: 0,
  },
];

export interface NewDocumentSpec {
  name: string;
  width: number; // in `unit`
  height: number;
  unit: DocumentUnit;
  orientation: 'portrait' | 'landscape';
  artboardCount: number;
  /** Grid arrangement; columns 0 = single row. */
  columns: number;
  /** Gap between artboards, points. */
  spacing: number;
  colorMode: 'rgb' | 'cmyk';
  rasterEffectsResolution: number;
  previewMode: 'default' | 'outline' | 'pixel' | 'overprint';
  bleed: { top: number; right: number; bottom: number; left: number }; // points
  bleedLinked: boolean;
}

// --- Open sessions, save plans, autosave, recovery ---------------------
export interface DocumentSession {
  /** Account id the session saves to; null = unsaved/local. */
  documentId: number | null;
  name: string;
  format: SaveFormat;
  readOnly: boolean;
  /** Opened as a copy: saves create a new document, original untouched. */
  isCopy: boolean;
  dirty: boolean;
}

export type SaveFormat = 'ai' | 'ait' | 'pdf' | 'eps' | 'svg' | 'svgz' | 'dxf';

export const SAVE_FORMATS: { id: SaveFormat; label: string; extension: string }[] = [
  { id: 'ai', label: 'Adobe Illustrator (.ai)', extension: 'ai' },
  { id: 'ait', label: 'Illustrator Template (.ait)', extension: 'ait' },
  { id: 'pdf', label: 'Adobe PDF (.pdf)', extension: 'pdf' },
  { id: 'eps', label: 'Illustrator EPS (.eps)', extension: 'eps' },
  { id: 'svg', label: 'SVG (.svg)', extension: 'svg' },
  { id: 'svgz', label: 'Compressed SVG (.svgz)', extension: 'svgz' },
  { id: 'dxf', label: 'AutoCAD Interchange (.dxf)', extension: 'dxf' },
];

export interface SaveOptions {
  format: SaveFormat;
  /** Compatibility version label recorded in the file/report. */
  compatibility: string;
  pdfCompatible: boolean;
  embedIccProfile: boolean;
  includeLinkedFiles: boolean;
  /** Subset fonts when less than this percent of glyphs are used. */
  fontSubsetThreshold: number;
}

export interface SavePlan {
  action: 'update' | 'create' | 'download' | 'refused-read-only';
  filename: string;
  options: SaveOptions;
  /** Human-readable fidelity/size effects of the chosen options. */
  notes: string[];
  estimatedBytes: number;
}

export interface AutosaveSettings {
  enabled: boolean;
  intervalSeconds: number;
}

export interface RecoverySnapshot {
  name: string;
  savedAt: number;
  document: VectorDocument;
}

export type CloseDecision = 'close' | 'prompt-save' | 'prompt-read-only';

// --- Document setup, colour profiles, fonts ----------------------------
export interface DocumentSetup {
  unit: DocumentUnit;
  bleed: { top: number; right: number; bottom: number; left: number };
  bleedLinked: boolean;
  transparencyGrid: VectorDocument['transparencyGrid'];
  rasterEffectsResolution: number;
  /** Type options: baseline shift / superscript / subscript / small caps %. */
  typeOptions: { superscriptSize: number; subscriptSize: number; smallCapsSize: number };
}

export const COLOUR_PROFILES = {
  rgb: ['sRGB IEC61966-2.1', 'Adobe RGB (1998)', 'Display P3', 'ProPhoto RGB'],
  cmyk: ['Coated FOGRA39', 'US Web Coated (SWOP) v2', 'Japan Color 2001 Coated', 'PSO Coated v3'],
} as const;

export type RenderingIntent =
  'perceptual' | 'relative-colorimetric' | 'saturation' | 'absolute-colorimetric';

export interface ProfileChangeResult {
  document: VectorDocument;
  /** Colours that shift under a conversion; empty for assign. */
  shifts: { from: string; to: string; name: string }[];
  warning: string;
}

export interface DocumentFont {
  family: string;
  styles: string[];
  uses: number;
  missing: boolean;
}
export { autosaveDue } from './autosave-due';
export { defaultAutosave } from './default-autosave';
export { makeRecoverySnapshot } from './make-recovery-snapshot';
export { normalizeRecovery } from './normalize-recovery';
export { recoveryOffer } from './recovery-offer';
