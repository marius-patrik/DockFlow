/**
 * Character formatting (Word Home > Font + Font dialog): run-level font
 * family/size, underline style/colour, advanced scale/spacing/position/
 * kerning, text effects, character shading/border, OpenType features
 * (ligatures, number form/spacing, stylistic sets, contextual
 * alternates) and run language, stored as attrs on the
 * `characterFormat` mark. Pure helpers shared by the editor extension
 * and the server Typst serializer/parser.
 */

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
};

function clampedNumber(value: unknown, min: number, max: number): number | null {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : null;
}

function languageTag(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const tag = value.trim();
  if (!/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(tag)) return null;
  const [primary, ...rest] = tag.split('-');
  return [
    primary.toLowerCase(),
    ...rest.map((part) => (part.length === 2 ? part.toUpperCase() : part)),
  ].join('-');
}

function hexColour(value: unknown): string | null {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : null;
}

export function normalizeCharacterFormat(
  attrs: Record<string, unknown> | null | undefined,
): CharacterFormat {
  const raw = attrs ?? {};
  const family =
    typeof raw.fontFamily === 'string' && raw.fontFamily.trim()
      ? raw.fontFamily.trim().slice(0, 100)
      : null;
  const size =
    typeof raw.fontSizePt === 'number' && Number.isFinite(raw.fontSizePt)
      ? Math.min(MAX_FONT_SIZE_PT, Math.max(MIN_FONT_SIZE_PT, raw.fontSizePt))
      : null;
  const style = UNDERLINE_STYLES.includes(raw.underlineStyle as UnderlineStyle)
    ? (raw.underlineStyle as UnderlineStyle)
    : null;
  const scale = clampedNumber(raw.scalePercent, MIN_SCALE_PERCENT, MAX_SCALE_PERCENT);
  const spacing = clampedNumber(raw.spacingPt, -MAX_SPACING_PT, MAX_SPACING_PT);
  const position = clampedNumber(raw.positionPt, -MAX_POSITION_PT, MAX_POSITION_PT);
  const effect = TEXT_EFFECTS.includes(raw.textEffect as TextEffect)
    ? (raw.textEffect as TextEffect)
    : null;
  return {
    fontFamily: family,
    fontSizePt: size,
    underlineStyle: style,
    underlineColor: style ? hexColour(raw.underlineColor) : null,
    scalePercent: scale === 100 ? null : scale,
    spacingPt: spacing === 0 ? null : spacing,
    positionPt: position === 0 ? null : position,
    kerningPt: clampedNumber(raw.kerningPt, MIN_FONT_SIZE_PT, MAX_FONT_SIZE_PT),
    textEffect: effect,
    effectColor: effect ? hexColour(raw.effectColor) : null,
    shadingColor: hexColour(raw.shadingColor),
    borderColor: hexColour(raw.borderColor),
    ligatures: LIGATURE_MODES.includes(raw.ligatures as LigatureMode)
      ? (raw.ligatures as LigatureMode)
      : null,
    numberForm:
      raw.numberForm === 'lining' || raw.numberForm === 'oldstyle' ? raw.numberForm : null,
    numberSpacing:
      raw.numberSpacing === 'proportional' || raw.numberSpacing === 'tabular'
        ? raw.numberSpacing
        : null,
    stylisticSet: (() => {
      const set = clampedNumber(raw.stylisticSet, 1, MAX_STYLISTIC_SET);
      return set === null ? null : Math.round(set);
    })(),
    contextualAlternates:
      raw.contextualAlternates === true || raw.contextualAlternates === 'true'
        ? true
        : raw.contextualAlternates === false || raw.contextualAlternates === 'false'
          ? false
          : null,
    language: languageTag(raw.language),
  };
}

/**
 * OpenType feature switches for a format, as tag -> 0/1. Shared by the
 * editor CSS (font-feature-settings) and the Typst serializer
 * (#text(features: (...))). Explicit 0s matter: Word's "none" and
 * single-kind ligature choices turn the other kinds off.
 */
export function openTypeFeatures(format: CharacterFormat): Array<[string, 0 | 1]> {
  const features: Array<[string, 0 | 1]> = [];
  if (format.ligatures) {
    const on = (kind: string) =>
      format.ligatures === 'all' || format.ligatures?.split('-').includes(kind) ? 1 : 0;
    features.push(
      ['liga', on('standard') as 0 | 1],
      ['clig', on('contextual') as 0 | 1],
      ['hlig', on('historical') as 0 | 1],
      ['dlig', on('discretionary') as 0 | 1],
    );
  }
  if (format.numberForm) {
    features.push(
      ['lnum', format.numberForm === 'lining' ? 1 : 0],
      ['onum', format.numberForm === 'oldstyle' ? 1 : 0],
    );
  }
  if (format.numberSpacing) {
    features.push(
      ['pnum', format.numberSpacing === 'proportional' ? 1 : 0],
      ['tnum', format.numberSpacing === 'tabular' ? 1 : 0],
    );
  }
  if (format.stylisticSet) {
    features.push([`ss${String(format.stylisticSet).padStart(2, '0')}`, 1]);
  }
  if (format.contextualAlternates !== null) {
    features.push(['calt', format.contextualAlternates ? 1 : 0]);
  }
  return features;
}

