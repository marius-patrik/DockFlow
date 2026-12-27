/**
 * Document Design tab engine (Word §5, docs/plans/document-design.md):
 * theme / colour / font / effects / style-set / spacing catalogues as
 * data, junk-repair normalisation, apply operations, derived style
 * overrides, .thmx (OOXML theme) XML round-trip, saved-theme library
 * normalisation, editor CSS variables and Typst preamble clauses.
 * Pure; shared by the Design bar, the server procedures and the
 * Typst preamble.
 */

import type {
  DocumentDesign,
  DocumentPageBackground,
  DocumentPageBorder,
  DocumentWatermark,
  ThemeColours,
  ThemeEffects,
} from '../document-types';
import { DOCUMENT_STYLES, type DocumentStyle } from './styles';

export type {
  DocumentDesign,
  DocumentPageBackground,
  DocumentPageBorder,
  DocumentWatermark,
  ThemeColours,
  ThemeEffects,
};

export interface DocumentTheme {
  id: string;
  name: string;
  colours: ThemeColours;
  fonts: { heading: string; body: string };
  effects: ThemeEffects;
}

const colours = (
  text: string,
  background: string,
  accents: [string, string, string, string, string, string],
  hyperlink = '#0563c1',
  followedHyperlink = '#954f72',
): ThemeColours => ({
  text,
  background,
  accent1: accents[0],
  accent2: accents[1],
  accent3: accents[2],
  accent4: accents[3],
  accent5: accents[4],
  accent6: accents[5],
  hyperlink,
  followedHyperlink,
});

/** Built-in themes (Word theme gallery names; values are Dockflow's). */
export const DOCUMENT_THEMES: DocumentTheme[] = [
  {
    id: 'office',
    name: 'Office',
    colours: colours('#262626', '#ffffff', [
      '#2e74b5',
      '#ed7d31',
      '#a5a5a5',
      '#ffc000',
      '#5b9bd5',
      '#70ad47',
    ]),
    fonts: { heading: 'DejaVu Sans', body: 'DejaVu Serif' },
    effects: 'subtle',
  },
  {
    id: 'facet',
    name: 'Facet',
    colours: colours('#333333', '#ffffff', [
      '#00b0b9',
      '#8ec740',
      '#f6b221',
      '#e94e1b',
      '#6a4c93',
      '#1d3557',
    ]),
    fonts: { heading: 'DejaVu Sans', body: 'DejaVu Sans' },
    effects: 'moderate',
  },
  {
    id: 'integral',
    name: 'Integral',
    colours: colours('#1f3864', '#ffffff', [
      '#2e75b6',
      '#548235',
      '#bf8f00',
      '#833c0b',
      '#385723',
      '#7f6000',
    ]),
    fonts: { heading: 'DejaVu Serif', body: 'DejaVu Serif' },
    effects: 'none',
  },
  {
    id: 'ion',
    name: 'Ion',
    colours: colours('#222222', '#ffffff', [
      '#e36c0a',
      '#f2a900',
      '#7f7f7f',
      '#385723',
      '#2e75b6',
      '#7030a0',
    ]),
    fonts: { heading: 'DejaVu Sans', body: 'DejaVu Sans' },
    effects: 'intense',
  },
  {
    id: 'organic',
    name: 'Organic',
    colours: colours('#3b2f2f', '#fdf8ee', [
      '#7a8450',
      '#a3b18a',
      '#d4a373',
      '#bc6c25',
      '#606c38',
      '#283618',
    ]),
    fonts: { heading: 'DejaVu Serif', body: 'DejaVu Serif' },
    effects: 'subtle',
  },
  {
    id: 'retrospect',
    name: 'Retrospect',
    colours: colours('#404040', '#ffffff', [
      '#c55a11',
      '#7f6000',
      '#375623',
      '#1f4e79',
      '#595959',
      '#843c0c',
    ]),
    fonts: { heading: 'DejaVu Serif', body: 'DejaVu Sans' },
    effects: 'moderate',
  },
  {
    id: 'slice',
    name: 'Slice',
    colours: colours('#262626', '#ffffff', [
      '#0f7b6c',
      '#e4572e',
      '#f2a541',
      '#4a6fa5',
      '#9b5de5',
      '#00bbf9',
    ]),
    fonts: { heading: 'DejaVu Sans', body: 'DejaVu Sans' },
    effects: 'moderate',
  },
  {
    id: 'vapor-trail',
    name: 'Vapor Trail',
    colours: colours('#2b2d42', '#f8f9ff', [
      '#4361ee',
      '#7209b7',
      '#f72585',
      '#4cc9f0',
      '#560bad',
      '#3a0ca3',
    ]),
    fonts: { heading: 'DejaVu Sans', body: 'DejaVu Serif' },
    effects: 'intense',
  },
];

