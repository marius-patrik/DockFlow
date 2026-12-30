import type {
  ColumnSettings,
  HyphenationSettings,
  LineNumberSettings,
  PageSetup,
} from '@dockflow/lib/document-types';

export const DEFAULT_COLUMNS: ColumnSettings = {
  count: 1,
  spacingCm: 1.27,
  equalWidth: true,
  widthsCm: [],
  lineBetween: false,
};

export const DEFAULT_LINE_NUMBERS: LineNumberSettings = {
  mode: 'none',
  startAt: 1,
  countBy: 1,
  distanceCm: 0.63,
};

export const DEFAULT_HYPHENATION: HyphenationSettings = {
  mode: 'none',
  zoneCm: 0.63,
  limitConsecutive: 0,
  hyphenateCaps: true,
};

export type ColumnPresetId = 'one' | 'two' | 'three' | 'left' | 'right';

/** Word's Columns gallery; left/right are unequal 1/3–2/3 splits. */
export const COLUMN_PRESETS: Record<ColumnPresetId, { label: string; columns: ColumnSettings }> = {
  one: { label: 'One', columns: { ...DEFAULT_COLUMNS, count: 1 } },
  two: { label: 'Two', columns: { ...DEFAULT_COLUMNS, count: 2 } },
  three: { label: 'Three', columns: { ...DEFAULT_COLUMNS, count: 3 } },
  left: {
    label: 'Left',
    columns: { ...DEFAULT_COLUMNS, count: 2, equalWidth: false, widthsCm: [5.08, 10.16] },
  },
  right: {
    label: 'Right',
    columns: { ...DEFAULT_COLUMNS, count: 2, equalWidth: false, widthsCm: [10.16, 5.08] },
  },
};

/** Paper dimensions in cm for the contract paper names (portrait). */
export const CONTRACT_PAPER_CM: Record<PageSetup['paper'], { widthCm: number; heightCm: number }> =
  {
    a4: { widthCm: 21, heightCm: 29.7 },
    'us-letter': { widthCm: 21.59, heightCm: 27.94 },
    a5: { widthCm: 14.8, heightCm: 21 },
    a3: { widthCm: 29.7, heightCm: 42 },
  };

export interface ResolvedLayout {
  orientation: 'portrait' | 'landscape';
  /** Page size after custom paper + orientation, cm. */
  widthCm: number;
  heightCm: number;
  customPaper: boolean;
  gutterCm: number;
  gutterPosition: 'left' | 'top';
  columns: ColumnSettings;
  /** Resolved column widths (cm) summing to the text width. */
  columnWidthsCm: number[];
  lineNumbers: LineNumberSettings;
  hyphenation: HyphenationSettings;
  verticalAlign: 'top' | 'center' | 'justified' | 'bottom';
  headerDistanceCm: number;
  footerDistanceCm: number;
}

export { gutterMarginAdjust } from './gutter-margin-adjust';
export { hyphenationCandidates } from './hyphenation-candidates';
export { layoutTypst } from './layout-typst';
export { normalizeColumns } from './normalize-columns';
export { normalizeHyphenation } from './normalize-hyphenation';
export { normalizeLineNumbers } from './normalize-line-numbers';
export { resolveLayout } from './resolve-layout';
