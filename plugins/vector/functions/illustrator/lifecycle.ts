/**
 * File / Home / document lifecycle (parity §1, slice 12): intent
 * presets, new-document specification (units, orientation, artboard
 * grid, colour mode, bleed), template gallery + user templates,
 * recent documents, open-as-copy/read-only sessions, save plans
 * (in place / as / copy, PDF-compatible, ICC, linked files, font
 * subsetting), autosave + recovery decisions, version history with
 * compare, close prompts, document setup, assign-vs-convert colour
 * profiles, and document fonts with find/replace. Pure functions over
 * the document model; persistence lives in the panel/server.
 */

import { omitUndefined, type PartialUndefined } from '@dockflow/lib/omit-undefined';
import { createDocument, normalizeDocument, type VectorDocument, type VectorNode } from './model';
import { convertColorMode } from './prepress';

export * from './lifecycle-templates';

export type DocumentUnit = 'pt' | 'px' | 'mm' | 'cm' | 'in' | 'ft-in' | 'pica';
export const DOCUMENT_UNITS: DocumentUnit[] = ['pt', 'px', 'mm', 'cm', 'in', 'ft-in', 'pica'];
/** Points per unit (CSS px at 72dpi = 1pt; pica = 12pt). */
const POINTS_PER_UNIT: Record<DocumentUnit, number> = {
  pt: 1,
  px: 1,
  mm: 72 / 25.4,
  cm: 72 / 2.54,
  in: 72,
  'ft-in': 72,
  pica: 12,
};
export function unitToPoints(value: number, unit: DocumentUnit): number {
  return value * POINTS_PER_UNIT[unit];
}
export function pointsToUnit(points: number, unit: DocumentUnit): number {
  return points / POINTS_PER_UNIT[unit];
}
/** Parse "8.5", "8.5in", "21cm", "1'6\"" / "1ft 6in" into points. */
export function parseLength(input: string, fallbackUnit: DocumentUnit = 'pt'): number | null {
  const text = input.trim().toLowerCase();
  const feetInches = text.match(/^(-?[\d.]+)\s*(?:'|ft)\s*(-?[\d.]+)?\s*(?:"|in)?$/);
  if (feetInches) {
    const feet = Number(feetInches[1]);
    const inches = feetInches[2] ? Number(feetInches[2]) : 0;
    if (!Number.isFinite(feet) || !Number.isFinite(inches)) return null;
    return (feet * 12 + inches) * 72;
  }
  const match = text.match(/^(-?[\d.]+)\s*(pt|px|mm|cm|in|pica|pc)?$/);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value)) return null;
  const unit =
    (match[2] === 'pc' ? 'pica' : (match[2] as DocumentUnit | undefined)) ?? fallbackUnit;
  return unitToPoints(value, unit);
}
export function formatLength(points: number, unit: DocumentUnit): string {
  if (unit === 'ft-in') {
    const totalInches = points / 72;
    const feet = Math.trunc(totalInches / 12);
    const inches = Math.round((totalInches - feet * 12) * 100) / 100;
    return `${feet}'${inches}"`;
  }
  const value = Math.round(pointsToUnit(points, unit) * 100) / 100;
  return `${value}${unit}`;
}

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
const mm = (v: number) => unitToPoints(v, 'mm');
const inch = (v: number) => v * 72;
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
export function intentPresets(intent: DocumentIntent): IntentPreset[] {
  return INTENT_PRESETS.filter((preset) => preset.intent === intent);
}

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
export function specFromPreset(preset: IntentPreset, name = preset.name): NewDocumentSpec {
  return {
    name,
    width: pointsToUnit(preset.width, preset.unit),
    height: pointsToUnit(preset.height, preset.unit),
    unit: preset.unit,
    orientation: preset.width > preset.height ? 'landscape' : 'portrait',
    artboardCount: 1,
    columns: 0,
    spacing: 20,
    colorMode: preset.colorMode,
    rasterEffectsResolution: preset.rasterEffectsResolution,
    previewMode: 'default',
    bleed: { top: preset.bleed, right: preset.bleed, bottom: preset.bleed, left: preset.bleed },
    bleedLinked: true,
  };
}
const clamp = (v: number, lo: number, hi: number) =>
  Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo;