export interface ColourSet {
  id: string;
  name: string;
  colours: ThemeColours;
}

export const COLOUR_SETS: ColourSet[] = DOCUMENT_THEMES.map((theme) => ({
  id: theme.id,
  name: theme.name,
  colours: theme.colours,
})).concat([
  {
    id: 'greyscale',
    name: 'Greyscale',
    colours: colours('#262626', '#ffffff', [
      '#404040',
      '#595959',
      '#737373',
      '#8c8c8c',
      '#a6a6a6',
      '#bfbfbf',
    ]),
  },
  {
    id: 'blue-warm',
    name: 'Blue Warm',
    colours: colours('#1c2b33', '#ffffff', [
      '#1f6f8b',
      '#d98e4a',
      '#5a8f7b',
      '#b5533c',
      '#7d8597',
      '#3d5a80',
    ]),
  },
]);

export interface FontPair {
  id: string;
  name: string;
  heading: string;
  body: string;
}

export const FONT_PAIRS: FontPair[] = [
  { id: 'office', name: 'Office', heading: 'DejaVu Sans', body: 'DejaVu Serif' },
  { id: 'serif', name: 'Serif Classic', heading: 'DejaVu Serif', body: 'DejaVu Serif' },
  { id: 'sans', name: 'Sans Modern', heading: 'DejaVu Sans', body: 'DejaVu Sans' },
  { id: 'editorial', name: 'Editorial', heading: 'DejaVu Serif', body: 'DejaVu Sans' },
  { id: 'technical', name: 'Technical', heading: 'DejaVu Sans Mono', body: 'DejaVu Sans' },
  { id: 'mono', name: 'Typewriter', heading: 'DejaVu Sans Mono', body: 'DejaVu Sans Mono' },
];

export const EFFECTS_SETS: Array<{ id: ThemeEffects; name: string; headingShadow: string }> = [
  { id: 'none', name: 'None', headingShadow: 'none' },
  { id: 'subtle', name: 'Subtle', headingShadow: '0 1px 1px rgb(0 0 0 / 0.12)' },
  { id: 'moderate', name: 'Moderate', headingShadow: '0 2px 3px rgb(0 0 0 / 0.22)' },
  { id: 'intense', name: 'Intense', headingShadow: '0 3px 6px rgb(0 0 0 / 0.35)' },
];

export interface StyleSet {
  id: string;
  name: string;
  /** Heading size scale + title alignment + quote treatment. */
  headingScale: number;
  headingWeight: number;
  titleAlign: 'left' | 'center';
  headingCaps: boolean;
  quoteItalic: boolean;
}

export const STYLE_SETS: StyleSet[] = [
  {
    id: 'default',
    name: 'Default',
    headingScale: 1,
    headingWeight: 400,
    titleAlign: 'left',
    headingCaps: false,
    quoteItalic: true,
  },
  {
    id: 'distinctive',
    name: 'Distinctive',
    headingScale: 1.15,
    headingWeight: 700,
    titleAlign: 'left',
    headingCaps: true,
    quoteItalic: true,
  },
  {
    id: 'elegant',
    name: 'Elegant',
    headingScale: 1.05,
    headingWeight: 400,
    titleAlign: 'center',
    headingCaps: false,
    quoteItalic: true,
  },
  {
    id: 'fancy',
    name: 'Fancy',
    headingScale: 1.25,
    headingWeight: 700,
    titleAlign: 'center',
    headingCaps: true,
    quoteItalic: false,
  },
  {
    id: 'manuscript',
    name: 'Manuscript',
    headingScale: 0.95,
    headingWeight: 700,
    titleAlign: 'center',
    headingCaps: false,
    quoteItalic: false,
  },
  {
    id: 'newsprint',
    name: 'Newsprint',
    headingScale: 1.1,
    headingWeight: 700,
    titleAlign: 'left',
    headingCaps: false,
    quoteItalic: false,
  },
  {
    id: 'simple',
    name: 'Simple',
    headingScale: 0.9,
    headingWeight: 400,
    titleAlign: 'left',
    headingCaps: false,
    quoteItalic: false,
  },
  {
    id: 'word-2003',
    name: 'Word 2003',
    headingScale: 1,
    headingWeight: 700,
    titleAlign: 'left',
    headingCaps: false,
    quoteItalic: true,
  },
  {
    id: 'word-2010',
    name: 'Word 2010',
    headingScale: 1.05,
    headingWeight: 400,
    titleAlign: 'left',
    headingCaps: false,
    quoteItalic: true,
  },
  {
    id: 'word-2013',
    name: 'Word 2013',
    headingScale: 1,
    headingWeight: 400,
    titleAlign: 'left',
    headingCaps: false,
    quoteItalic: true,
  },
];

