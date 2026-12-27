/**
 * List formatting (Word Home > Paragraph bullets/numbering/multilevel):
 * bullet glyph library, numbering formats, start-at/restart and legal
 * multilevel numbering, stored as node attrs on bulletList/orderedList
 * (`listStyle`, `bulletSymbol`, `multilevel`; ordered lists also carry
 * Tiptap's `start`). Pure helpers shared by the editor extension and
 * the server Typst serializer/parser.
 */

export type BulletStyle =
  'disc' | 'circle' | 'square' | 'dash' | 'check' | 'arrow' | 'star' | 'diamond' | 'none';
export type NumberFormat =
  'decimal' | 'decimalParen' | 'lowerAlpha' | 'upperAlpha' | 'lowerRoman' | 'upperRoman' | 'padded';

export interface BulletStyleDef {
  id: BulletStyle;
  label: string;
  /** Marker glyph shown in the library and in Typst output. */
  symbol: string;
  /** CSS list-style-type value for the editor. */
  css: string;
}

export const BULLET_STYLES: BulletStyleDef[] = [
  { id: 'disc', label: 'Disc', symbol: '•', css: 'disc' },
  { id: 'circle', label: 'Circle', symbol: '○', css: 'circle' },
  { id: 'square', label: 'Square', symbol: '▪', css: 'square' },
  { id: 'dash', label: 'Dash', symbol: '–', css: '"– "' },
  { id: 'check', label: 'Check', symbol: '✓', css: '"✓ "' },
  { id: 'arrow', label: 'Arrow', symbol: '➤', css: '"➤ "' },
  { id: 'star', label: 'Star', symbol: '★', css: '"★ "' },
  { id: 'diamond', label: 'Diamond', symbol: '◆', css: '"◆ "' },
  { id: 'none', label: 'No bullet', symbol: '', css: 'none' },
];

/** Extra glyphs offered by Define New Bullet (symbol picker). */
export const BULLET_SYMBOLS = ['•', '○', '▪', '–', '✓', '➤', '★', '◆', '❖', '§', '†', '→'];

export interface NumberFormatDef {
  id: NumberFormat;
  label: string;
  /** Example markers for 1, 2, 3. */
  example: string;
  /** CSS list-style-type value for the editor. */
  css: string;
  /** Typst numbering pattern. */
  typst: string;
}

export const NUMBER_FORMATS: NumberFormatDef[] = [
  { id: 'decimal', label: '1. 2. 3.', example: '1.', css: 'decimal', typst: '1.' },
  { id: 'decimalParen', label: '1) 2) 3)', example: '1)', css: 'decimal', typst: '1)' },
  { id: 'lowerAlpha', label: 'a) b) c)', example: 'a)', css: 'lower-alpha', typst: 'a)' },
  { id: 'upperAlpha', label: 'A. B. C.', example: 'A.', css: 'upper-alpha', typst: 'A.' },
  { id: 'lowerRoman', label: 'i. ii. iii.', example: 'i.', css: 'lower-roman', typst: 'i.' },
  { id: 'upperRoman', label: 'I. II. III.', example: 'I.', css: 'upper-roman', typst: 'I.' },
  { id: 'padded', label: '01. 02. 03.', example: '01.', css: 'decimal-leading-zero', typst: '01.' },
];

export interface ListFormat {
  bulletStyle: BulletStyle | null;
  /** Custom bullet glyph (Define New Bullet); wins over bulletStyle. */
  bulletSymbol: string | null;
  numberFormat: NumberFormat | null;
  /** Legal multilevel numbering (1. / 1.1 / 1.1.1) for ordered lists. */
  multilevel: boolean;
  /** Ordered list start value (restart numbering); null = 1. */
  start: number | null;
}

export const EMPTY_LIST_FORMAT: ListFormat = {
  bulletStyle: null,
  bulletSymbol: null,
  numberFormat: null,
  multilevel: false,
  start: null,
};

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : null;
}

/** Validate/clamp raw node attrs into a ListFormat. */
export function normalizeListFormat(attrs: Record<string, unknown> | undefined): ListFormat {
  const symbol = attrs?.bulletSymbol;
  const start = attrs?.start;
  return {
    bulletStyle: oneOf(
      attrs?.listStyle,
      BULLET_STYLES.map((style) => style.id),
    ),
    bulletSymbol:
      typeof symbol === 'string' && symbol.length > 0 && [...symbol].length <= 2 ? symbol : null,
    numberFormat: oneOf(
      attrs?.listStyle,
      NUMBER_FORMATS.map((format) => format.id),
    ),
    multilevel: attrs?.multilevel === true,
    start:
      typeof start === 'number' && Number.isFinite(start)
        ? Math.min(9999, Math.max(0, Math.round(start)))
        : null,
  };
}

/** True when the format differs from a plain bullet/numbered list. */
export function hasListFormat(format: ListFormat, ordered: boolean): boolean {
  if (ordered) {
    return (
      (format.numberFormat !== null && format.numberFormat !== 'decimal') ||
      format.multilevel ||
      (format.start !== null && format.start !== 1)
    );
  }
  return (
    format.bulletSymbol !== null || (format.bulletStyle !== null && format.bulletStyle !== 'disc')
  );
}

