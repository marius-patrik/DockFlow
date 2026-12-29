/**
 * Paragraph formatting (Word Home > Paragraph + Paragraph dialog): line
 * spacing, space before/after, indents (level, left/right, first-line /
 * hanging), keep/widow/page-break controls, outline level, text
 * direction, distributed alignment and Asian typography options,
 * stored as
 * node attrs on paragraph and heading nodes. Pure helpers shared by the
 * editor extension and the server Typst serializer/parser.
 */

export type LineSpacingMode = 'multiple' | 'exact' | 'atLeast';
export type BorderPreset = 'bottom' | 'top' | 'left' | 'right' | 'all' | 'outside';
export type BorderStyle = 'solid' | 'dashed' | 'dotted' | 'double';
/** Word Paragraph dialog > Asian Typography line-break rules. */
export type LineBreakRules = 'standard' | 'strict';
/** Word Tabs dialog: tab-stop alignment and leader. */
export type TabStopAlignment = 'left' | 'center' | 'right' | 'decimal' | 'bar';
export type TabLeader = 'none' | 'dots' | 'dashes' | 'underline';
export interface TabStop {
  /** Distance from the left margin in cm. */
  positionCm: number;
  alignment: TabStopAlignment;
  leader: TabLeader;
}
export const TAB_STOP_ALIGNMENTS: TabStopAlignment[] = [
  'left',
  'center',
  'right',
  'decimal',
  'bar',
];
export const TAB_LEADERS: TabLeader[] = ['none', 'dots', 'dashes', 'underline'];
/** Preset tab-stop positions offered in the Paragraph submenu (cm). */
export const TAB_STOP_PRESETS_CM = [1.27, 2.54, 5.08, 7.62, 10.16, 12.7, 15.24] as const;

/** Validate/clamp raw tab stops (array, or JSON string from HTML attrs). */
export function normalizeTabStops(value: unknown): TabStop[] | null {
  let raw: unknown = value;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      // Invalid tab-stop JSON from an attribute: no stops to apply.
      return null;
    }
  }
  if (!Array.isArray(raw)) return null;
  const stops: TabStop[] = [];
  for (const entry of raw.slice(0, 32)) {
    if (!entry || typeof entry !== 'object') continue;
    const stop = entry as Record<string, unknown>;
    const positionCm = finiteIn(stop.positionCm, 0.1, 30);
    if (positionCm === null) continue;
    stops.push({
      positionCm: Number(positionCm.toFixed(2)),
      alignment: TAB_STOP_ALIGNMENTS.includes(stop.alignment as TabStopAlignment)
        ? (stop.alignment as TabStopAlignment)
        : 'left',
      leader: TAB_LEADERS.includes(stop.leader as TabLeader) ? (stop.leader as TabLeader) : 'none',
    });
  }
  stops.sort((a, b) => a.positionCm - b.positionCm);
  const deduped = stops.filter(
    (stop, i) => i === 0 || stop.positionCm !== stops[i - 1]!.positionCm,
  );
  return deduped.length ? deduped : null;
}

/** Compact marker form: `2.54:left:dots,7.62:right:none`. */
export function tabStopsToMarker(stops: TabStop[]): string {
  return stops.map((s) => `${s.positionCm.toFixed(2)}:${s.alignment}:${s.leader}`).join(',');
}
export function tabStopsFromMarker(value: string): TabStop[] | null {
  return normalizeTabStops(
    value.split(',').map((part) => {
      const [positionCm, alignment, leader] = part.split(':');
      return { positionCm: Number(positionCm), alignment, leader };
    }),
  );
}
export const BORDER_PRESETS: BorderPreset[] = ['bottom', 'top', 'left', 'right', 'all', 'outside'];
export const BORDER_STYLES: BorderStyle[] = ['solid', 'dashed', 'dotted', 'double'];
export const BORDER_WIDTHS_PT = [0.5, 1, 1.5, 2.25, 3] as const;
/** Word shading palette (name, hex); null = no fill. */
export const SHADING_COLOURS: Array<[string, string]> = [
  ['Light grey', '#f2f2f2'],
  ['Grey', '#d9d9d9'],
  ['Light blue', '#ddebf7'],
  ['Blue', '#bdd7ee'],
  ['Light green', '#e2efda'],
  ['Green', '#c6e0b4'],
  ['Light yellow', '#fff2cc'],
  ['Yellow', '#ffe699'],
  ['Light orange', '#fce4d6'],
  ['Light red', '#f8cbad'],
  ['Light purple', '#e4dfec'],
  ['Black', '#000000'],
];
export function borderSides(
  preset: BorderPreset | null,
): Array<'top' | 'right' | 'bottom' | 'left'> {
  if (!preset) return [];
  if (preset === 'all' || preset === 'outside') return ['top', 'right', 'bottom', 'left'];
  return [preset];
}
function hexColour(v: unknown): string | null {
  return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null;
}

