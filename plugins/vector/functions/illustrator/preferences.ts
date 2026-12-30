import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import {
  defaultVectorPreferences,
  normalizeVectorPreferences,
  type VectorPreferences,
} from './workspace';
/**
 * Preferences depth engine (parity §23, slice 29). The catalogue is
 * the single source the panel renders from and normalisation clamps
 * against: every section/field of VectorPreferences as data, with
 * kind, range, options and search keywords. Pure functions only;
 * persistence stays with the panel (localStorage + settings path).
 */

export type PreferenceKind = 'boolean' | 'number' | 'select' | 'color' | 'text';

export interface PreferenceField {
  section: string;
  key: string;
  label: string;
  kind: PreferenceKind;
  min?: number;
  max?: number;
  step?: number;
  options?: [string, string][];
  keywords: string;
}

export interface PreferenceSection {
  id: string;
  label: string;
  fields: PreferenceField[];
}

const SECTION_LABELS: Record<string, string> = {
  general: 'General',
  selectionAnchor: 'Selection & Anchor Display',
  type: 'Type',
  units: 'Units',
  guidesGrid: 'Guides & Grid / Smart Guides',
  userInterface: 'User Interface',
  performance: 'Performance',
  fileHandling: 'File Handling & Clipboard',
  appearanceOfBlack: 'Appearance of Black',
  accessibility: 'Accessibility',
  slices: 'Slices',
  hyphens: 'Hyphens',
  scratch: 'Plug-ins & Scratch Disks',
};

const LABELS: Record<string, string> = {
  keyboardIncrement: 'Keyboard increment (pt)',
  constrainAngle: 'Constrain angle °',
  cornerRadius: 'Corner radius (pt)',
  toolTips: 'Show tool tips',
  richToolTips: 'Rich tool tips',
  antiAliasedArtwork: 'Anti-aliased artwork',
  preciseCursors: 'Precise cursors',
  transformPatternTiles: 'Transform pattern tiles',
  scaleStrokes: 'Scale strokes & effects',
  usePreviewBounds: 'Use preview bounds',
  tolerance: 'Selection tolerance (px)',
  anchorSize: 'Anchor size',
  handleSize: 'Handle size',
  highlightOnHover: 'Highlight anchors on hover',
  showHandles: 'Show handles',
  anchorStyle: 'Anchor style',
  handleStyle: 'Handle style',
  anchorColor: 'Anchor colour',
  sizeIncrement: 'Size increment (pt)',
  leadingIncrement: 'Leading increment (pt)',
  baselineShiftIncrement: 'Baseline shift increment (pt)',
  trackingIncrement: 'Tracking increment',
  greekingBelow: 'Greek text below (pt)',
  fontPreviewSize: 'Font preview size',
  missingGlyphProtection: 'Missing glyph protection',
  selectTypeByPath: 'Select type object by path',
  general: 'General unit',
  stroke: 'Stroke unit',
  type: 'Type unit',
  eastAsian: 'East Asian unit',
  guideColor: 'Guide colour',
  guideStyle: 'Guide style',
  gridlineEvery: 'Gridline every (pt)',
  subdivisions: 'Grid subdivisions',
  gridsInBack: 'Grids in back',
  smartGuides: 'Smart Guides',
  smartGuideLabels: 'Smart Guide labels',
  constructionGuides: 'Construction guides',
  objectHighlighting: 'Object highlighting',
  spacingGuides: 'Spacing guides',
  smartGuideColor: 'Smart Guide colour',
  transformToolGuides: 'Transform tool guides',
  anchorPathLabels: 'Anchor/path labels',
  measurementLabels: 'Measurement labels',
  glyphGuides: 'Glyph guides',
  brightness: 'UI brightness',
  canvasColor: 'Canvas colour',
  autoCollapsePanels: 'Auto-collapse icon panels',
  touchWorkspace: 'Touch workspace',
  gpuPreview: 'GPU preview',
  animatedZoom: 'Animated zoom',
  realTimeDrawing: 'Real-time drawing',
  historyStates: 'History states',
  pdfCompatibility: 'PDF/AI compatibility',
  updateLinkedFiles: 'Update linked files',
  clipboardFormat: 'Clipboard format',
  copyAsSvg: 'Copy as SVG',
  display: 'Black on screen',
  export: 'Black on export/print',
  highContrastUi: 'High-contrast UI',
  guideColorCvd: 'Guide colour (colour-vision)',
  selectionColorCvd: 'Selection colour (colour-vision)',
  announceSelection: 'Announce selection (screen reader)',
  showNumbers: 'Show slice numbers',
  lineColor: 'Slice line colour',
  language: 'Hyphenation language',
  hyphenate: 'Hyphenate',
  storageQuotaMb: 'Scratch storage quota (MB)',
  pluginsFolder: 'Plug-ins folder',
};