export interface SpacingSet {
  id: string;
  name: string;
  spaceAfterPt: number;
  lineSpacing: number;
  spaceBeforePt: number;
}

export const SPACING_SETS: SpacingSet[] = [
  { id: 'no-space', name: 'No Paragraph Space', spaceAfterPt: 0, lineSpacing: 1, spaceBeforePt: 0 },
  { id: 'compact', name: 'Compact', spaceAfterPt: 2, lineSpacing: 1, spaceBeforePt: 0 },
  { id: 'tight', name: 'Tight', spaceAfterPt: 4, lineSpacing: 1.05, spaceBeforePt: 0 },
  { id: 'open', name: 'Open', spaceAfterPt: 8, lineSpacing: 1.08, spaceBeforePt: 0 },
  { id: 'relaxed', name: 'Relaxed', spaceAfterPt: 12, lineSpacing: 1.25, spaceBeforePt: 2 },
  { id: 'double', name: 'Double', spaceAfterPt: 8, lineSpacing: 2, spaceBeforePt: 0 },
];

export const WATERMARK_GALLERY: Array<{ id: string; name: string; text: string }> = [
  { id: 'confidential', name: 'Confidential', text: 'CONFIDENTIAL' },
  { id: 'do-not-copy', name: 'Do Not Copy', text: 'DO NOT COPY' },
  { id: 'draft', name: 'Draft', text: 'DRAFT' },
  { id: 'urgent', name: 'Urgent', text: 'URGENT' },
  { id: 'asap', name: 'ASAP', text: 'ASAP' },
  { id: 'sample', name: 'Sample', text: 'SAMPLE' },
];

export const BORDER_ART = ['stars', 'diamonds', 'leaves', 'hearts', 'waves', 'checks'] as const;
export const BACKGROUND_PATTERNS = [
  'dots',
  'grid',
  'diagonal',
  'crosshatch',
  'checker',
  'waves',
] as const;
export const BACKGROUND_TEXTURES = ['paper', 'canvas', 'linen', 'stone', 'parchment'] as const;

export const DEFAULT_WATERMARK: DocumentWatermark = {
  kind: 'none',
  text: 'DRAFT',
  fontFamily: 'DejaVu Sans',
  sizePt: 72,
  colour: '#c0c0c0',
  opacity: 0.35,
  layout: 'diagonal',
  picture: '',
  scale: 0.6,
  washout: true,
};

export const DEFAULT_PAGE_BACKGROUND: DocumentPageBackground = {
  kind: 'none',
  colour: '#ffffff',
  colour2: '#dbeafe',
  angle: 135,
  pattern: 'dots',
  picture: '',
};

export const DEFAULT_PAGE_BORDER: DocumentPageBorder = {
  style: 'none',
  colour: '#2e74b5',
  widthPt: 1,
  art: 'stars',
  offsetPt: 24,
  applyTo: 'all',
};

export const DEFAULT_DOCUMENT_DESIGN: DocumentDesign = {
  themeId: 'office',
  themeName: 'Office',
  colours: DOCUMENT_THEMES[0].colours,
  fonts: DOCUMENT_THEMES[0].fonts,
  effects: 'subtle',
  styleSet: 'default',
  spacing: 'open',
  defaults: { fontFamily: 'DejaVu Serif', fontSizePt: 11, spaceAfterPt: 8, lineSpacing: 1.08 },
  watermark: DEFAULT_WATERMARK,
  pageBackground: DEFAULT_PAGE_BACKGROUND,
  pageBorder: DEFAULT_PAGE_BORDER,
  printBackground: true,
};