export function normalizeNewDocumentSpec(
  input: PartialUndefined<NewDocumentSpec>,
): NewDocumentSpec {
  const base = specFromPreset(INTENT_PRESETS[0], 'Untitled artwork');
  const spec = { ...base, ...omitUndefined(input) };
  spec.name = (spec.name || 'Untitled artwork').slice(0, 200);
  spec.width = clamp(spec.width, 0.01, 100000);
  spec.height = clamp(spec.height, 0.01, 100000);
  if (!DOCUMENT_UNITS.includes(spec.unit)) spec.unit = 'pt';
  spec.artboardCount = Math.round(clamp(spec.artboardCount, 1, 1000));
  spec.columns = Math.round(clamp(spec.columns, 0, 100));
  spec.spacing = clamp(spec.spacing, 0, 10000);
  spec.rasterEffectsResolution = clamp(spec.rasterEffectsResolution, 36, 1200);
  const bleed = { ...base.bleed, ...spec.bleed };
  for (const side of ['top', 'right', 'bottom', 'left'] as const)
    bleed[side] = clamp(bleed[side], 0, 2000);
  if (spec.bleedLinked) {
    const value = bleed.top;
    bleed.right = value;
    bleed.bottom = value;
    bleed.left = value;
  }
  spec.bleed = bleed;
  return spec;
}
/** Build the document: artboards laid out in the requested grid. */
export function createFromSpec(input: PartialUndefined<NewDocumentSpec>): VectorDocument {
  const spec = normalizeNewDocumentSpec(input);
  let width = unitToPoints(spec.width, spec.unit);
  let height = unitToPoints(spec.height, spec.unit);
  if (spec.orientation === 'landscape' && width < height) [width, height] = [height, width];
  if (spec.orientation === 'portrait' && height < width) [width, height] = [height, width];
  const doc = createDocument(spec.name);
  doc.colorMode = spec.colorMode;
  doc.bleed = spec.bleed;
  doc.rasterEffectsResolution = spec.rasterEffectsResolution;
  doc.metadata.title = spec.name;
  const columns = spec.columns > 0 ? spec.columns : spec.artboardCount;
  doc.artboards = Array.from({ length: spec.artboardCount }, (_, index) => ({
    id: `artboard-${index + 1}`,
    name: `Artboard ${index + 1}`,
    x: (index % columns) * (width + spec.spacing),
    y: Math.floor(index / columns) * (height + spec.spacing),
    width,
    height,
  }));
  doc.activeArtboardId = doc.artboards[0]?.id ?? 'artboard-1';
  doc.viewPrefs.outlinePreview = spec.previewMode === 'outline';
  doc.viewPrefs.trimView = spec.previewMode === 'overprint';
  doc.viewPrefs.snapToPixel = spec.previewMode === 'pixel';
  doc.viewPrefs.rulerUnit = spec.unit === 'ft-in' || spec.unit === 'pica' ? 'pt' : spec.unit;
  return doc;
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
export const defaultSaveOptions = (format: SaveFormat = 'ai'): SaveOptions => ({
  format,
  compatibility: 'Illustrator 2024',
  pdfCompatible: true,
  embedIccProfile: true,
  includeLinkedFiles: false,
  fontSubsetThreshold: 100,
});
export interface SavePlan {
  action: 'update' | 'create' | 'download' | 'refused-read-only';
  filename: string;
  options: SaveOptions;
  /** Human-readable fidelity/size effects of the chosen options. */
  notes: string[];
  estimatedBytes: number;
}
export function saveFilename(name: string, format: SaveFormat): string {
  const clean =
    (name || 'Untitled artwork').replace(/[\\/:*?"<>|]/g, '-').trim() || 'Untitled artwork';
  const extension = SAVE_FORMATS.find((f) => f.id === format)?.extension ?? 'ai';
  return clean.toLowerCase().endsWith(`.${extension}`) ? clean : `${clean}.${extension}`;
}
export function planSave(
  doc: VectorDocument,
  session: DocumentSession,
  mode: 'save' | 'save-as' | 'save-copy',
  options: PartialUndefined<SaveOptions> = {},
  newName?: string,
): SavePlan {
  const merged = { ...defaultSaveOptions(session.format), ...omitUndefined(options) };
  merged.fontSubsetThreshold = clamp(merged.fontSubsetThreshold, 0, 100);
  const name = newName?.slice(0, 200) || session.name || doc.name;
  const notes: string[] = [];
  if (merged.format === 'ai' || merged.format === 'ait') {
    notes.push(
      merged.pdfCompatible
        ? 'PDF-compatible content included: other apps can place the file; size grows by the PDF stream.'
        : 'No PDF-compatible content: smaller file; other apps cannot place it and previews are unavailable.',
    );
  }
  if (merged.embedIccProfile)
    notes.push(
      `ICC profile embedded (${doc.colorMode === 'cmyk' ? 'Coated FOGRA39' : 'sRGB IEC61966-2.1'}).`,
    );
  const linked = collectNodes(doc).filter((n) => n.kind === 'image' && !n.embedded);
  if (merged.includeLinkedFiles && linked.length)
    notes.push(`${linked.length} linked file(s) embedded in the saved copy.`);
  else if (linked.length)
    notes.push(`${linked.length} linked file(s) stay external; relink on open if moved.`);
  notes.push(
    merged.fontSubsetThreshold >= 100
      ? 'Fonts subset to used glyphs.'
      : `Fonts subset only when under ${merged.fontSubsetThreshold}% of glyphs are used; otherwise embedded whole.`,
  );
  const baseBytes = JSON.stringify(doc).length;
  const estimatedBytes = Math.round(
    baseBytes *
      (merged.pdfCompatible && (merged.format === 'ai' || merged.format === 'ait') ? 1.6 : 1) +
      (merged.embedIccProfile ? 4096 : 0),
  );
  const action: SavePlan['action'] =
    session.readOnly && mode === 'save'
      ? 'refused-read-only'
      : mode === 'save' && session.documentId !== null && !session.isCopy
        ? 'update'
        : mode === 'save-copy'
          ? 'download'
          : 'create';
  return {
    action,
    filename: saveFilename(name, merged.format),
    options: merged,
    notes,
    estimatedBytes,
  };
}
export interface AutosaveSettings {
  enabled: boolean;
  intervalSeconds: number;
}
export const defaultAutosave = (): AutosaveSettings => ({ enabled: true, intervalSeconds: 120 });
export function autosaveDue(
  settings: AutosaveSettings,
  session: DocumentSession,
  lastSavedAt: number,
  now = Date.now(),
): boolean {
  if (!settings.enabled || !session.dirty || session.readOnly) return false;
  return now - lastSavedAt >= clamp(settings.intervalSeconds, 10, 3600) * 1000;
}
export interface RecoverySnapshot {
  name: string;
  savedAt: number;
  document: VectorDocument;
}
export function makeRecoverySnapshot(doc: VectorDocument, now = Date.now()): RecoverySnapshot {
  return { name: doc.name, savedAt: now, document: normalizeDocument(structuredClone(doc)) };
}
export function normalizeRecovery(input: unknown): RecoverySnapshot | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as Partial<RecoverySnapshot>;
  if (typeof raw.savedAt !== 'number' || !raw.document) return null;
  return {
    name: typeof raw.name === 'string' ? raw.name : 'Recovered document',
    savedAt: raw.savedAt,
    document: normalizeDocument(raw.document),
  };
}
/** A snapshot newer than the last explicit save is offered for restore. */
export function recoveryOffer(
  snapshot: RecoverySnapshot | null,
  lastSavedAt: number,
): RecoverySnapshot | null {
  return snapshot && snapshot.savedAt > lastSavedAt ? snapshot : null;
}
export type CloseDecision = 'close' | 'prompt-save' | 'prompt-read-only';
export function closeDecision(session: DocumentSession): CloseDecision {
  if (!session.dirty) return 'close';
  return session.readOnly ? 'prompt-read-only' : 'prompt-save';
}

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
export function documentSetup(doc: VectorDocument): DocumentSetup {
  return {
    unit: doc.viewPrefs.rulerUnit,
    bleed: { ...doc.bleed },
    bleedLinked:
      doc.bleed.top === doc.bleed.right &&
      doc.bleed.top === doc.bleed.bottom &&
      doc.bleed.top === doc.bleed.left,
    transparencyGrid: { ...doc.transparencyGrid },
    rasterEffectsResolution: doc.rasterEffectsResolution,
    typeOptions: { superscriptSize: 58.3, subscriptSize: 58.3, smallCapsSize: 70 },
  };
}
export function applyDocumentSetup(
  doc: VectorDocument,
  setup: PartialUndefined<DocumentSetup>,
): VectorDocument {
  const next = normalizeDocument(structuredClone(doc));
  if (setup.unit && setup.unit !== 'ft-in' && setup.unit !== 'pica')
    next.viewPrefs.rulerUnit = setup.unit;
  if (setup.bleed) {
    const bleed = { ...next.bleed, ...setup.bleed };
    for (const side of ['top', 'right', 'bottom', 'left'] as const)
      bleed[side] = clamp(bleed[side], 0, 2000);
    if (setup.bleedLinked) {
      bleed.right = bleed.top;
      bleed.bottom = bleed.top;
      bleed.left = bleed.top;
    }
    next.bleed = bleed;
  }
  if (setup.transparencyGrid)
    next.transparencyGrid = { ...next.transparencyGrid, ...setup.transparencyGrid };
  if (setup.rasterEffectsResolution)
    next.rasterEffectsResolution = clamp(setup.rasterEffectsResolution, 36, 1200);
  return next;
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
/**
 * Assign = reinterpret numbers under a new profile (colours shift on
 * screen, values unchanged). Convert = rewrite values to preserve
 * appearance (gamut shifts reported). Mode switch converts.
 */
export function changeColourProfile(
  doc: VectorDocument,
  target: { mode: 'rgb' | 'cmyk'; profile: string },
  action: 'assign' | 'convert',
  intent: RenderingIntent = 'relative-colorimetric',
  blackPointCompensation = true,
): ProfileChangeResult {
  if (action === 'assign') {
    return {
      document: { ...normalizeDocument(structuredClone(doc)), colorMode: target.mode },
      shifts: [],
      warning: `Assigned ${target.profile}: colour values are unchanged, so appearance shifts wherever the profiles differ.`,
    };
  }
  const converted =
    target.mode === doc.colorMode
      ? { document: normalizeDocument(structuredClone(doc)), shifts: [] }
      : convertColorMode(doc, target.mode);
  return {
    document: converted.document,
    shifts: converted.shifts,
    warning:
      converted.shifts.length > 0
        ? `Converted to ${target.profile} (${intent}${blackPointCompensation ? ', black point compensation' : ''}): ${converted.shifts.length} colour(s) sit outside the target gamut and shift.`
        : `Converted to ${target.profile} (${intent}${blackPointCompensation ? ', black point compensation' : ''}): no gamut shifts.`,
  };
}
export function collectNodes(doc: VectorDocument): VectorNode[] {
  const out: VectorNode[] = [];
  const walk = (nodes: VectorNode[]) => {
    for (const node of nodes) {
      out.push(node);
      if (node.kind === 'group') walk(node.children);
    }
  };
  walk(doc.nodes);
  return out;
}
export interface DocumentFont {
  family: string;
  styles: string[];
  uses: number;
  missing: boolean;
}
export function documentFonts(doc: VectorDocument, availableFamilies: string[]): DocumentFont[] {
  const available = new Set(availableFamilies.map((f) => f.toLowerCase()));
  const byFamily = new Map<string, DocumentFont>();
  for (const node of collectNodes(doc)) {
    if (node.kind !== 'text') continue;
    const family = node.character?.fontFamily ?? 'Noto Sans';
    const entry = byFamily.get(family) ?? {
      family,
      styles: [],
      uses: 0,
      missing: available.size > 0 && !available.has(family.toLowerCase()),
    };
    entry.uses += 1;
    byFamily.set(family, entry);
  }
  for (const style of doc.characterStyles) {
    const family = style.attrs.fontFamily;
    if (!family) continue;
    const entry = byFamily.get(family) ?? {
      family,
      styles: [],
      uses: 0,
      missing: available.size > 0 && !available.has(family.toLowerCase()),
    };
    if (!entry.styles.includes(style.name)) entry.styles.push(style.name);
    byFamily.set(family, entry);
  }
  return [...byFamily.values()].sort((a, b) => a.family.localeCompare(b.family));
}
/** Find Font: replace a family document-wide (text + character styles). */
export function replaceFont(
  doc: VectorDocument,
  from: string,
  to: string,
): { document: VectorDocument; replaced: number } {
  let replaced = 0;
  const mapNodes = (nodes: VectorNode[]): VectorNode[] =>
    nodes.map((node) => {
      if (node.kind === 'group') return { ...node, children: mapNodes(node.children) };
      if (node.kind === 'text' && (node.character?.fontFamily ?? 'Noto Sans') === from) {
        replaced += 1;
        return { ...node, character: { ...node.character, fontFamily: to } };
      }
      return node;
    });
  const next: VectorDocument = {
    ...doc,
    nodes: mapNodes(doc.nodes),
    characterStyles: doc.characterStyles.map((style) =>
      style.attrs.fontFamily === from
        ? { ...style, attrs: { ...style.attrs, fontFamily: to } }
        : style,
    ),
  };
  return { document: normalizeDocument(next), replaced };
}