const RANGES: Record<string, [number, number, number]> = {
  keyboardIncrement: [0.01, 100, 0.5],
  constrainAngle: [-360, 360, 1],
  cornerRadius: [0, 200, 1],
  tolerance: [0, 20, 1],
  anchorSize: [1, 12, 1],
  handleSize: [1, 12, 1],
  sizeIncrement: [0.1, 100, 0.5],
  leadingIncrement: [0.1, 100, 0.5],
  baselineShiftIncrement: [0.1, 100, 0.5],
  trackingIncrement: [1, 1000, 5],
  greekingBelow: [0, 72, 1],
  fontPreviewSize: [6, 72, 1],
  gridlineEvery: [1, 1000, 1],
  subdivisions: [1, 100, 1],
  historyStates: [1, 1000, 10],
  storageQuotaMb: [64, 1048576, 64],
};

const OPTIONS: Record<string, [string, string][]> = {
  anchorStyle: [
    ['square', 'Square'],
    ['round', 'Round'],
  ],
  handleStyle: [
    ['square', 'Square'],
    ['round', 'Round'],
  ],
  general: [
    ['pt', 'Points'],
    ['mm', 'Millimetres'],
    ['cm', 'Centimetres'],
    ['in', 'Inches'],
    ['px', 'Pixels'],
  ],
  stroke: [
    ['pt', 'Points'],
    ['mm', 'Millimetres'],
    ['px', 'Pixels'],
  ],
  type: [
    ['pt', 'Points'],
    ['px', 'Pixels'],
  ],
  eastAsian: [
    ['q', 'Q (0.25 mm)'],
    ['h', 'H (0.25 mm)'],
    ['pt', 'Points'],
  ],
  guideStyle: [
    ['lines', 'Lines'],
    ['dots', 'Dots'],
  ],
  brightness: [
    ['dark', 'Dark'],
    ['medium-dark', 'Medium dark'],
    ['medium-light', 'Medium light'],
    ['light', 'Light'],
  ],
  updateLinkedFiles: [
    ['ask', 'Ask'],
    ['always', 'Always'],
    ['never', 'Never'],
  ],
  clipboardFormat: [
    ['svg', 'SVG'],
    ['pdf', 'PDF'],
    ['aicb', 'AICB'],
  ],
  display: [
    ['accurate', 'Accurate black'],
    ['rich', 'Rich black'],
  ],
  export: [
    ['accurate', 'Accurate black'],
    ['rich', 'Rich black'],
  ],
};

function fieldKind(key: string, value: unknown): PreferenceKind {
  if (OPTIONS[key]) return 'select';
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'string' && value.startsWith('#')) return 'color';
  return 'text';
}

function buildCatalogue(): PreferenceSection[] {
  const defaults = defaultVectorPreferences() as unknown as Record<string, Record<string, unknown>>;
  return Object.entries(defaults).map(([section, fields]) => ({
    id: section,
    label: SECTION_LABELS[section] ?? section,
    fields: Object.entries(fields).map(([key, value]) => {
      const kind = fieldKind(key, value);
      const range = RANGES[key];
      return {
        section,
        key,
        label: LABELS[key] ?? key,
        kind,
        ...(kind === 'number' && range ? { min: range[0], max: range[1], step: range[2] } : {}),
        ...(OPTIONS[key] ? { options: OPTIONS[key] } : {}),
        keywords: `${section} ${key} ${LABELS[key] ?? ''}`.toLowerCase(),
      };
    }),
  }));
}