export interface ParagraphFormat {
  lineSpacingMode: LineSpacingMode | null;
  /** Multiple of single spacing (1, 1.15, 1.5, 2, …). */
  lineSpacingMultiple: number | null;
  /** Exact / at-least line height in points. */
  lineSpacingPt: number | null;
  spaceBeforePt: number | null;
  spaceAfterPt: number | null;
  /** Indent steps of 0.5 inch (Word Increase Indent), 0–8. */
  indentLevel: number | null;
  shadingColor: string | null;
  borderPreset: BorderPreset | null;
  borderColor: string | null;
  borderWidthPt: number | null;
  borderStyle: BorderStyle | null;
  /** Paragraph-dialog indents in cm, on top of indentLevel steps. */
  indentLeftCm: number | null;
  indentRightCm: number | null;
  /** Positive = first-line indent, negative = hanging indent (cm). */
  firstLineIndentCm: number | null;
  keepWithNext: boolean | null;
  keepLines: boolean | null;
  /** Word default is on; explicit false disables widow/orphan control. */
  widowControl: boolean | null;
  pageBreakBefore: boolean | null;
  columnBreakBefore: boolean | null;
  /** Outline level 1–9; null = body text. */
  outlineLevel: number | null;
  dontHyphenate: boolean | null;
  suppressLineNumbers: boolean | null;
  /** Paragraph text direction (Word RTL/LTR paragraph). */
  textDirection: 'ltr' | 'rtl' | null;
  /** Distributed alignment: justify incl. last line, inter-character. */
  distributedAlign: boolean | null;
  lineBreakRules: LineBreakRules | null;
  hangingPunctuation: boolean | null;
  /** Allow Latin text to wrap in the middle of a word. */
  allowLatinWrap: boolean | null;
  /** Custom tab stops (Word Tabs dialog); null = default interval. */
  tabStops: TabStop[] | null;
  /** Drop cap (Word Insert > Drop Cap); null = none. */
  dropCapMode: 'dropped' | 'in-margin' | null;
  /** Lines the drop cap spans (1–10). */
  dropCapLines: number | null;
  /** Distance from the drop cap to the text, cm. */
  dropCapDistanceCm: number | null;
  /** Drop-cap font family; null = paragraph font. */
  dropCapFont: string | null;
}

export const EMPTY_PARAGRAPH_FORMAT: ParagraphFormat = {
  lineSpacingMode: null,
  lineSpacingMultiple: null,
  lineSpacingPt: null,
  spaceBeforePt: null,
  spaceAfterPt: null,
  indentLevel: null,
  shadingColor: null,
  borderPreset: null,
  borderColor: null,
  borderWidthPt: null,
  borderStyle: null,
  indentLeftCm: null,
  indentRightCm: null,
  firstLineIndentCm: null,
  keepWithNext: null,
  keepLines: null,
  widowControl: null,
  pageBreakBefore: null,
  columnBreakBefore: null,
  outlineLevel: null,
  dontHyphenate: null,
  suppressLineNumbers: null,
  textDirection: null,
  distributedAlign: null,
  lineBreakRules: null,
  hangingPunctuation: null,
  allowLatinWrap: null,
  tabStops: null,
  dropCapMode: null,
  dropCapLines: null,
  dropCapDistanceCm: null,
  dropCapFont: null,
};

export const LINE_SPACING_MULTIPLES = [1, 1.15, 1.5, 2, 2.5, 3] as const;
export const SPACE_PRESETS_PT = [0, 6, 12, 18] as const;
/** Word's Add Space Before / After amounts. */
export const ADD_SPACE_BEFORE_PT = 12;
export const ADD_SPACE_AFTER_PT = 12;
export const MAX_INDENT_LEVEL = 8;
export const INDENT_STEP_CM = 1.27;
/** Paragraph-dialog indent presets (cm): none / 0.5in / 1in. */
export const INDENT_PRESETS_CM = [0, 1.27, 2.54] as const;
export const FIRST_LINE_INDENT_CM = 1.27;
export const OUTLINE_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

