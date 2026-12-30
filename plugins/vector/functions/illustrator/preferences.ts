import { defaultVectorPreferences } from './default-vector-preferences';
import { fieldKind } from './preferences-field-kind';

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
