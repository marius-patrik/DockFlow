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

export { normalizeParagraphFormat } from '@dockflow/lib/document/normalize-paragraph-format';
export { paragraphFormatStyle } from '@dockflow/lib/document/paragraph-format-style';
export { typstLeading } from '@dockflow/lib/document/typst-leading';
