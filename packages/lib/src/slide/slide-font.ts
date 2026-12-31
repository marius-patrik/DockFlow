import type { SlideDeck, SlideShape, SlideTheme } from '@dockflow/lib/slide/slide-model';

/** Slide §2.3 Font engine (slice 6): pure character formatting shared by
 * the panel, the server procedures (auto-MCP) and PPTX conversion. */

/** Shared slide type scale (pt): every default/placeholder text size in
 * the slide domain comes from here, never a bare literal at the call
 * site (styling ratchet, .agents/plans/styling-ratchet-gate.md). */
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

export function substituteFont(family: string): string {
  if ((FONT_CATALOGUE as readonly string[]).includes(family)) return family;
  return FONT_SUBSTITUTES[family.toLowerCase()] ?? 'Calibri';
}

export function isKnownFont(family: string): boolean {
  return (FONT_CATALOGUE as readonly string[]).includes(family);
}

export interface MissingFont {
  family: string;
  substitute: string;
  shapeCount: number;
}

/** Fonts used by the deck that the catalogue cannot render exactly. */
export function missingFonts(deck: SlideDeck): MissingFont[] {
  const counts = new Map<string, number>();
  for (const slide of deck.slides)
    for (const shape of slide.shapes)
      if (shape.text && !isKnownFont(shape.fontFamily))
        counts.set(shape.fontFamily, (counts.get(shape.fontFamily) ?? 0) + 1);
  return [...counts.entries()]
    .map(([family, shapeCount]) => ({ family, substitute: substituteFont(family), shapeCount }))
    .sort((a, b) => a.family.localeCompare(b.family));
}

export function deckFonts(deck: SlideDeck): string[] {
  const fonts = new Set<string>([deck.theme.headingFont, deck.theme.bodyFont]);
  for (const slide of deck.slides)
    for (const shape of slide.shapes) if (shape.text) fonts.add(shape.fontFamily);
  return [...fonts].sort((a, b) => a.localeCompare(b));
}

/** PowerPoint font-size ladder (pt). */
export const FONT_SIZES = [
  8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 44, 48, 54, 60, 66, 72, 80, 88, 96,
] as const;

export function stepFontSize(size: number, direction: 1 | -1): number {
  if (direction === 1) {
    const next = FONT_SIZES.find((s) => s > size);
    return next ?? Math.min(200, size + 8);
  }
  const prev = [...FONT_SIZES].reverse().find((s) => s < size);
  return prev ?? Math.max(6, size - 1);
}

/** Character-spacing presets in points (PowerPoint Font dialog). */
export const CHAR_SPACING_PRESETS = [
  { id: 'very-tight', label: 'Very tight', pt: -1.5 },
  { id: 'tight', label: 'Tight', pt: -0.75 },
  { id: 'normal', label: 'Normal', pt: 0 },
  { id: 'loose', label: 'Loose', pt: 1.5 },
  { id: 'very-loose', label: 'Very loose', pt: 3 },
] as const;

export type ChangeCaseMode = 'sentence' | 'lower' | 'upper' | 'capitalize' | 'toggle';