function boolOrNull(value: unknown): boolean | null {
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return null;
}

function finiteIn(value: unknown, min: number, max: number): number | null {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : null;
}

/** Validate/clamp raw node attrs into a ParagraphFormat. */
export function normalizeParagraphFormat(
  attrs: Record<string, unknown> | undefined,
): ParagraphFormat {
  const mode = attrs?.lineSpacingMode;
  return {
    lineSpacingMode: mode === 'multiple' || mode === 'exact' || mode === 'atLeast' ? mode : null,
    lineSpacingMultiple: finiteIn(attrs?.lineSpacingMultiple, 0.5, 5),
    lineSpacingPt: finiteIn(attrs?.lineSpacingPt, 1, 200),
    spaceBeforePt: finiteIn(attrs?.spaceBeforePt, 0, 200),
    spaceAfterPt: finiteIn(attrs?.spaceAfterPt, 0, 200),
    indentLevel: (() => {
      const level = finiteIn(attrs?.indentLevel, 0, MAX_INDENT_LEVEL);
      return level === null ? null : Math.round(level);
    })(),
    shadingColor: hexColour(attrs?.shadingColor),
    borderPreset: BORDER_PRESETS.includes(attrs?.borderPreset as BorderPreset)
      ? (attrs?.borderPreset as BorderPreset)
      : null,
    borderColor: hexColour(attrs?.borderColor),
    borderWidthPt: finiteIn(attrs?.borderWidthPt, 0.25, 6),
    borderStyle: BORDER_STYLES.includes(attrs?.borderStyle as BorderStyle)
      ? (attrs?.borderStyle as BorderStyle)
      : null,
    indentLeftCm: finiteIn(attrs?.indentLeftCm, 0, 10),
    indentRightCm: finiteIn(attrs?.indentRightCm, 0, 10),
    firstLineIndentCm: finiteIn(attrs?.firstLineIndentCm, -5, 5),
    keepWithNext: boolOrNull(attrs?.keepWithNext),
    keepLines: boolOrNull(attrs?.keepLines),
    widowControl: boolOrNull(attrs?.widowControl),
    pageBreakBefore: boolOrNull(attrs?.pageBreakBefore),
    columnBreakBefore: boolOrNull(attrs?.columnBreakBefore),
    outlineLevel: (() => {
      const level = finiteIn(attrs?.outlineLevel, 1, 9);
      return level === null ? null : Math.round(level);
    })(),
    dontHyphenate: boolOrNull(attrs?.dontHyphenate),
    suppressLineNumbers: boolOrNull(attrs?.suppressLineNumbers),
    textDirection:
      attrs?.textDirection === 'ltr' || attrs?.textDirection === 'rtl' ? attrs.textDirection : null,
    distributedAlign: boolOrNull(attrs?.distributedAlign),
    lineBreakRules:
      attrs?.lineBreakRules === 'standard' || attrs?.lineBreakRules === 'strict'
        ? attrs.lineBreakRules
        : null,
    hangingPunctuation: boolOrNull(attrs?.hangingPunctuation),
    allowLatinWrap: boolOrNull(attrs?.allowLatinWrap),
    tabStops: normalizeTabStops(attrs?.tabStops),
    dropCapMode:
      attrs?.dropCapMode === 'dropped' || attrs?.dropCapMode === 'in-margin'
        ? attrs.dropCapMode
        : null,
    dropCapLines: (() => {
      const lines = finiteIn(attrs?.dropCapLines, 1, 10);
      return lines === null ? null : Math.round(lines);
    })(),
    dropCapDistanceCm: finiteIn(attrs?.dropCapDistanceCm, 0, 2),
    dropCapFont:
      typeof attrs?.dropCapFont === 'string' && attrs.dropCapFont.trim()
        ? attrs.dropCapFont.trim().slice(0, 100)
        : null,
  };
}