function recordOf(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function colourOf(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
    ? value.toLowerCase()
    : fallback;
}

function numberOf(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

function textOf(value: unknown, fallback: string, max = 200): string {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : fallback;
}

function pictureOf(value: unknown): string {
  return typeof value === 'string' &&
    /^data:image\/(png|jpeg|gif|webp|svg\+xml);/.test(value) &&
    value.length <= 2_000_000
    ? value
    : '';
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

export function normalizeThemeColours(value: unknown): ThemeColours {
  const raw = recordOf(value);
  const base = DEFAULT_DOCUMENT_DESIGN.colours;
  return {
    text: colourOf(raw.text, base.text),
    background: colourOf(raw.background, base.background),
    accent1: colourOf(raw.accent1, base.accent1),
    accent2: colourOf(raw.accent2, base.accent2),
    accent3: colourOf(raw.accent3, base.accent3),
    accent4: colourOf(raw.accent4, base.accent4),
    accent5: colourOf(raw.accent5, base.accent5),
    accent6: colourOf(raw.accent6, base.accent6),
    hyperlink: colourOf(raw.hyperlink, base.hyperlink),
    followedHyperlink: colourOf(raw.followedHyperlink, base.followedHyperlink),
  };
}

/** Junk-repair a persisted / wire design; absent input = stock. */
export function normalizeDocumentDesign(value: unknown): DocumentDesign {
  const raw = recordOf(value);
  const base = DEFAULT_DOCUMENT_DESIGN;
  const fonts = recordOf(raw.fonts);
  const defaults = recordOf(raw.defaults);
  const watermark = recordOf(raw.watermark);
  const background = recordOf(raw.pageBackground);
  const border = recordOf(raw.pageBorder);
  return {
    themeId: textOf(raw.themeId, base.themeId, 80),
    themeName: textOf(raw.themeName, base.themeName, 80),
    colours: normalizeThemeColours(raw.colours),
    fonts: {
      heading: textOf(fonts.heading, base.fonts.heading, 100),
      body: textOf(fonts.body, base.fonts.body, 100),
    },
    effects: oneOf(raw.effects, ['none', 'subtle', 'moderate', 'intense'] as const, base.effects),
    styleSet: STYLE_SETS.some((set) => set.id === raw.styleSet)
      ? (raw.styleSet as string)
      : base.styleSet,
    spacing: SPACING_SETS.some((set) => set.id === raw.spacing)
      ? (raw.spacing as string)
      : base.spacing,
    defaults: {
      fontFamily: textOf(defaults.fontFamily, base.defaults.fontFamily, 100),
      fontSizePt: numberOf(defaults.fontSizePt, base.defaults.fontSizePt, 6, 36),
      spaceAfterPt: numberOf(defaults.spaceAfterPt, base.defaults.spaceAfterPt, 0, 72),
      lineSpacing: numberOf(defaults.lineSpacing, base.defaults.lineSpacing, 0.5, 4),
    },
    watermark: {
      kind: oneOf(watermark.kind, ['none', 'text', 'picture'] as const, 'none'),
      text: textOf(watermark.text, DEFAULT_WATERMARK.text, 100),
      fontFamily: textOf(watermark.fontFamily, DEFAULT_WATERMARK.fontFamily, 100),
      sizePt: numberOf(watermark.sizePt, DEFAULT_WATERMARK.sizePt, 8, 288),
      colour: colourOf(watermark.colour, DEFAULT_WATERMARK.colour),
      opacity: numberOf(watermark.opacity, DEFAULT_WATERMARK.opacity, 0.05, 1),
      layout: oneOf(watermark.layout, ['diagonal', 'horizontal'] as const, 'diagonal'),
      picture: pictureOf(watermark.picture),
      scale: numberOf(watermark.scale, DEFAULT_WATERMARK.scale, 0.1, 1),
      washout: watermark.washout !== false,
    },
    pageBackground: {
      kind: oneOf(
        background.kind,
        ['none', 'fill', 'gradient', 'texture', 'pattern', 'picture'] as const,
        'none',
      ),
      colour: colourOf(background.colour, DEFAULT_PAGE_BACKGROUND.colour),
      colour2: colourOf(background.colour2, DEFAULT_PAGE_BACKGROUND.colour2),
      angle: numberOf(background.angle, DEFAULT_PAGE_BACKGROUND.angle, 0, 360),
      pattern: textOf(background.pattern, DEFAULT_PAGE_BACKGROUND.pattern, 40),
      picture: pictureOf(background.picture),
    },
    pageBorder: {
      style: oneOf(
        border.style,
        ['none', 'solid', 'double', 'dashed', 'dotted', 'art'] as const,
        'none',
      ),
      colour: colourOf(border.colour, DEFAULT_PAGE_BORDER.colour),
      widthPt: numberOf(border.widthPt, DEFAULT_PAGE_BORDER.widthPt, 0.25, 12),
      art: oneOf(border.art, BORDER_ART, 'stars'),
      offsetPt: numberOf(border.offsetPt, DEFAULT_PAGE_BORDER.offsetPt, 0, 144),
      applyTo: oneOf(border.applyTo, ['all', 'first', 'section'] as const, 'all'),
    },
    printBackground: raw.printBackground !== false,
  };
}

export function designFromTheme(theme: DocumentTheme, current: DocumentDesign): DocumentDesign {
  return {
    ...current,
    themeId: theme.id,
    themeName: theme.name,
    colours: { ...theme.colours },
    fonts: { ...theme.fonts },
    effects: theme.effects,
    defaults: { ...current.defaults, fontFamily: theme.fonts.body },
  };
}

export function applyColourSet(design: DocumentDesign, set: ColourSet): DocumentDesign {
  return { ...design, themeId: 'custom', colours: { ...set.colours } };
}

export function applyFontPair(design: DocumentDesign, pair: FontPair): DocumentDesign {
  return {
    ...design,
    themeId: 'custom',
    fonts: { heading: pair.heading, body: pair.body },
    defaults: { ...design.defaults, fontFamily: pair.body },
  };
}

export function applySpacingSet(design: DocumentDesign, set: SpacingSet): DocumentDesign {
  return {
    ...design,
    spacing: set.id,
    defaults: {
      ...design.defaults,
      spaceAfterPt: set.spaceAfterPt,
      lineSpacing: set.lineSpacing,
    },
  };
}

export function styleSetOf(design: DocumentDesign): StyleSet {
  return STYLE_SETS.find((set) => set.id === design.styleSet) ?? STYLE_SETS[0];
}

export function spacingSetOf(design: DocumentDesign): SpacingSet {
  return SPACING_SETS.find((set) => set.id === design.spacing) ?? SPACING_SETS[3];
}

/**
 * Style overrides realising the design: Normal carries the document
 * defaults, headings/title/quote take theme colours + heading font +
 * style-set scale, character styles take accent colours. Merged
 * under the user's own custom styles (user edits win).
 */
export function designStyleOverrides(design: DocumentDesign): DocumentStyle[] {
  const set = styleSetOf(design);
  const spacing = spacingSetOf(design);
  const byId = new Map(DOCUMENT_STYLES.map((style) => [style.id, style]));
  const override = (id: string, patch: Partial<DocumentStyle>): DocumentStyle => ({
    ...(byId.get(id) as DocumentStyle),
    ...patch,
    custom: true,
  });
  const heading = (id: string, sizePt: number, colour: string): DocumentStyle => {
    const base = byId.get(id) as DocumentStyle;
    return override(id, {
      paragraph: {
        ...base.paragraph,
        spaceAfterPt: Math.max(2, spacing.spaceAfterPt / 2),
      },
      character: {
        ...base.character,
        bold: set.headingWeight >= 700,
        allCaps: set.headingCaps && (id === 'heading-1' || id === 'heading-2'),
        color: colour,
        format: {
          ...base.character.format,
          fontFamily: design.fonts.heading,
          fontSizePt: Math.round(sizePt * set.headingScale * 2) / 2,
        },
      },
    });
  };
  return [
    override('normal', {
      paragraph: {
        lineSpacingMode: 'multiple',
        lineSpacingMultiple: design.defaults.lineSpacing,
        spaceAfterPt: design.defaults.spaceAfterPt,
        spaceBeforePt: spacing.spaceBeforePt,
      },
      character: {
        color: design.colours.text,
        format: {
          fontFamily: design.defaults.fontFamily,
          fontSizePt: design.defaults.fontSizePt,
        },
      },
    }),
    override('title', {
      textAlign: set.titleAlign,
      character: {
        color: design.colours.text,
        format: {
          fontFamily: design.fonts.heading,
          fontSizePt: Math.round(28 * set.headingScale),
        },
      },
    }),
    override('subtitle', {
      textAlign: set.titleAlign,
      character: {
        color: design.colours.accent3,
        format: { fontFamily: design.fonts.heading, fontSizePt: 16 },
      },
    }),
    heading('heading-1', 16, design.colours.accent1),
    heading('heading-2', 13, design.colours.accent1),
    heading('heading-3', 12, design.colours.accent5),
    heading('heading-4', 11, design.colours.accent1),
    heading('heading-5', 11, design.colours.accent1),
    heading('heading-6', 11, design.colours.accent3),
    override('quote', {
      character: {
        italic: set.quoteItalic,
        color: design.colours.accent3,
        format: { fontFamily: design.fonts.body, fontSizePt: 14 },
      },
    }),
    override('intense-quote', {
      paragraph: {
        spaceBeforePt: 10,
        spaceAfterPt: 10,
        indentLeftCm: 1.27,
        indentRightCm: 1.27,
        borderPreset: 'top',
        borderColor: design.colours.accent1,
        borderWidthPt: 1,
        borderStyle: 'solid',
      },
      character: {
        italic: set.quoteItalic,
        color: design.colours.accent1,
        format: { fontFamily: design.fonts.body, fontSizePt: 12 },
      },
    }),
    override('intense-emphasis', { character: { italic: true, color: design.colours.accent1 } }),
    override('intense-reference', {
      character: { bold: true, underline: true, color: design.colours.hyperlink },
    }),
  ];
}

/** CSS variables the editor page surface + galleries consume. */
export function designCssVariables(design: DocumentDesign): Record<string, string> {
  const effects = EFFECTS_SETS.find((set) => set.id === design.effects) ?? EFFECTS_SETS[1];
  return {
    '--doc-text': design.colours.text,
    '--doc-background': design.colours.background,
    '--doc-accent': design.colours.accent1,
    '--doc-accent2': design.colours.accent2,
    '--doc-accent3': design.colours.accent3,
    '--doc-hyperlink': design.colours.hyperlink,
    '--doc-heading-font': design.fonts.heading,
    '--doc-body-font': design.fonts.body,
    '--doc-heading-shadow': effects.headingShadow,
    '--doc-space-after': `${design.defaults.spaceAfterPt}pt`,
    '--doc-line-spacing': String(design.defaults.lineSpacing),
  };
}

/** CSS background value for the page surface ('' = stock paper). */
export function pageBackgroundCss(background: DocumentPageBackground): string {
  switch (background.kind) {
    case 'fill':
      return background.colour;
    case 'gradient':
      return `linear-gradient(${background.angle}deg, ${background.colour}, ${background.colour2})`;
    case 'pattern': {
      const c = background.colour2;
      const patterns: Record<string, string> = {
        dots: `radial-gradient(circle, ${c} 1.5px, transparent 1.6px) 0 0/18px 18px, ${background.colour}`,
        grid: `linear-gradient(${c} 1px, transparent 1px) 0 0/100% 24px, linear-gradient(90deg, ${c} 1px, transparent 1px) 0 0/24px 100%, ${background.colour}`,
        diagonal: `repeating-linear-gradient(45deg, ${c} 0 2px, transparent 2px 14px), ${background.colour}`,
        crosshatch: `repeating-linear-gradient(45deg, ${c} 0 1px, transparent 1px 10px), repeating-linear-gradient(-45deg, ${c} 0 1px, transparent 1px 10px), ${background.colour}`,
        checker: `repeating-conic-gradient(${c} 0% 25%, ${background.colour} 0% 50%) 0 0/32px 32px`,
        waves: `radial-gradient(circle at 50% 120%, transparent 60%, ${c} 61%, transparent 62%) 0 0/36px 18px, ${background.colour}`,
      };
      return patterns[background.pattern] ?? patterns.dots;
    }
    case 'texture': {
      const tints: Record<string, string> = {
        paper: '#faf7f0',
        canvas: '#f3efe6',
        linen: '#f6f1e7',
        stone: '#eceae6',
        parchment: '#f7ecd2',
      };
      const tint = tints[background.pattern] ?? tints.paper;
      return `radial-gradient(circle, rgb(0 0 0 / 0.05) 1px, transparent 1.2px) 0 0/7px 7px, linear-gradient(${background.colour}, ${tint})`;
    }
    case 'picture':
      return background.picture
        ? `center/cover no-repeat url("${background.picture}")`
        : background.colour;
    default:
      return '';
  }
}

/** Border frame descriptor for the editor overlay. */
export function pageBorderCss(border: DocumentPageBorder): {
  border: string;
  outline: string;
  insetPt: number;
} | null {
  if (border.style === 'none') return null;
  if (border.style === 'art') {
    const glyphs: Record<string, string> = {
      stars: '★',
      diamonds: '◆',
      leaves: '❦',
      hearts: '♥',
      waves: '∿',
      checks: '✓',
    };
    void glyphs;
    return {
      border: `${Math.max(2, border.widthPt * 2)}pt dotted ${border.colour}`,
      outline: `1pt solid ${border.colour}`,
      insetPt: border.offsetPt,
    };
  }
  return {
    border: `${border.widthPt}pt ${border.style} ${border.colour}`,
    outline: 'none',
    insetPt: border.offsetPt,
  };
}

export function borderArtGlyph(art: string): string {
  const glyphs: Record<string, string> = {
    stars: '★',
    diamonds: '◆',
    leaves: '❦',
    hearts: '♥',
    waves: '∿',
    checks: '✓',
  };
  return glyphs[art] ?? '★';
}

// ---------------------------------------------------------------------------
// Saved themes (localStorage library) + template defaults
// ---------------------------------------------------------------------------

export const SAVED_THEMES_STORAGE_KEY = 'dockflow-document-themes';
export const DEFAULT_DESIGN_STORAGE_KEY = 'dockflow-document-default-design';

export interface SavedTheme {
  id: string;
  name: string;
  design: DocumentDesign;
}

export function normalizeSavedThemes(value: unknown): SavedTheme[] {
  if (!Array.isArray(value)) return [];
  const themes: SavedTheme[] = [];
  for (const entry of value.slice(0, 100)) {
    const raw = recordOf(entry);
    const name = textOf(raw.name, '', 80);
    if (!name) continue;
    themes.push({
      id: textOf(raw.id, `saved-${themes.length + 1}`, 80),
      name,
      design: normalizeDocumentDesign(raw.design),
    });
  }
  return themes;
}

export function saveThemeToLibrary(
  library: SavedTheme[],
  name: string,
  design: DocumentDesign,
): SavedTheme[] {
  const clean = name.trim().slice(0, 80) || design.themeName;
  const entry: SavedTheme = {
    id: `saved-${clean.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name: clean,
    design: { ...design, themeId: 'custom', themeName: clean },
  };
  return [...library.filter((theme) => theme.id !== entry.id), entry].slice(-100);
}

// ---------------------------------------------------------------------------
// .thmx — OOXML theme XML (zip container handled by the caller)
// ---------------------------------------------------------------------------

const THEME_COLOUR_SLOTS: Array<[keyof ThemeColours, string]> = [
  ['text', 'dk1'],
  ['background', 'lt1'],
  ['accent1', 'accent1'],
  ['accent2', 'accent2'],
  ['accent3', 'accent3'],
  ['accent4', 'accent4'],
  ['accent5', 'accent5'],
  ['accent6', 'accent6'],
  ['hyperlink', 'hlink'],
  ['followedHyperlink', 'folHlink'],
];

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function themeToThmxXml(design: DocumentDesign): string {
  const clr = THEME_COLOUR_SLOTS.map(
    ([key, slot]) =>
      `<a:${slot}><a:srgbClr val="${design.colours[key].slice(1).toUpperCase()}"/></a:${slot}>`,
  ).join('');
  // dk2/lt2 mirror text/background so Word readers get a full scheme.
  const extra = `<a:dk2><a:srgbClr val="${design.colours.text.slice(1).toUpperCase()}"/></a:dk2><a:lt2><a:srgbClr val="${design.colours.background.slice(1).toUpperCase()}"/></a:lt2>`;
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="${escapeXml(design.themeName)}">`,
    '<a:themeElements>',
    `<a:clrScheme name="${escapeXml(design.themeName)}">${clr}${extra}</a:clrScheme>`,
    `<a:fontScheme name="${escapeXml(design.themeName)}">`,
    `<a:majorFont><a:latin typeface="${escapeXml(design.fonts.heading)}"/></a:majorFont>`,
    `<a:minorFont><a:latin typeface="${escapeXml(design.fonts.body)}"/></a:minorFont>`,
    '</a:fontScheme>',
    `<a:fmtScheme name="${design.effects}"><a:fillStyleLst/><a:lnStyleLst/><a:effectStyleLst/><a:bgFillStyleLst/></a:fmtScheme>`,
    '</a:themeElements></a:theme>',
  ].join('');
}

/** Parse an OOXML theme document; null when it carries no scheme. */
export function parseThmxXml(xml: string): DocumentDesign | null {
  if (!/<[^>]*clrScheme[\s>]/.test(xml)) return null;
  const name = /<a:theme[^>]*\sname="([^"]*)"/.exec(xml)?.[1] ?? 'Custom theme';
  const slotColour = (slot: string): string | null => {
    const block = new RegExp(`<a:${slot}>([\\s\\S]*?)</a:${slot}>`).exec(xml)?.[1];
    if (!block) return null;
    const srgb = /srgbClr val="([0-9a-fA-F]{6})"/.exec(block)?.[1];
    if (srgb) return `#${srgb.toLowerCase()}`;
    const sys = /sysClr[^>]*lastClr="([0-9a-fA-F]{6})"/.exec(block)?.[1];
    return sys ? `#${sys.toLowerCase()}` : null;
  };
  const coloursRaw: Record<string, string> = {};
  for (const [key, slot] of THEME_COLOUR_SLOTS) {
    const value = slotColour(slot);
    if (value) coloursRaw[key] = value;
  }
  const major = /<a:majorFont>[\s\S]*?<a:latin typeface="([^"]*)"/.exec(xml)?.[1];
  const minor = /<a:minorFont>[\s\S]*?<a:latin typeface="([^"]*)"/.exec(xml)?.[1];
  const effects = /<a:fmtScheme name="(none|subtle|moderate|intense)"/.exec(xml)?.[1];
  return normalizeDocumentDesign({
    ...DEFAULT_DOCUMENT_DESIGN,
    themeId: 'custom',
    themeName: name,
    colours: coloursRaw,
    fonts: {
      heading: major || DEFAULT_DOCUMENT_DESIGN.fonts.heading,
      body: minor || DEFAULT_DOCUMENT_DESIGN.fonts.body,
    },
    effects: effects ?? 'subtle',
    defaults: {
      ...DEFAULT_DOCUMENT_DESIGN.defaults,
      fontFamily: minor || DEFAULT_DOCUMENT_DESIGN.defaults.fontFamily,
    },
  });
}

