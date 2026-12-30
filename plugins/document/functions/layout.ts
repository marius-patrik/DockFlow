/**
 * Layout tab engine (.agents/notes/requirements/document-layout.md): page setup depth,
 * columns, line numbers, hyphenation. Pure functions shared by the
 * editor, the Typst exporter and the server/MCP surface.
 */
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

function clamp(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

export function normalizeColumns(value: unknown): ColumnSettings {
  const raw = (value && typeof value === 'object' ? value : {}) as Partial<ColumnSettings>;
  const count = Math.round(clamp(raw.count, 1, 1, 12));
  const widths = Array.isArray(raw.widthsCm)
    ? raw.widthsCm.slice(0, count).map((w) => clamp(w, 5, 1, 30))
    : [];
  return {
    count,
    spacingCm: clamp(raw.spacingCm, DEFAULT_COLUMNS.spacingCm, 0, 5),
    equalWidth: raw.equalWidth !== false,
    widthsCm: widths,
    lineBetween: raw.lineBetween === true,
  };
}

export function normalizeLineNumbers(value: unknown): LineNumberSettings {
  const raw = (value && typeof value === 'object' ? value : {}) as Partial<LineNumberSettings>;
  const modes = ['none', 'continuous', 'restart-page', 'restart-section'] as const;
  return {
    mode: modes.includes(raw.mode as (typeof modes)[number])
      ? (raw.mode as LineNumberSettings['mode'])
      : 'none',
    startAt: Math.round(clamp(raw.startAt, 1, 0, 9999)),
    countBy: Math.round(clamp(raw.countBy, 1, 1, 100)),
    distanceCm: clamp(raw.distanceCm, DEFAULT_LINE_NUMBERS.distanceCm, 0, 5),
  };
}

export function normalizeHyphenation(value: unknown): HyphenationSettings {
  const raw = (value && typeof value === 'object' ? value : {}) as Partial<HyphenationSettings>;
  const modes = ['none', 'automatic', 'manual'] as const;
  return {
    mode: modes.includes(raw.mode as (typeof modes)[number])
      ? (raw.mode as HyphenationSettings['mode'])
      : 'none',
    zoneCm: clamp(raw.zoneCm, DEFAULT_HYPHENATION.zoneCm, 0, 5),
    limitConsecutive: Math.round(clamp(raw.limitConsecutive, 0, 0, 99)),
    hyphenateCaps: raw.hyphenateCaps !== false,
  };
}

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

export function resolveLayout(
  setup: Omit<PageSetup, 'paper'> & { paper?: string | undefined },
  paperCm: { widthCm: number; heightCm: number } = CONTRACT_PAPER_CM[
    (setup.paper as PageSetup['paper'] | undefined) ?? 'a4'
  ] ?? CONTRACT_PAPER_CM.a4,
  marginsCm: { leftCm: number; rightCm: number } = {
    leftCm: setup.marginCm,
    rightCm: setup.marginCm,
  },
): ResolvedLayout {
  const orientation = setup.orientation === 'landscape' ? 'landscape' : 'portrait';
  const custom = setup.customPaperCm
    ? {
        widthCm: clamp(setup.customPaperCm.widthCm, paperCm.widthCm, 5, 100),
        heightCm: clamp(setup.customPaperCm.heightCm, paperCm.heightCm, 5, 100),
      }
    : null;
  const base = custom ?? paperCm;
  const widthCm = orientation === 'landscape' ? base.heightCm : base.widthCm;
  const heightCm = orientation === 'landscape' ? base.widthCm : base.heightCm;
  const gutterCm = clamp(setup.gutterCm, 0, 0, 5);
  const gutterPosition = setup.gutterPosition === 'top' ? 'top' : 'left';
  const columns = normalizeColumns(setup.columns);
  const textWidth = Math.max(
    2,
    widthCm - marginsCm.leftCm - marginsCm.rightCm - (gutterPosition === 'left' ? gutterCm : 0),
  );
  const gaps = columns.spacingCm * (columns.count - 1);
  let columnWidthsCm: number[];
  if (columns.equalWidth || columns.widthsCm.length !== columns.count) {
    const each = Math.max(1, (textWidth - gaps) / columns.count);
    columnWidthsCm = Array.from({ length: columns.count }, () => Number(each.toFixed(2)));
  } else {
    const total = columns.widthsCm.reduce((sum, w) => sum + w, 0) || 1;
    columnWidthsCm = columns.widthsCm.map((w) =>
      Number(Math.max(1, ((textWidth - gaps) * w) / total).toFixed(2)),
    );
  }
  return {
    orientation,
    widthCm,
    heightCm,
    customPaper: custom !== null,
    gutterCm,
    gutterPosition,
    columns,
    columnWidthsCm,
    lineNumbers: normalizeLineNumbers(setup.lineNumbers),
    hyphenation: normalizeHyphenation(setup.hyphenation),
    verticalAlign: (['top', 'center', 'justified', 'bottom'] as const).includes(
      setup.verticalAlign as 'top',
    )
      ? (setup.verticalAlign as ResolvedLayout['verticalAlign'])
      : 'top',
    headerDistanceCm: clamp(setup.headerDistanceCm, 1.27, 0, 10),
    footerDistanceCm: clamp(setup.footerDistanceCm, 1.27, 0, 10),
  };
}

function cm(value: number): string {
  return `${Number(value.toFixed(3))}cm`;
}

/**
 * Typst clauses for the resolved layout: page size/orientation/columns
 * go in `#set page(…)`; column gutter, line numbering and hyphenation
 * are following `#set` lines. Margin clause is the caller's (per-side
 * margins live in DocumentPageSetup); gutter folds into it via
 * `gutterMarginAdjust`.
 */
export function layoutTypst(
  setup: Omit<PageSetup, 'paper'> & { paper?: string | undefined },
  paperCm?: { widthCm: number; heightCm: number },
) {
  const layout = resolveLayout(setup, paperCm);
  const pageClauses: string[] = [];
  if (layout.customPaper) {
    pageClauses.push(`width: ${cm(layout.widthCm)}`, `height: ${cm(layout.heightCm)}`);
  } else if (layout.orientation === 'landscape') {
    pageClauses.push('flipped: true');
  }
  if (layout.columns.count > 1) pageClauses.push(`columns: ${layout.columns.count}`);
  const lines: string[] = [];
  if (layout.columns.count > 1 && layout.columns.spacingCm !== 1.27) {
    lines.push(`#set columns(gutter: ${cm(layout.columns.spacingCm)})`);
  }
  if (layout.lineNumbers.mode !== 'none') {
    lines.push(
      `#set par.line(numbering: "1", number-clearance: ${cm(layout.lineNumbers.distanceCm)})`,
    );
  }
  if (layout.hyphenation.mode === 'automatic') {
    lines.push('#set text(hyphenate: true)');
  }
  return { layout, pageClauses, lines };
}

/** Extra margin the gutter adds, by position. */
export function gutterMarginAdjust(setup: Pick<PageSetup, 'gutterCm' | 'gutterPosition'>): {
  leftCm: number;
  topCm: number;
} {
  const gutter = clamp(setup.gutterCm, 0, 0, 5);
  return setup.gutterPosition === 'top'
    ? { leftCm: 0, topCm: gutter }
    : { leftCm: gutter, topCm: 0 };
}

/**
 * Manual hyphenation review: long words in the text with suggested
 * break offsets (vowel-group heuristic; the user accepts/rejects each,
 * accepted breaks become soft hyphens U+00AD).
 */
export function hyphenationCandidates(
  text: string,
  options: { minLength?: number; hyphenateCaps?: boolean } = {},
): Array<{ word: string; index: number; breaks: number[] }> {
  const minLength = options.minLength ?? 8;
  const out: Array<{ word: string; index: number; breaks: number[] }> = [];
  const seen = new Set<string>();
  for (const match of text.matchAll(/[\p{L}]{2,}/gu)) {
    const word = match[0];
    if (word.length < minLength || seen.has(word.toLowerCase())) continue;
    if (!options.hyphenateCaps && word === word.toUpperCase()) continue;
    seen.add(word.toLowerCase());
    const breaks: number[] = [];
    for (let i = 3; i < word.length - 2; i += 1) {
      const before = word[i - 1]?.toLowerCase() ?? '';
      const at = word[i]?.toLowerCase() ?? '';
      const after = word[i + 1]?.toLowerCase() ?? '';
      const vowel = (c: string) => 'aeiouyáéíóúýäëïöüàèìòùâêîôû'.includes(c);
      if (!vowel(before) && vowel(at) && !vowel(after)) breaks.push(i);
    }
    if (breaks.length) out.push({ word, index: match.index ?? 0, breaks });
    if (out.length >= 200) break;
  }
  return out;
}

export function layoutCatalogue() {
  return {
    columnPresets: Object.entries(COLUMN_PRESETS).map(([id, preset]) => ({
      id,
      label: preset.label,
      columns: preset.columns,
    })),
    orientations: ['portrait', 'landscape'],
    gutterPositions: ['left', 'top'],
    lineNumberModes: ['none', 'continuous', 'restart-page', 'restart-section'],
    hyphenationModes: ['none', 'automatic', 'manual'],
    verticalAlignments: ['top', 'center', 'justified', 'bottom'],
    defaults: {
      columns: DEFAULT_COLUMNS,
      lineNumbers: DEFAULT_LINE_NUMBERS,
      hyphenation: DEFAULT_HYPHENATION,
    },
  };
}