export const PREFERENCE_CATALOGUE: PreferenceSection[] = buildCatalogue();

export const preferenceFieldCount = (): number =>
  PREFERENCE_CATALOGUE.reduce((n, s) => n + s.fields.length, 0);

/** Strict normalisation: shape-checked, then catalogue-clamped. */
export function normalizePreferencesStrict(input: unknown): VectorPreferences {
  const prefs = normalizeVectorPreferences(input) as unknown as Record<
    string,
    Record<string, unknown>
  >;
  const defaults = defaultVectorPreferences() as unknown as Record<string, Record<string, unknown>>;
  for (const section of PREFERENCE_CATALOGUE) {
    const sectionPrefs = prefs[section.id];
    const sectionDefaults = defaults[section.id];
    if (!sectionPrefs) continue;
    for (const field of section.fields) {
      const value = sectionPrefs[field.key];
      if (field.kind === 'number' && typeof value === 'number') {
        sectionPrefs[field.key] = Math.min(field.max ?? value, Math.max(field.min ?? value, value));
      } else if (
        field.kind === 'select' &&
        field.options &&
        !field.options.some(([v]) => v === value)
      ) {
        sectionPrefs[field.key] = sectionDefaults?.[field.key];
      } else if (field.kind === 'text' && typeof value === 'string') {
        sectionPrefs[field.key] = value.slice(0, 200);
      }
    }
  }
  return prefs as unknown as VectorPreferences;
}

export interface PreferenceChange {
  section: string;
  key: string;
  label: string;
  value: unknown;
  defaultValue: unknown;
}

/** Fields differing from defaults, in catalogue order. */
export function preferenceDiff(prefs: VectorPreferences): PreferenceChange[] {
  const current = normalizePreferencesStrict(prefs) as unknown as Record<
    string,
    Record<string, unknown>
  >;
  const defaults = defaultVectorPreferences() as unknown as Record<string, Record<string, unknown>>;
  const changes: PreferenceChange[] = [];
  for (const section of PREFERENCE_CATALOGUE) {
    for (const field of section.fields) {
      const value = current[section.id]?.[field.key];
      const defaultValue = defaults[section.id]?.[field.key];
      if (value !== defaultValue) {
        changes.push({
          section: section.id,
          key: field.key,
          label: field.label,
          value,
          defaultValue,
        });
      }
    }
  }
  return changes;
}

export function resetPreferences(prefs: VectorPreferences, sectionId?: string): VectorPreferences {
  const defaults = defaultVectorPreferences();
  if (!sectionId) return defaults;
  const current = normalizePreferencesStrict(prefs);
  if (!(sectionId in defaults)) return current;
  return {
    ...current,
    [sectionId]: (defaults as unknown as Record<string, unknown>)[sectionId],
  } as VectorPreferences;
}

export const exportPreferences = (prefs: VectorPreferences): string =>
  JSON.stringify(
    {
      kind: 'dockflow-vector-preferences',
      version: 1,
      preferences: normalizePreferencesStrict(prefs),
    },
    null,
    2,
  );

export function importPreferences(json: string): VectorPreferences {
  const parsed = JSON.parse(json) as { preferences?: unknown };
  return normalizePreferencesStrict(parsed.preferences ?? parsed);
}

const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Diacritics-folded search over section/field labels + keywords. */
export function searchPreferences(query: string): PreferenceField[] {
  const q = fold(query.trim());
  if (!q) return PREFERENCE_CATALOGUE.flatMap((s) => s.fields);
  return PREFERENCE_CATALOGUE.flatMap((section) =>
    section.fields.filter((f) => fold(`${section.label} ${f.label} ${f.keywords}`).includes(q)),
  );
}

/** Arrow-key nudge distance; Shift multiplies by 10 (Illustrator). */
export const nudgeDistance = (prefs: VectorPreferences, shift: boolean): number =>
  prefs.general.keyboardIncrement * (shift ? 10 : 1);

/** Snap an angle to the constrain-angle grid (0 = free). */
export function constrainSnapAngle(prefs: VectorPreferences, angle: number): number {
  const step = Math.abs(prefs.general.constrainAngle);
  if (!step || !Number.isFinite(angle)) return angle;
  return Math.round(angle / step) * step;
}

