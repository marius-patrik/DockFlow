import type {
  DocumentDesign,
  DocumentPageBackground,
  DocumentPageBorder,
  DocumentWatermark,
  ThemeColours,
  ThemeEffects,
<<<<<<<< HEAD:plugins/document/functions/design/design-catalogue.ts
} from '../../document-types';
import { colours } from './colours';
========
} from '@dockflow/lib/document-types';
>>>>>>>> origin/agent/strangler-database:plugins/document/functions/design/part-01.ts

export interface DocumentTheme {
  id: string;
  name: string;
  colours: ThemeColours;
  fonts: { heading: string; body: string };
  effects: ThemeEffects;
}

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
  colours: DOCUMENT_THEMES[0]!.colours,
  fonts: DOCUMENT_THEMES[0]!.fonts,
  effects: 'subtle',
  styleSet: 'default',
  spacing: 'open',
  defaults: { fontFamily: 'DejaVu Serif', fontSizePt: 11, spaceAfterPt: 8, lineSpacing: 1.08 },
  watermark: DEFAULT_WATERMARK,
  pageBackground: DEFAULT_PAGE_BACKGROUND,
  pageBorder: DEFAULT_PAGE_BORDER,
  printBackground: true,
};