export function changeCase(text: string, mode: ChangeCaseMode): string {
  switch (mode) {
    case 'lower':
      return text.toLowerCase();
    case 'upper':
      return text.toUpperCase();
    case 'capitalize':
      return text
        .toLowerCase()
        .replace(/(^|[\s(["'“‘-])(\p{L})/gu, (_, p, c) => p + c.toUpperCase());
    case 'toggle':
      return [...text]
        .map((c) => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase()))
        .join('');
    case 'sentence':
      return text.toLowerCase().replace(/(^\s*\p{L}|[.!?]\s+\p{L})/gu, (m) => m.toUpperCase());
  }
}

/** Clear all formatting: theme body font/colour, every character flag off. */
export function clearFormatting(shape: SlideShape, theme: SlideTheme): SlideShape {
  return {
    ...shape,
    fontFamily: theme.bodyFont,
    fontSize: SLIDE_FONT_SIZE.heading,
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    baseline: 'none',
    baselineOffsetPct: 0,
    highlight: 'transparent',
    charSpacingPt: 0,
    caps: 'none',
    equalizeHeight: false,
    textShadow: false,
    textOutline: false,
    textGlow: false,
    textReflection: false,
    textRotation3d: 0,
    kerning: true,
    ligatures: 'standard',
    numberForm: 'default',
    numberSpacing: 'default',
    stylisticSet: 0,
    color: theme.text,
  };
}

/** CSS projection of the character format (canvas + dialog preview). */
export function characterCss(shape: SlideShape): Record<string, string | number | undefined> {
  const shadows: string[] = [];
  if (shape.textShadow) shadows.push('0.06em 0.06em 0.08em rgba(0,0,0,0.45)');
  if (shape.textGlow) shadows.push(`0 0 0.35em ${shape.color}`);
  const numeric = [
    shape.numberForm === 'lining'
      ? 'lining-nums'
      : shape.numberForm === 'oldstyle'
        ? 'oldstyle-nums'
        : '',
    shape.numberSpacing === 'tabular'
      ? 'tabular-nums'
      : shape.numberSpacing === 'proportional'
        ? 'proportional-nums'
        : '',
  ].filter(Boolean);
  return {
    fontFamily: `'${substituteFont(shape.fontFamily)}', sans-serif`,
    fontWeight: shape.bold ? 700 : 400,
    fontStyle: shape.italic ? 'italic' : undefined,
    color: shape.color,
    backgroundColor: shape.highlight !== 'transparent' ? shape.highlight : undefined,
    textDecoration:
      [shape.underline ? 'underline' : '', shape.strike ? 'line-through' : '']
        .filter(Boolean)
        .join(' ') || undefined,
    letterSpacing: shape.charSpacingPt ? `${shape.charSpacingPt}pt` : undefined,
    textTransform: shape.caps === 'all' ? 'uppercase' : undefined,
    fontVariantCaps: shape.caps === 'small' ? 'small-caps' : undefined,
    fontKerning: shape.kerning ? 'normal' : 'none',
    fontVariantLigatures:
      shape.ligatures === 'none'
        ? 'none'
        : shape.ligatures === 'discretionary'
          ? 'discretionary-ligatures'
          : shape.ligatures === 'historical'
            ? 'historical-ligatures'
            : 'common-ligatures',
    fontVariantNumeric: numeric.length ? numeric.join(' ') : undefined,
    fontFeatureSettings: shape.stylisticSet
      ? `"ss${String(shape.stylisticSet).padStart(2, '0')}"`
      : undefined,
    textShadow: shadows.length ? shadows.join(', ') : undefined,
    WebkitTextStroke: shape.textOutline ? `0.03em ${shape.color}` : undefined,
    transform:
      [
        shape.baseline === 'super'
          ? 'translateY(-0.35em) scale(0.7)'
          : shape.baseline === 'sub'
            ? 'translateY(0.2em) scale(0.7)'
            : '',
        shape.baselineOffsetPct ? `translateY(${-shape.baselineOffsetPct / 100}em)` : '',
        shape.equalizeHeight ? 'scaleY(1.15)' : '',
        shape.textRotation3d ? `perspective(400px) rotateY(${shape.textRotation3d}deg)` : '',
      ]
        .filter(Boolean)
        .join(' ') || undefined,
    WebkitBoxReflect: shape.textReflection
      ? 'below 0.1em linear-gradient(transparent 65%, rgba(255,255,255,0.35))'
      : undefined,
  };
}

/** Recent fonts/colours list maintenance (most recent first, deduped). */
export function pushRecent(list: string[], value: string, cap = 8): string[] {
  return [value, ...list.filter((v) => v !== value)].slice(0, cap);
}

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

export function themeColours(theme: SlideTheme): { label: string; value: string }[] {
  return [
    { label: 'Text', value: theme.text },
    { label: 'Background', value: theme.background },
    { label: 'Accent', value: theme.accent },
  ];
}