/** Type greeking: text below the threshold renders as grey bars. */
export const isGreeked = (prefs: VectorPreferences, fontSizePt: number): boolean =>
  prefs.type.greekingBelow > 0 && fontSizePt < prefs.type.greekingBelow;

/** Undo/redo depth from Performance preferences (stock 100, catalogue range 1–1000). */
export function historyCap(prefs: VectorPreferences): number {
  const value = prefs.performance.historyStates;
  if (!Number.isFinite(value)) return 100;
  return Math.min(1000, Math.max(1, Math.round(value)));
}

/**
 * Push a history entry and trim the oldest entries to the preferred
 * depth, in place (the panel holds the stacks in refs). Trimming all
 * excess at once means lowering the preference takes effect on the
 * next edit, not one entry per edit.
 */
export function pushVectorHistory<T>(stack: T[], entry: T, prefs: VectorPreferences): T[] {
  stack.push(entry);
  const excess = stack.length - historyCap(prefs);
  if (excess > 0) stack.splice(0, excess);
  return stack;
}

/** Rich vs accurate black as CMYK percentages. */
export function richBlack(
  prefs: VectorPreferences,
  mode: 'display' | 'export',
): { c: number; m: number; y: number; k: number } {
  return prefs.appearanceOfBlack[mode] === 'rich'
    ? { c: 60, m: 40, y: 40, k: 100 }
    : { c: 0, m: 0, y: 0, k: 100 };
}

const UNIT_TO_PT: Record<string, number> = {
  pt: 1,
  px: 0.75,
  mm: 72 / 25.4,
  cm: 72 / 2.54,
  in: 72,
  q: 0.25 * (72 / 25.4),
  h: 0.25 * (72 / 25.4),
};

export function convertUnit(value: number, from: string, to: string): number {
  const a = UNIT_TO_PT[from];
  const b = UNIT_TO_PT[to];
  if (!a || !b || !Number.isFinite(value)) return value;
  return (value * a) / b;
}

export function scratchQuotaCheck(
  prefs: VectorPreferences,
  usedMb: number,
): { quotaMb: number; usedMb: number; over: boolean; remainingMb: number } {
  const quotaMb = prefs.scratch.storageQuotaMb;
  const used = Math.max(0, Number.isFinite(usedMb) ? usedMb : 0);
  return { quotaMb, usedMb: used, over: used > quotaMb, remainingMb: Math.max(0, quotaMb - used) };
}

/** localStorage key WorkspacePanel persists preferences under. */
export const VECTOR_WORKSPACE_STORAGE_KEY = 'dockflow-vector-workspace-v1';
/** Same-tab event WorkspacePanel dispatches after a preference edit. */
export const VECTOR_PREFERENCES_EVENT = 'dockflow:vector-preferences';

/** Live preferences for the canvas panel (defaults when unset/corrupt). */
export function loadVectorPreferences(): VectorPreferences {
  try {
    const raw = readScopedMirror(VECTOR_WORKSPACE_STORAGE_KEY);
    if (!raw) return defaultVectorPreferences();
    const parsed = JSON.parse(raw) as { preferences?: unknown };
    return normalizePreferencesStrict(parsed.preferences);
  } catch {
    return defaultVectorPreferences();
  }
}

/** Canvas surround colour (stock #2b2b2e). */
export function vectorCanvasColor(prefs: VectorPreferences): string {
  const value = prefs.userInterface.canvasColor;
  return /^#[0-9a-f]{6}$/i.test(value) ? value : '#2b2b2e';
}

/** Precise-cursors preference forces a crosshair over the canvas. */
export function vectorCanvasCursor(
  prefs: VectorPreferences,
  toolCursor: string | undefined,
): string | undefined {
  return prefs.general.preciseCursors ? 'crosshair' : toolCursor;
}

/* settings-dead-b2: guides/grid, smart guides, UI prefs wired.
 * Catalogue defaults equal the document viewPrefs defaults, so a
 * non-default preference wins and stock behaviour is unchanged. */

