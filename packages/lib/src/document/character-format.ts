export type UnderlineStyle = 'single' | 'double' | 'dotted' | 'dashed' | 'wavy';

export const UNDERLINE_STYLES: UnderlineStyle[] = ['single', 'double', 'dotted', 'dashed', 'wavy'];

/**
 * Font families the server can actually render/compile (fontconfig +
 * Typst on the VM): theme entries first (serif/sans/mono generics map
 * to the page defaults in Typst), then installed families. Arbitrary
 * names are accepted too — Typst falls back with a warning, the
 * editor falls back to the generic stack.
 */
export const FONT_FAMILIES: Array<{ name: string; kind: 'theme' | 'serif' | 'sans' | 'mono' }> = [
  { name: 'DejaVu Serif', kind: 'theme' },
  { name: 'DejaVu Sans', kind: 'theme' },
  { name: 'DejaVu Sans Mono', kind: 'theme' },
  { name: 'Liberation Serif', kind: 'serif' },
  { name: 'FreeSerif', kind: 'serif' },
  { name: 'Bitstream Charter', kind: 'serif' },
  { name: 'Liberation Sans', kind: 'sans' },
  { name: 'FreeSans', kind: 'sans' },
  { name: 'Liberation Mono', kind: 'mono' },
  { name: 'FreeMono', kind: 'mono' },
];

/** Word's font-size dropdown values (pt). */
export const FONT_SIZES_PT = [
  8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72,
] as const;

/** Shrunk run size (enclose-shrink, combine-characters): em step
 * relative to the surrounding document text. */
export const SHRUNK_RUN_FONT_SIZE_EM = 0.85;

export const MIN_FONT_SIZE_PT = 1;

export const MAX_FONT_SIZE_PT = 1638;

export type TextEffect = 'outline' | 'shadow' | 'reflection' | 'glow';

export const TEXT_EFFECTS: TextEffect[] = ['outline', 'shadow', 'reflection', 'glow'];

/** Word Font dialog > OpenType > Ligatures choices. */
export type LigatureMode =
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

export const LIGATURE_MODES: LigatureMode[] = [
  'none',
  'standard',
  'contextual',
  'historical',
  'discretionary',
  'standard-contextual',
  'standard-historical',
  'contextual-historical',
  'standard-contextual-historical',
  'all',
];

export type NumberForm = 'lining' | 'oldstyle';

export type NumberSpacing = 'proportional' | 'tabular';

export const MAX_STYLISTIC_SET = 20;

/** Proofing languages offered in the toolbar (BCP 47); any valid tag
 * is accepted by normalize, these are the menu presets. */
export const RUN_LANGUAGES: Array<[string, string]> = [
  ['en-GB', 'English (UK)'],
  ['en-US', 'English (US)'],
  ['sk', 'Slovenčina'],
  ['cs', 'Čeština'],
  ['de', 'Deutsch'],
  ['fr', 'Français'],
  ['ar', 'العربية'],
  ['he', 'עברית'],
];

/** Word Font dialog > Advanced bounds. */
export const MIN_SCALE_PERCENT = 1;

export const MAX_SCALE_PERCENT = 600;

export const MAX_SPACING_PT = 100;

export const MAX_POSITION_PT = 100;

/** Word Enclose Characters symbols + style (shrink text / enlarge symbol). */
export type EncloseShape = 'circle' | 'box' | 'triangle' | 'diamond';

export const ENCLOSE_SHAPES: EncloseShape[] = ['circle', 'box', 'triangle', 'diamond'];

export type EncloseStyle = 'shrink' | 'enlarge';

/** Word Phonetic Guide alignment of the ruby text over its base. */
export type RubyAlign = 'left' | 'center' | 'right' | 'distributed';

export const RUBY_ALIGNS: RubyAlign[] = ['left', 'center', 'right', 'distributed'];

/** Word Fit Text width presets (cm); arbitrary widths are accepted too. */
export const FIT_TEXT_WIDTHS_CM = [1, 1.5, 2, 3, 4, 5, 7.5, 10] as const;

/** Word East Asian layout: tate-chu-yoko / combine characters. */
export type EastAsianLayout = 'horizontal-in-vertical' | 'combine-characters';

export const EAST_ASIAN_LAYOUTS: EastAsianLayout[] = [
  'horizontal-in-vertical',
  'combine-characters',
];

export const MIN_FIT_TEXT_WIDTH_CM = 0.1;

export const MAX_FIT_TEXT_WIDTH_CM = 50;

export interface CharacterFormat {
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

export const EMPTY_CHARACTER_FORMAT: CharacterFormat = {
  fontFamily: null,
  fontSizePt: null,
  underlineStyle: null,
  underlineColor: null,
  scalePercent: null,
  spacingPt: null,
  positionPt: null,
  kerningPt: null,
  textEffect: null,
  effectColor: null,
  shadingColor: null,
  borderColor: null,
  ligatures: null,
  numberForm: null,
  numberSpacing: null,
  stylisticSet: null,
  contextualAlternates: null,
  language: null,
  enclose: null,
  encloseStyle: null,
  rubyText: null,
  rubyAlign: null,
  fitTextWidthCm: null,
  eastAsianLayout: null,
};

export { characterFormatStyle } from '@dockflow/lib/document/character-format-style';
export { growFontSize } from '@dockflow/lib/document/grow-font-size';
export { isEmptyCharacterFormat } from '@dockflow/lib/document/is-empty-character-format';
export { normalizeCharacterFormat } from '@dockflow/lib/document/normalize-character-format';