/** Inline CSS for the editor rendering of a paragraph format. */
export function paragraphFormatStyle(format: ParagraphFormat): string {
  const parts: string[] = [];
  if (format.lineSpacingMode === 'multiple' && format.lineSpacingMultiple !== null) {
    parts.push(`line-height: ${format.lineSpacingMultiple}`);
  } else if (format.lineSpacingMode === 'exact' && format.lineSpacingPt !== null) {
    parts.push(`line-height: ${format.lineSpacingPt}pt`);
  } else if (format.lineSpacingMode === 'atLeast' && format.lineSpacingPt !== null) {
    parts.push(`line-height: max(1.65em, ${format.lineSpacingPt}pt)`);
  }
  if (format.spaceBeforePt !== null) parts.push(`margin-top: ${format.spaceBeforePt}pt`);
  if (format.spaceAfterPt !== null) parts.push(`margin-bottom: ${format.spaceAfterPt}pt`);
  const marginLeftCm = (format.indentLevel ?? 0) * INDENT_STEP_CM + (format.indentLeftCm ?? 0);
  if (marginLeftCm) parts.push(`margin-left: ${marginLeftCm.toFixed(2)}cm`);
  if (format.indentRightCm) parts.push(`margin-right: ${format.indentRightCm.toFixed(2)}cm`);
  if (format.firstLineIndentCm) {
    parts.push(`text-indent: ${format.firstLineIndentCm.toFixed(2)}cm`);
  }
  if (format.pageBreakBefore) parts.push('break-before: page');
  if (format.columnBreakBefore) parts.push('break-before: column');
  if (format.keepWithNext) parts.push('break-after: avoid');
  if (format.keepLines) parts.push('break-inside: avoid');
  if (format.widowControl !== null) {
    parts.push(format.widowControl ? 'widows: 2; orphans: 2' : 'widows: 1; orphans: 1');
  }
  if (format.dontHyphenate) parts.push('hyphens: none');
  if (format.textDirection) parts.push(`direction: ${format.textDirection}`);
  if (format.distributedAlign) {
    parts.push('text-align: justify', 'text-align-last: justify', 'text-justify: distribute');
  }
  if (format.lineBreakRules) {
    parts.push(`line-break: ${format.lineBreakRules === 'strict' ? 'strict' : 'normal'}`);
  }
  if (format.hangingPunctuation) parts.push('hanging-punctuation: allow-end');
  if (format.allowLatinWrap) parts.push('word-break: break-all', 'overflow-wrap: anywhere');
  if (format.tabStops?.length) {
    // CSS has one uniform tab width; the first custom stop is the
    // closest rendering (alignment/leader ride the stored stops).
    parts.push(`tab-size: ${format.tabStops[0]!.positionCm.toFixed(2)}cm`);
  }
  if (format.shadingColor) parts.push(`background-color: ${format.shadingColor}`);
  const sides = borderSides(format.borderPreset);
  if (sides.length) {
    const border = `${format.borderWidthPt ?? 0.5}pt ${format.borderStyle ?? 'solid'} ${format.borderColor ?? '#000000'}`;
    for (const side of sides) parts.push(`border-${side}: ${border}`);
  }
  if (format.shadingColor || sides.length) parts.push('padding: 4pt 6pt');
  if (format.dropCapMode) {
    // Drop cap: document.css ::first-letter rules read these vars.
    parts.push(`--drop-cap-lines: ${format.dropCapLines ?? 3}`);
    parts.push(`--drop-cap-distance: ${format.dropCapDistanceCm ?? 0.25}cm`);
    if (format.dropCapFont) parts.push(`--drop-cap-font: ${format.dropCapFont}`);
  }
  return parts.join('; ');
}

/**
 * Typst `par(leading: …)` value for a line spacing. Multiple spacing
 * maps to leading above the single-spaced baseline; exact/at-least
 * carry their point size (at-least is approximated as exact in Typst,
 * which has no at-least leading).
 */
export function typstLeading(format: ParagraphFormat): string | null {
  if (format.lineSpacingMode === 'multiple' && format.lineSpacingMultiple !== null) {
    return `${Number(((format.lineSpacingMultiple - 1) * 1.2).toFixed(3))}em`;
  }
  if (
    (format.lineSpacingMode === 'exact' || format.lineSpacingMode === 'atLeast') &&
    format.lineSpacingPt !== null
  ) {
    return `${format.lineSpacingPt}pt`;
  }
  return null;
}

/** Inverse of typstLeading for the serializer's own output. */
export function lineSpacingFromTypstLeading(
  value: number,
  unit: 'em' | 'pt',
): Pick<ParagraphFormat, 'lineSpacingMode' | 'lineSpacingMultiple' | 'lineSpacingPt'> {
  if (unit === 'pt') {
    return { lineSpacingMode: 'exact', lineSpacingMultiple: null, lineSpacingPt: value };
  }
  return {
    lineSpacingMode: 'multiple',
    lineSpacingMultiple: Number((1 + value / 1.2).toFixed(2)),
    lineSpacingPt: null,
  };
}