export function vectorGuideColor(prefs: VectorPreferences, docColor: string): string {
  const value = prefs.guidesGrid.guideColor;
  return value !== '#4dabf7' && /^#[0-9a-f]{6}$/i.test(value) ? value : docColor;
}

/** Guide dash pattern: dots preference wins, else the document style. */
export function vectorGuideDash(prefs: VectorPreferences, docStyle: string): string | undefined {
  if (prefs.guidesGrid.guideStyle === 'dots') return '0.1 4';
  return docStyle === 'dashed' ? '6 4' : undefined;
}

export function vectorGridSpacing(prefs: VectorPreferences, docSpacing: number): number {
  const value = prefs.guidesGrid.gridlineEvery;
  return value !== 36 && value > 0 ? value : docSpacing;
}

export function vectorGridSubdivisions(prefs: VectorPreferences, docValue: number): number {
  const value = Math.round(prefs.guidesGrid.subdivisions);
  return value !== 4 && value >= 1 ? Math.min(100, value) : docValue;
}

/** Grid behind artwork unless preference or document puts it in front. */
export function vectorGridInFront(prefs: VectorPreferences, docInFront: boolean): boolean {
  return !prefs.guidesGrid.gridsInBack || docInFront;
}

export function vectorSmartGuidesEnabled(
  prefs: VectorPreferences,
  drawingEnabled: boolean,
): boolean {
  return prefs.guidesGrid.smartGuides && drawingEnabled;
}

export function vectorSmartGuideColor(prefs: VectorPreferences): string {
  const value = prefs.guidesGrid.smartGuideColor;
  return /^#[0-9a-f]{6}$/i.test(value) ? value : '#e8590c';
}

/** Constrain angle: non-zero preference wins over drawing options. */
export function vectorConstrainAngle(prefs: VectorPreferences, drawingAngle: number): number {
  return prefs.general.constrainAngle !== 0 ? prefs.general.constrainAngle : drawingAngle;
}

export interface VectorAnchorDisplay {
  /** Anchor marker diameter in screen px (stock 7). */
  anchorPx: number;
  /** Bezier/bounding-box handle diameter in screen px (stock 7). */
  handlePx: number;
  /** Hover-highlight ring diameter in screen px (stock 11). */
  hoverPx: number;
  /** Hover pick radius in screen px (stock 8; non-default tolerance wins). */
  hoverRadiusPx: number;
  anchorStyle: 'square' | 'round';
  handleStyle: 'square' | 'round';
  /** Marker stroke/fill colour; stock keeps the theme ring token. */
  color: string;
  showHandles: boolean;
  highlightOnHover: boolean;
}

/**
 * Selection & Anchor Display preferences resolved for the canvas
 * overlay. Every catalogue field in the section drives rendering:
 * sizes/styles/colour shape the markers, showHandles hides bezier
 * handle lines+knobs, highlightOnHover gates the hover ring, and a
 * non-default selection tolerance sets the hover pick radius.
 * Stock values reproduce the previous hardcoded overlay exactly.
 */
export function vectorAnchorDisplay(prefs: VectorPreferences): VectorAnchorDisplay {
  const sel = prefs.selectionAnchor;
  const clampSize = (v: number): number =>
    Math.min(12, Math.max(1, Number.isFinite(v) ? Math.round(v) : 3));
  const anchorPx = clampSize(sel.anchorSize) * 2 + 1;
  const handlePx = clampSize(sel.handleSize) * 2 + 1;
  const tolerance = Number.isFinite(sel.tolerance) ? sel.tolerance : 3;
  return {
    anchorPx,
    handlePx,
    hoverPx: anchorPx + 4,
    hoverRadiusPx: tolerance !== 3 ? Math.min(20, Math.max(1, tolerance)) : 8,
    anchorStyle: sel.anchorStyle === 'round' ? 'round' : 'square',
    handleStyle: sel.handleStyle === 'square' ? 'square' : 'round',
    color:
      sel.anchorColor !== '#1971c2' && /^#[0-9a-f]{6}$/i.test(sel.anchorColor)
        ? sel.anchorColor
        : 'var(--ring)',
    showHandles: sel.showHandles,
    highlightOnHover: sel.highlightOnHover,
  };
}

