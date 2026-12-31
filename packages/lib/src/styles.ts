import type { PartialUndefined } from '@dockflow/lib/omit-undefined';

type UnderlineStyle = 'single' | 'double' | 'dotted' | 'dashed' | 'wavy';

type TextEffect = 'outline' | 'shadow' | 'reflection' | 'glow';

type LigatureMode =
  | 'none'
  | 'standard'
  | 'contextual'
  | 'historical'
  | 'discretionary'
  | 'standard-contextual'
  | 'standard-historical'
  | 'contextual-historical'
  | 'standard-contextual-historical'
  | 'all';

type NumberForm = 'lining' | 'oldstyle';

type NumberSpacing = 'proportional' | 'tabular';

type EncloseShape = 'circle' | 'box' | 'triangle' | 'diamond';

type EncloseStyle = 'shrink' | 'enlarge';

type RubyAlign = 'left' | 'center' | 'right' | 'distributed';

type EastAsianLayout = 'horizontal-in-vertical' | 'combine-characters';

type LineSpacingMode = 'multiple' | 'exact' | 'atLeast';

type BorderPreset = 'bottom' | 'top' | 'left' | 'right' | 'all' | 'outside';

type BorderStyle = 'solid' | 'dashed' | 'dotted' | 'double';

type LineBreakRules = 'standard' | 'strict';

type TabStopAlignment = 'left' | 'center' | 'right' | 'decimal' | 'bar';

type TabLeader = 'none' | 'dots' | 'dashes' | 'underline';

interface TabStop {
  /** Distance from the left margin in cm. */
  positionCm: number;
  alignment: TabStopAlignment;
  leader: TabLeader;
}

interface CharacterFormat {
  fontFamily: string | null;
  fontSizePt: number | null;
  underlineStyle: UnderlineStyle | null;
  underlineColor: string | null;
  /** Horizontal scale % (100 = normal, stored null). */
  scalePercent: number | null;
  /** Expanded (+) / condensed (-) character spacing in pt. */
  spacingPt: number | null;
  /** Raised (+) / lowered (-) baseline position in pt. */
  positionPt: number | null;
  /** Kerning for fonts at/above this size pt; null = off. */
  kerningPt: number | null;
  textEffect: TextEffect | null;
  effectColor: string | null;
  /** Character shading fill (Word Borders and Shading > apply to text). */
  shadingColor: string | null;
  /** Character border colour (0.5pt solid box around the run). */
  borderColor: string | null;
  ligatures: LigatureMode | null;
  numberForm: NumberForm | null;
  numberSpacing: NumberSpacing | null;
  /** OpenType stylistic set ss01–ss20. */
  stylisticSet: number | null;
  /** Contextual alternates (calt); explicit false disables. */
  contextualAlternates: boolean | null;
  /** Run proofing language, BCP 47 (e.g. en-GB, sk). */
  language: string | null;
  enclose: EncloseShape | null;
  encloseStyle: EncloseStyle | null;
  /** Phonetic guide (ruby) text rendered above the run. */
  rubyText: string | null;
  rubyAlign: RubyAlign | null;
  /** Fit Text: stretch/compress the run to this width (cm). */
  fitTextWidthCm: number | null;
  eastAsianLayout: EastAsianLayout | null;
}

interface ParagraphFormat {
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

type DocumentStyleKind = 'paragraph' | 'character';

type StyleTextAlign = 'left' | 'center' | 'right' | 'justify';

interface StyleCharacter {
  bold: boolean | null;
  italic: boolean | null;
  underline: boolean | null;
  allCaps: boolean | null;
  smallCaps: boolean | null;
  /** Font colour (Word theme accent resolved to a concrete hex). */
  color: string | null;
  format: PartialUndefined<CharacterFormat>;
}

export interface DocumentStyle {
  id: string;
  name: string;
  kind: DocumentStyleKind;
  /** Style this one inherits from; null = document defaults. */
  basedOn: string | null;
  /** Style applied to the following paragraph (Word "style for following paragraph"). */
  next: string | null;
  /** Shown in the Quick Styles gallery. */
  quickStyle: boolean;
  /** Shown in the Styles pane "Recommended" filter. */
  recommended: boolean;
  textAlign: StyleTextAlign | null;
  paragraph: PartialUndefined<ParagraphFormat>;
  character: Partial<StyleCharacter>;
  /** Keyboard shortcut that applies the style, e.g. `Mod-Alt-5`. */
  shortcut: string | null;
  /** Restricted: hidden from the gallery and Styles pane lists. */
  hidden: boolean;
  /** Recommended-order priority in the Styles pane (lower first). */
  priority: number;
  /** User-defined style, or a user override of a built-in. */
  custom: boolean;
  /** Linked twin of the opposite kind (Word linked paragraph+character). */
  linkedId?: string | null | undefined;
  /** Latent (semi-hidden): surfaces in Recommended/gallery once used. */
  latent?: boolean | undefined;
  /** Latent style becomes visible after first use (Word unhideWhenUsed). */
  unhideWhenUsed?: boolean | undefined;
}
