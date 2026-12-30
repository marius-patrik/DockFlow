import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { defaultVectorPreferences } from './default-vector-preferences';
import { historyCap } from './history-cap';
import { isGreeked } from './is-greeked';
import { normalizePreferencesStrict } from './normalize-preferences-strict';
import { fieldKind } from './preferences-field-kind';
import type { VectorPreferences } from './workspace';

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

export const OPTIONS: Record<string, [string, string][]> = {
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

export const PREFERENCE_CATALOGUE: PreferenceSection[] = buildCatalogue();

export interface PreferenceChange {
  section: string;
  key: string;
  label: string;
  value: unknown;
  defaultValue: unknown;
}

export const UNIT_TO_PT: Record<string, number> = {
  pt: 1,
  px: 0.75,
  mm: 72 / 25.4,
  cm: 72 / 2.54,
  in: 72,
  q: 0.25 * (72 / 25.4),
  h: 0.25 * (72 / 25.4),
};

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

/** Ruler unit: non-default general unit wins, else the document unit. */
export function vectorRulerUnit(
  prefs: VectorPreferences,
  docUnit: VectorPreferences['units']['general'],
): VectorPreferences['units']['general'] {
  return prefs.units.general !== 'pt' ? prefs.units.general : docUnit;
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

/** Push an entry onto an undo/redo stack in place, trimmed to the
 * preference history cap (newest entries kept). */
export function pushVectorHistory<T>(stack: T[], entry: T, prefs: VectorPreferences): T[] {
  stack.push(entry);
  const trimmed = trimVectorHistory(stack, historyCap(prefs));
  stack.length = 0;
  stack.push(...trimmed);
  return stack;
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
export { convertUnit } from './convert-unit';
export { normalizePreferencesStrict } from './normalize-preferences-strict';
export { nudgeDistance } from './nudge-distance';

/** General preferences (§23): corner radius is the default radius for
 * newly drawn rounded rectangles, clamped to the catalogue range
 * (0–200 pt); a corrupt/non-finite value falls back to the 9 pt
 * catalogue default. */
export function vectorCornerRadius(prefs: VectorPreferences, stock = 16): number {
  const value = prefs.general.cornerRadius;
  // Catalogue default (9) means "stock new-shape radius"; an explicit
  // non-default preference (including 0) wins, clamped to catalogue range.
  if (!Number.isFinite(value) || value === 9) return stock;
  return Math.min(200, Math.max(0, value));
}
