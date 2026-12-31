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

export const ROMAN: Array<[number, string]> = [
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
export { normalizeListFormat } from '@dockflow/lib/document/normalize-list-format';