/** UI brightness filter for the canvas surround (stock dark = none). */
export function vectorBrightnessFilter(prefs: VectorPreferences): string | undefined {
  switch (prefs.userInterface.brightness) {
    case 'medium-dark':
      return 'brightness(1.15)';
    case 'medium-light':
      return 'brightness(1.35)';
    case 'light':
      return 'brightness(1.6)';
    default:
      return undefined;
  }
}

/* Performance preferences wired: every catalogue field in the section
 * drives the canvas — gpuPreview picks the renderer backend,
 * animatedZoom eases wheel zoom, realTimeDrawing gates the live stroke
 * preview, historyStates caps the undo stack. Stock values keep the
 * previous behaviour (WebGPU when available, preview on, cap 100);
 * animated zoom now actually animates, as its stock-on value promises. */

export interface VectorPerformance {
  gpuPreview: boolean;
  animatedZoom: boolean;
  realTimeDrawing: boolean;
  historyCap: number;
}

export function vectorPerformance(prefs: VectorPreferences): VectorPerformance {
  return {
    gpuPreview: prefs.performance.gpuPreview,
    animatedZoom: prefs.performance.animatedZoom,
    realTimeDrawing: prefs.performance.realTimeDrawing,
    historyCap: historyCap(prefs),
  };
}

/** Undo stack trimmed to the newest `cap` entries (cap clamped ≥ 1). */
export function trimVectorHistory<T>(stack: readonly T[], cap: number): T[] {
  const limit = Math.max(1, Math.round(Number.isFinite(cap) ? cap : 100));
  return stack.length > limit ? stack.slice(stack.length - limit) : [...stack];
}

export interface VectorViewTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}

/** Animated-zoom frame: ease-out cubic from `from` to `to`; progress
 * 0 returns `from`, ≥ 1 returns `to` exactly so zoom lands precise. */
export function vectorZoomFrame(
  from: VectorViewTransform,
  to: VectorViewTransform,
  progress: number,
): VectorViewTransform {
  if (!Number.isFinite(progress) || progress <= 0) return { ...from };
  if (progress >= 1) return { ...to };
  const eased = 1 - (1 - progress) ** 3;
  return {
    scale: from.scale + (to.scale - from.scale) * eased,
    offsetX: from.offsetX + (to.offsetX - from.offsetX) * eased,
    offsetY: from.offsetY + (to.offsetY - from.offsetY) * eased,
  };
}

/* Accessibility preferences wired: every catalogue field in the
 * section drives the canvas — highContrastUi forces the CVD guide/
 * selection colours and doubles overlay stroke widths, a non-default
 * CVD colour wins on its own, announceSelection gates the polite
 * live-region selection announcement. Stock values reproduce the
 * previous overlay exactly (theme ring, document guide colour, 1x
 * strokes); announceSelection defaults on, so the live region is new
 * but invisible. */

export interface VectorAccessibility {
  highContrastUi: boolean;
  /** Guide colour override; undefined keeps the Guides & Grid colour. */
  guideColor: string | undefined;
  /** Selection overlay colour; stock keeps the theme ring token. */
  selectionColor: string;
  /** Overlay stroke-width multiplier (2 in high contrast, else 1). */
  overlayStrokeScale: number;
  announceSelection: boolean;
}

export function vectorAccessibility(prefs: VectorPreferences): VectorAccessibility {
  const a11y = prefs.accessibility;
  const valid = (value: string): boolean => /^#[0-9a-f]{6}$/i.test(value);
  return {
    highContrastUi: a11y.highContrastUi,
    guideColor: a11y.highContrastUi
      ? valid(a11y.guideColorCvd)
        ? a11y.guideColorCvd
        : '#f08c00'
      : a11y.guideColorCvd !== '#f08c00' && valid(a11y.guideColorCvd)
        ? a11y.guideColorCvd
        : undefined,
    selectionColor: a11y.highContrastUi
      ? valid(a11y.selectionColorCvd)
        ? a11y.selectionColorCvd
        : '#1971c2'
      : a11y.selectionColorCvd !== '#1971c2' && valid(a11y.selectionColorCvd)
        ? a11y.selectionColorCvd
        : 'var(--ring)',
    overlayStrokeScale: a11y.highContrastUi ? 2 : 1,
    announceSelection: a11y.announceSelection,
  };
}

