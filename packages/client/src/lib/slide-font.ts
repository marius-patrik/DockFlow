/** Shared slide type scale (pt): every default/placeholder text size in
 * the slide domain comes from here, never a bare literal at the call
 * site (styling ratchet, .agents/notes/plans/styling-ratchet-gate.md). */
export const SLIDE_FONT_SIZE = {
  footnote: 12,
  caption: 14,
  small: 16,
  body: 18,
  lead: 20,
  heading: 24,
  subtitle: 28,
  title: 40,
  display: 44,
} as const;

export const FONT_CATALOGUE = [
  'Calibri',
  'Calibri Light',
  'Cambria',
  'Arial',
  'Arial Narrow',
  'Helvetica',
  'Verdana',
  'Tahoma',
  'Trebuchet MS',
  'Segoe UI',
  'Georgia',
  'Times New Roman',
  'Garamond',
  'Book Antiqua',
  'Palatino Linotype',
  'Courier New',
  'Consolas',
  'Lucida Console',
  'Comic Sans MS',
  'Impact',
  'Franklin Gothic Medium',
  'Century Gothic',
  'Futura',
  'Gill Sans',
  'Optima',
  'Baskerville',
  'Didot',
  'American Typewriter',
  'Andale Mono',
  'Menlo',
  'Monaco',
  'Inter',
  'Roboto',
  'Open Sans',
  'Lato',
  'Montserrat',
  'Source Sans Pro',
  'Noto Sans',
  'PT Sans',
  'Ubuntu',
] as const;

/** Substitute used when a deck font is outside the catalogue. */
export const FONT_SUBSTITUTES: Record<string, string> = {
  'calibri light': 'Calibri',
  helvetica: 'Arial',
  futura: 'Century Gothic',
  'gill sans': 'Calibri',
  optima: 'Segoe UI',
  baskerville: 'Georgia',
  didot: 'Georgia',
  menlo: 'Consolas',
  monaco: 'Consolas',
  inter: 'Segoe UI',
  roboto: 'Arial',
  'open sans': 'Segoe UI',
  lato: 'Calibri',
  montserrat: 'Century Gothic',
  ubuntu: 'Verdana',
};

export interface MissingFont {
  family: string;
  substitute: string;
  shapeCount: number;
}

/** PowerPoint font-size ladder (pt). */
export const FONT_SIZES = [
  8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 44, 48, 54, 60, 66, 72, 80, 88, 96,
] as const;

/** Character-spacing presets in points (PowerPoint Font dialog). */
export const CHAR_SPACING_PRESETS = [
  { id: 'very-tight', label: 'Very tight', pt: -1.5 },
  { id: 'tight', label: 'Tight', pt: -0.75 },
  { id: 'normal', label: 'Normal', pt: 0 },
  { id: 'loose', label: 'Loose', pt: 1.5 },
  { id: 'very-loose', label: 'Very loose', pt: 3 },
] as const;

export type ChangeCaseMode = 'sentence' | 'lower' | 'upper' | 'capitalize' | 'toggle';

export const STANDARD_COLOURS = [
  '#c00000',
  '#ff0000',
  '#ffc000',
  '#ffff00',
  '#92d050',
  '#00b050',
  '#00b0f0',
  '#0070c0',
  '#002060',
  '#7030a0',
] as const;

export const HIGHLIGHT_COLOURS = [
  '#ffff00',
  '#00ff00',
  '#00ffff',
  '#ff00ff',
  '#0000ff',
  '#ff0000',
  '#000080',
  '#008080',
  '#008000',
  '#800080',
  '#800000',
  '#808000',
  '#808080',
  '#c0c0c0',
  '#000000',
] as const;
