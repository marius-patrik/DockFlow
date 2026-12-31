export type A11ySeverity = 'error' | 'warning' | 'tip';

export interface A11yRule {
  id: string;
  severity: A11ySeverity;
  title: string;
  guidance: string;
}

export const A11Y_RULES: A11yRule[] = [
  {
    id: 'missing-alt-text',
    severity: 'error',
    title: 'Missing alt text',
    guidance:
      'Add a short description of the object, or mark it decorative if it carries no information.',
  },
  {
    id: 'alt-text-filename',
    severity: 'warning',
    title: 'Alt text looks like a file name',
    guidance: 'Describe what the object shows instead of naming the file it came from.',
  },
  {
    id: 'alt-text-long',
    severity: 'tip',
    title: 'Alt text is very long',
    guidance: 'Keep alt text under about 250 characters; move detail into the body text.',
  },
  {
    id: 'alt-text-redundant',
    severity: 'tip',
    title: 'Alt text repeats the object type',
    guidance: 'Screen readers announce the object type, so drop phrases like "image of".',
  },
  {
    id: 'missing-table-header',
    severity: 'error',
    title: 'Table has no header row',
    guidance: 'Designate the first row as a header row so columns are announced with each cell.',
  },
  {
    id: 'merged-cells',
    severity: 'warning',
    title: 'Merged or split table cells',
    guidance: 'Merged cells can confuse screen-reader table navigation; prefer a simple grid.',
  },
  {
    id: 'blank-table-row-column',
    severity: 'warning',
    title: 'Blank table row or column',
    guidance: 'Remove empty rows and columns used only for spacing; use paragraph spacing instead.',
  },
  {
    id: 'heading-order',
    severity: 'warning',
    title: 'Heading level skipped',
    guidance: 'Use heading levels in order (Heading 1, then 2, then 3) without skipping.',
  },
  {
    id: 'empty-heading',
    severity: 'warning',
    title: 'Empty heading',
    guidance: 'Give the heading text or change it back to body text.',
  },
  {
    id: 'no-headings',
    severity: 'tip',
    title: 'No headings',
    guidance: 'Headings let screen-reader users skim and jump through the document.',
  },
  {
    id: 'missing-title',
    severity: 'error',
    title: 'Missing document title',
    guidance: 'Set a document title; it is the first thing a screen reader announces.',
  },
  {
    id: 'missing-language',
    severity: 'warning',
    title: 'Missing or invalid document language',
    guidance: 'Set the document language so screen readers use the right pronunciation.',
  },
  {
    id: 'link-text',
    severity: 'warning',
    title: 'Link text is not descriptive',
    guidance: 'Make link text describe the destination instead of "click here" or a raw URL.',
  },
  {
    id: 'colour-contrast',
    severity: 'warning',
    title: 'Low colour contrast',
    guidance: 'Text needs a contrast ratio of at least 4.5:1 against its background.',
  },
  {
    id: 'repeated-blanks',
    severity: 'tip',
    title: 'Repeated blank characters',
    guidance: 'Replace runs of spaces, tabs or empty paragraphs with paragraph spacing or indents.',
  },
  {
    id: 'floating-object',
    severity: 'warning',
    title: 'Floating object',
    guidance: 'Floating objects may be read out of order; inline objects follow the text flow.',
  },
  {
    id: 'reading-order',
    severity: 'warning',
    title: 'Reading order may differ from visual order',
    guidance: 'Check the reading order list; anchored floating objects announce at their anchor.',
  },
  {
    id: 'missing-captions',
    severity: 'error',
    title: 'Embedded media has no captions',
    guidance: 'Add a caption track (WebVTT) so speech in the media is available as text.',
  },
];

export const RULE_BY_ID = new Map(A11Y_RULES.map((rule) => [rule.id, rule]));

export interface A11yMetadata {
  title: string;
  language: string;
  author: string;
}

export interface A11ySettings {
  checkOnSave: boolean;
  checkOnExport: boolean;
  highContrast: boolean;
  announcements: boolean;
}

export const A11Y_LANGUAGES = [
  { tag: 'en', label: 'English' },
  { tag: 'en-GB', label: 'English (UK)' },
  { tag: 'en-US', label: 'English (US)' },
  { tag: 'cs', label: 'Čeština' },
  { tag: 'sk', label: 'Slovenčina' },
  { tag: 'de', label: 'Deutsch' },
  { tag: 'fr', label: 'Français' },
  { tag: 'es', label: 'Español' },
  { tag: 'pl', label: 'Polski' },
  { tag: 'hu', label: 'Magyar' },
  { tag: 'uk', label: 'Українська' },
] as const;

export interface DocMark {
  type?: string;
  attrs?: Record<string, unknown>;
}

export interface DocNode {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  text?: string;
  marks?: DocMark[];
}

export interface WalkEntry {
  node: DocNode;
  path: number[];
  blockIndex: number;
}

export type AltTextKind =
  | 'picture'
  | 'shape'
  | 'textbox'
  | 'chart'
  | 'smartart'
  | 'drawing'
  | 'table'
  | 'equation'
  | 'video'
  | 'audio'
  | 'model3d';

export interface AltText {
  title: string;
  description: string;
  decorative: boolean;
}

export interface AltTextTarget {
  index: number;
  kind: AltTextKind;
  label: string;
  path: number[];
  blockIndex: number;
  alt: AltText;
  floating: boolean;
  context: {
    fileName: string;
    chartTitle: string;
    seriesNames: string[];
    shapeText: string;
    equationSource: string;
    caption: string;
  };
}

export const ALT_NODE_KINDS: Record<string, AltTextKind> = {
  image: 'picture',
  documentShape: 'shape',
  documentTextBox: 'textbox',
  documentChart: 'chart',
  documentSmartArt: 'smartart',
  documentDrawing: 'drawing',
  table: 'table',
  equation: 'equation',
  video: 'video',
  documentVideo: 'video',
  audio: 'audio',
  documentAudio: 'audio',
  documentModel3d: 'model3d',
  model3d: 'model3d',
};

export const MODEL_ATTR: Partial<Record<AltTextKind, string>> = {
  shape: 'shape',
  textbox: 'shape',
  chart: 'chart',
  smartart: 'smartArt',
  drawing: 'drawing',
};

export interface GeneratedAlt {
  description: string;
  confidence: 'high' | 'medium' | 'low';
  basis: string;
}

export interface HeadingEntry {
  blockIndex: number;
  level: number;
  text: string;
  children: HeadingEntry[];
}

export interface ReadingOrderEntry {
  blockIndex: number;
  kind: 'heading' | 'text' | 'object' | 'table' | 'list';
  label: string;
  floating: boolean;
}