/** Inline CSS for the editor rendering of a list format. */
export function listFormatStyle(format: ListFormat, ordered: boolean): string {
  if (ordered) {
    const def = NUMBER_FORMATS.find((entry) => entry.id === format.numberFormat);
    return def && def.id !== 'decimal' ? `list-style-type: ${def.css}` : '';
  }
  if (format.bulletSymbol) return `list-style-type: "${format.bulletSymbol} "`;
  const def = BULLET_STYLES.find((entry) => entry.id === format.bulletStyle);
  return def && def.id !== 'disc' ? `list-style-type: ${def.css}` : '';
}

const ROMAN: Array<[number, string]> = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

export function toRoman(value: number): string {
  let rest = Math.max(1, Math.round(value));
  let out = '';
  for (const [amount, glyph] of ROMAN) {
    while (rest >= amount) {
      out += glyph;
      rest -= amount;
    }
  }
  return out;
}

export function toAlpha(value: number): string {
  let rest = Math.max(1, Math.round(value));
  let out = '';
  while (rest > 0) {
    rest -= 1;
    out = String.fromCharCode(97 + (rest % 26)) + out;
    rest = Math.floor(rest / 26);
  }
  return out;
}

/**
 * Marker label for one item: `path` is the 1-based index at each
 * nesting level (legal multilevel joins the whole path).
 */
export function listMarkerLabel(format: ListFormat, ordered: boolean, path: number[]): string {
  if (!ordered) {
    if (format.bulletSymbol) return format.bulletSymbol;
    return BULLET_STYLES.find((entry) => entry.id === format.bulletStyle)?.symbol ?? '•';
  }
  const value = (format.start ?? 1) + (path[path.length - 1] ?? 1) - 1;
  if (format.multilevel) {
    const head = path.slice(0, -1);
    return `${[...head, value].map((part) => String(part).padStart(1, '0')).join('.')}.`;
  }
  switch (format.numberFormat ?? 'decimal') {
    case 'decimalParen':
      return `${value})`;
    case 'lowerAlpha':
      return `${toAlpha(value)})`;
    case 'upperAlpha':
      return `${toAlpha(value).toUpperCase()}.`;
    case 'lowerRoman':
      return `${toRoman(value).toLowerCase()}.`;
    case 'upperRoman':
      return `${toRoman(value)}.`;
    case 'padded':
      return `${String(value).padStart(2, '0')}.`;
    default:
      return `${value}.`;
  }
}

/**
 * Typst `#set` rule scoping a styled list, or null for a plain list
 * (which serialises as bare `-`/`+` markup). Inverse is
 * listFormatFromTypstSet in the parser.
 */
export function typstListSetRule(format: ListFormat, ordered: boolean): string | null {
  if (!hasListFormat(format, ordered)) return null;
  if (!ordered) {
    const symbol =
      format.bulletSymbol ??
      BULLET_STYLES.find((entry) => entry.id === format.bulletStyle)?.symbol ??
      '•';
    return symbol === '' ? '#set list(marker: [])' : `#set list(marker: [${symbol}])`;
  }
  const args: string[] = [];
  if (format.multilevel) {
    args.push('numbering: "1.1."', 'full: true');
  } else if (format.numberFormat && format.numberFormat !== 'decimal') {
    const def = NUMBER_FORMATS.find((entry) => entry.id === format.numberFormat);
    if (def) args.push(`numbering: "${def.typst}"`);
  }
  if (format.start !== null && format.start !== 1) args.push(`start: ${format.start}`);
  return args.length ? `#set enum(${args.join(', ')})` : null;
}

/** Inverse of typstListSetRule for the serializer's own output. */
export function listFormatFromTypstSet(rule: string): Partial<ListFormat> | null {
  const bullet = /^#set list\(marker: \[(.*)\]\)$/.exec(rule.trim());
  if (bullet) {
    const symbol = bullet[1];
    if (symbol === '') return { bulletStyle: 'none', bulletSymbol: null };
    const known = BULLET_STYLES.find((entry) => entry.symbol === symbol);
    return known
      ? { bulletStyle: known.id, bulletSymbol: null }
      : { bulletStyle: null, bulletSymbol: symbol };
  }
  const enumeration = /^#set enum\((.*)\)$/.exec(rule.trim());
  if (enumeration) {
    const body = enumeration[1];
    const numbering = /numbering: "([^"]+)"/.exec(body)?.[1];
    const start = /start: (\d+)/.exec(body)?.[1];
    const multilevel = numbering === '1.1.' && /full: true/.test(body);
    const format = NUMBER_FORMATS.find((entry) => entry.typst === numbering);
    return {
      numberFormat: multilevel ? null : (format?.id ?? null),
      multilevel,
      start: start ? Number(start) : null,
    };
  }
  return null;
}