/** Inverse of openTypeFeatures for the Typst parser. */
export function characterFormatFromOpenTypeFeatures(
  features: Record<string, number>,
): Pick<
  CharacterFormat,
  'ligatures' | 'numberForm' | 'numberSpacing' | 'stylisticSet' | 'contextualAlternates'
> {
  const kinds: string[] = [];
  if (features.liga) kinds.push('standard');
  if (features.clig) kinds.push('contextual');
  if (features.hlig) kinds.push('historical');
  if (features.dlig) kinds.push('discretionary');
  const ligatureTags = ['liga', 'clig', 'hlig', 'dlig'].filter((tag) => tag in features);
  const ligatures: LigatureMode | null = !ligatureTags.length
    ? null
    : kinds.length === 0
      ? 'none'
      : kinds.length === 4
        ? 'all'
        : kinds.length === 1
          ? (kinds[0] as LigatureMode)
          : ((kinds.join('-') as LigatureMode) ?? null);
  const stylistic = Object.keys(features).find((tag) => /^ss\d{2}$/.test(tag) && features[tag]);
  return {
    ligatures: ligatures && LIGATURE_MODES.includes(ligatures) ? ligatures : null,
    numberForm: features.lnum ? 'lining' : features.onum ? 'oldstyle' : null,
    numberSpacing: features.tnum ? 'tabular' : features.pnum ? 'proportional' : null,
    stylisticSet: stylistic ? Number(stylistic.slice(2)) : null,
    contextualAlternates: 'calt' in features ? Boolean(features.calt) : null,
  };
}

export function isEmptyCharacterFormat(format: CharacterFormat): boolean {
  return Object.values(format).every((value) => value === null);
}

/** Inline CSS for the editor span; empty string when nothing set. */
export function characterFormatStyle(format: CharacterFormat): string {
  const parts: string[] = [];
  if (format.fontFamily) parts.push(`font-family: "${format.fontFamily.replace(/"/g, '')}"`);
  if (format.fontSizePt) parts.push(`font-size: ${format.fontSizePt}pt`);
  if (format.underlineStyle) {
    const cssStyle = format.underlineStyle === 'single' ? 'solid' : format.underlineStyle;
    parts.push('text-decoration-line: underline', `text-decoration-style: ${cssStyle}`);
    if (format.underlineColor) parts.push(`text-decoration-color: ${format.underlineColor}`);
  }
  if (format.spacingPt) parts.push(`letter-spacing: ${format.spacingPt}pt`);
  if (format.positionPt) parts.push(`vertical-align: ${format.positionPt}pt`);
  if (format.kerningPt) parts.push('font-kerning: normal');
  if (format.scalePercent) {
    parts.push(
      'display: inline-block',
      `transform: scaleX(${format.scalePercent / 100})`,
      'transform-origin: left center',
    );
  }
  const features = openTypeFeatures(format);
  if (features.length) {
    parts.push(
      `font-feature-settings: ${features.map(([tag, value]) => `"${tag}" ${value}`).join(', ')}`,
    );
  }
  if (format.shadingColor) parts.push(`background-color: ${format.shadingColor}`);
  if (format.borderColor) {
    parts.push(`border: 0.5pt solid ${format.borderColor}`, 'padding: 0 1pt');
  }
  if (format.textEffect) {
    const colour = format.effectColor ?? '#808080';
    if (format.textEffect === 'outline') parts.push(`-webkit-text-stroke: 0.5pt ${colour}`);
    if (format.textEffect === 'shadow') parts.push(`text-shadow: 1pt 1pt 1pt ${colour}`);
    if (format.textEffect === 'glow') parts.push(`text-shadow: 0 0 4pt ${colour}`);
    if (format.textEffect === 'reflection') {
      parts.push('-webkit-box-reflect: below 0 linear-gradient(transparent 60%, rgba(0,0,0,0.35))');
    }
  }
  return parts.join('; ');
}

/**
 * Word Grow/Shrink Font (Ctrl+] / Ctrl+[): step through the dropdown
 * sizes; outside the list, ±1pt below 8 and ±10pt above 72.
 */
export function growFontSize(currentPt: number, direction: 1 | -1): number {
  const sizes = FONT_SIZES_PT as readonly number[];
  if (direction === 1) {
    const next = sizes.find((size) => size > currentPt);
    return next ?? Math.min(MAX_FONT_SIZE_PT, currentPt + 10);
  }
  const prev = [...sizes].reverse().find((size) => size < currentPt);
  return prev ?? Math.max(MIN_FONT_SIZE_PT, currentPt - 1);
}

/** Typst dash pattern for an underline style (null = solid). Wavy has
 * no Typst equivalent: densely-dotted approximates it and the
 * serializer adds a round-trip marker comment. */
export function typstUnderlineDash(style: UnderlineStyle): string | null {
  switch (style) {
    case 'dotted':
      return 'dotted';
    case 'dashed':
      return 'dashed';
    case 'wavy':
      return 'densely-dotted';
    default:
      return null;
  }
}

export function underlineStyleFromTypstDash(dash: string | null): UnderlineStyle {
  if (dash === 'dotted') return 'dotted';
  if (dash === 'dashed') return 'dashed';
  if (dash === 'densely-dotted') return 'wavy';
  return 'single';
}