/** Live-region text for the current selection ('' when announcements
 * are off, so the region stays silent). Names are capped so a
 * select-all does not read out the whole document. */
export function vectorSelectionAnnouncement(
  prefs: VectorPreferences,
  names: readonly string[],
): string {
  if (!prefs.accessibility.announceSelection) return '';
  if (names.length === 0) return 'Nothing selected';
  if (names.length === 1) return `Selected ${names[0]}`;
  const shown = names.slice(0, 3).join(', ');
  return names.length > 3
    ? `Selected ${names.length} objects: ${shown}, and ${names.length - 3} more`
    : `Selected ${names.length} objects: ${shown}`;
}

/* Type preferences wired: the four keyboard increments drive the
 * Character panel numeric steppers (ArrowUp/Down, Shift x10 in
 * NumericInput), fontPreviewSize sizes the font preview line, and
 * greekingBelow greys out canvas text whose on-screen size falls
 * under the threshold. Stock increments are the catalogue defaults
 * (size 1, leading 2, baseline shift 2, tracking 20); the panel
 * previously stepped leading/baseline by 1 and tracking by 10
 * regardless of the preference. missingGlyphProtection and
 * selectTypeByPath remain unwired: no font-coverage data reaches
 * the panel, and canvas hit-testing is bounds-based for every
 * node kind. */

export interface VectorTypePreferences {
  sizeStep: number;
  leadingStep: number;
  baselineShiftStep: number;
  trackingStep: number;
  /** Font preview line size in px (stock 24). */
  fontPreviewPx: number;
  /** Greek canvas text below this on-screen size in pt (0 = off). */
  greekingBelowPt: number;
}

export function vectorTypePreferences(prefs: VectorPreferences): VectorTypePreferences {
  const type = prefs.type;
  const step = (value: number, fallback: number, max: number): number =>
    Number.isFinite(value) && value > 0 ? Math.min(max, value) : fallback;
  return {
    sizeStep: step(type.sizeIncrement, 1, 100),
    leadingStep: step(type.leadingIncrement, 2, 100),
    baselineShiftStep: step(type.baselineShiftIncrement, 2, 100),
    trackingStep: step(type.trackingIncrement, 20, 1000),
    fontPreviewPx: step(type.fontPreviewSize, 24, 72),
    greekingBelowPt:
      Number.isFinite(type.greekingBelow) && type.greekingBelow > 0
        ? Math.min(72, type.greekingBelow)
        : 0,
  };
}

/** Greeking at a zoom level: on-screen size = fontSize x view scale. */
export function isGreekedAtScale(
  prefs: VectorPreferences,
  fontSizePt: number,
  viewScale: number,
): boolean {
  if (!Number.isFinite(fontSizePt) || !Number.isFinite(viewScale) || viewScale <= 0) return false;
  return isGreeked(prefs, fontSizePt * viewScale);
}

/* Hyphens + Plug-ins & Scratch Disks wiring (row 42).
 * Stock preferences are hyphenate=true / language='en-GB', while a
 * stock paragraph is hyphenate=false / language='en'. Applying the
 * stock preference verbatim would therefore change existing
 * documents, so only non-default preference values take effect:
 * hyphenate=false is a global off switch, and a non-default valid
 * language supplies the dictionary for stock-language paragraphs.
 * An explicit non-stock paragraph language always wins. With stock
 * preferences this resolver is an honest no-op. */

export interface ParagraphHyphenation {
  hyphenate: boolean;
  language: string;
}

const LANGUAGE_TAG = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;

export function vectorHyphenation(
  prefs: VectorPreferences,
  paragraph: ParagraphHyphenation,
): ParagraphHyphenation {
  const prefLanguage = prefs.hyphens.language.trim();
  const language =
    prefLanguage !== 'en-GB' && paragraph.language === 'en' && LANGUAGE_TAG.test(prefLanguage)
      ? prefLanguage
      : paragraph.language;
  return {
    hyphenate: prefs.hyphens.hyphenate ? paragraph.hyphenate : false,
    language,
  };
}