// ---------------------------------------------------------------------------
// Typst preamble clauses
// ---------------------------------------------------------------------------

function rgb(colour: string): string {
  return `rgb("${colour}")`;
}

/**
 * Typst lines realising the design in export: text/heading/link
 * colours and fonts, paragraph spacing, and — when printBackground
 * is on — page fill, watermark and border as page background
 * content. `escapeText` escapes watermark text for Typst markup.
 */
export function designTypst(
  design: DocumentDesign,
  escapeText: (text: string) => string,
): string[] {
  const lines: string[] = [
    `#set text(fill: ${rgb(design.colours.text)})`,
    `#show heading: set text(font: "${design.fonts.heading.replace(/"/g, '')}", fill: ${rgb(design.colours.accent1)})`,
    `#show link: set text(fill: ${rgb(design.colours.hyperlink)})`,
    `#set par(leading: ${Math.max(0.3, design.defaults.lineSpacing * 0.65).toFixed(2)}em, spacing: ${design.defaults.spaceAfterPt}pt)`,
  ];
  if (!design.printBackground) return lines;
  const background = design.pageBackground;
  const backgroundContent: string[] = [];
  if (background.kind === 'gradient') {
    backgroundContent.push(
      `#rect(width: 100%, height: 100%, fill: gradient.linear(${rgb(background.colour)}, ${rgb(background.colour2)}, angle: ${background.angle}deg))`,
    );
  } else if (background.kind === 'picture' && background.picture.startsWith('data:image/')) {
    // Picture backgrounds export as the fill colour; the image bytes
    // stay in the document state (Typst needs a file, not a data URL).
    backgroundContent.push(`#rect(width: 100%, height: 100%, fill: ${rgb(background.colour)})`);
  } else if (background.kind !== 'none') {
    backgroundContent.push(`#rect(width: 100%, height: 100%, fill: ${rgb(background.colour)})`);
  }
  const watermark = design.watermark;
  if (watermark.kind === 'text' && watermark.text.trim()) {
    const rotate = watermark.layout === 'diagonal' ? 'rotate(-45deg)' : 'rotate(0deg)';
    backgroundContent.push(
      `#align(center + horizon, ${rotate}[#text(font: "${watermark.fontFamily.replace(/"/g, '')}", size: ${watermark.sizePt}pt, fill: ${rgb(watermark.colour)}.transparentize(${Math.round((1 - watermark.opacity) * 100)}%))[${escapeText(watermark.text)}]])`,
    );
  }
  const border = design.pageBorder;
  if (border.style !== 'none') {
    const dash =
      border.style === 'dashed'
        ? ', dash: "dashed"'
        : border.style === 'dotted' || border.style === 'art'
          ? ', dash: "dotted"'
          : '';
    const frame = (offset: number) =>
      `place(dx: ${offset}pt, dy: ${offset}pt, rect(width: 100% - ${offset * 2}pt, height: 100% - ${offset * 2}pt, stroke: (paint: ${rgb(border.colour)}, thickness: ${border.widthPt}pt${dash})))`;
    const frames = [frame(border.offsetPt)];
    if (border.style === 'double') frames.push(frame(border.offsetPt + 4));
    // First-page-only borders gate on the physical page counter;
    // section borders apply to the (single) section, i.e. all pages.
    backgroundContent.push(
      border.applyTo === 'first'
        ? `#context if counter(page).get().first() == 1 { ${frames.join('; ')} }`
        : `#${frames.join('; #')}`,
    );
  }
  if (backgroundContent.length) {
    // The background content block is code mode: no leading #.
    const code = backgroundContent.map((piece) => piece.replace(/^#/, '')).join('; ');
    lines.push(`#set page(background: { ${code} })`);
  }
  return lines;
}
