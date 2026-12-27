/**
 * Character formatting (Word Home > Font): run-level font family, font
 * size and underline style/colour, stored as attrs on the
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

export interface CharacterFormat {
  fontFamily: string | null;
  fontSizePt: number | null;
  underlineStyle: UnderlineStyle | null;
  underlineColor: string | null;
}

export const EMPTY_CHARACTER_FORMAT: CharacterFormat = {
  fontFamily: null,
  fontSizePt: null,
  underlineStyle: null,
  underlineColor: null,
};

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
  return {
    fontFamily: family,
    fontSizePt: size,
    underlineStyle: style,
    underlineColor: style ? hexColour(raw.underlineColor) : null,
  };
}

export function isEmptyCharacterFormat(format: CharacterFormat): boolean {
  return (
    !format.fontFamily && !format.fontSizePt && !format.underlineStyle && !format.underlineColor
  );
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