/** Plug-ins folder: trimmed, control characters refused, '' = stock. */
export function vectorPluginsFolder(prefs: VectorPreferences): string {
  const value = prefs.scratch.pluginsFolder.trim();
  // biome-ignore lint/suspicious/noControlCharactersInRegex: refusing control characters is the point
  if (/[\u0000-\u001f\u007f]/.test(value)) return '';
  return value.slice(0, 200);
}

export interface VectorAnchorDisplay {
  /** Half-size (px) of an anchor mark; stock 3.5. */
  anchorHalf: number;
  /** Half-size (px) of a direction-handle mark; stock 3.5. */
  handleHalf: number;
  anchorStyle: 'square' | 'round';
  handleStyle: 'square' | 'round';
  /** Anchor mark colour; stock is the theme ring token. */
  anchorColor: string;
  showHandles: boolean;
  highlightOnHover: boolean;
  /** Hover hit tolerance in screen px; stock 8. */
  hoverTolerancePx: number;
}

/**
 * Selection & Anchor Display preferences resolved for the direct-
 * selection overlay. Catalogue defaults reproduce the stock overlay
 * exactly (7px square anchors, round handles, ring colour, handles
 * and hover highlight shown, 8px hover tolerance); a non-default
 * preference wins, mirroring the guides/grid wiring above.
 */
export function vectorAnchorDisplay(prefs: VectorPreferences): VectorAnchorDisplay {
  const sel = prefs.selectionAnchor;
  const half = (value: number): number =>
    (Number.isFinite(value) ? Math.min(12, Math.max(1, value)) : 3) + 0.5;
  const color = sel.anchorColor;
  return {
    anchorHalf: half(sel.anchorSize),
    handleHalf: half(sel.handleSize),
    anchorStyle: sel.anchorStyle === 'round' ? 'round' : 'square',
    handleStyle: sel.handleStyle === 'square' ? 'square' : 'round',
    anchorColor:
      /^#[0-9a-f]{6}$/i.test(color) && color.toLowerCase() !== '#1971c2' ? color : 'var(--ring)',
    showHandles: sel.showHandles !== false,
    highlightOnHover: sel.highlightOnHover !== false,
    hoverTolerancePx:
      Number.isFinite(sel.tolerance) && sel.tolerance !== 3
        ? Math.min(20, Math.max(0, sel.tolerance))
        : 8,
  };
}

/* selectionAnchor prefs wired into the direct-selection overlay.
 * Stock defaults reproduce the previous hardcoded overlay exactly:
 * 7px square anchors, r=3.5 round handles, handles shown, hover
 * highlight on, theme ring colour (the catalogue default anchor
 * colour does not override it, mirroring vectorGuideColor). */

export interface VectorSelectionAnchorDisplay {
  anchorPx: number;
  handleRadius: number;
  showHandles: boolean;
  highlightOnHover: boolean;
  anchorRound: boolean;
  handleRound: boolean;
  /** Non-default anchor colour; undefined keeps the theme ring. */
  anchorColor: string | undefined;
}

const clampAnchorSize = (value: number): number =>
  Number.isFinite(value) ? Math.min(12, Math.max(1, Math.round(value))) : 3;

export function vectorSelectionAnchorDisplay(
  prefs: VectorPreferences,
): VectorSelectionAnchorDisplay {
  const { selectionAnchor } = prefs;
  const color = selectionAnchor.anchorColor;
  return {
    anchorPx: clampAnchorSize(selectionAnchor.anchorSize) + 4,
    handleRadius: (clampAnchorSize(selectionAnchor.handleSize) + 4) / 2,
    showHandles: selectionAnchor.showHandles,
    highlightOnHover: selectionAnchor.highlightOnHover,
    anchorRound: selectionAnchor.anchorStyle === 'round',
    handleRound: selectionAnchor.handleStyle === 'round',
    anchorColor: color !== '#1971c2' && /^#[0-9a-f]{6}$/i.test(color) ? color : undefined,
  };
}
