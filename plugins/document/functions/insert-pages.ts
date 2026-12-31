export type CoverTemplateId = 'classic' | 'modern' | 'minimal' | 'report' | 'proposal' | 'academic';

export type CoverField = 'title' | 'subtitle' | 'author' | 'date' | 'company' | 'rule' | 'spacer';

export interface CoverProperties {
  title: string;
  subtitle: string;
  author: string;
  date: string;
  company: string;
}

export interface CoverTemplate {
  id: CoverTemplateId;
  /** Accent colour for the rule / title treatment. */
  accent: string;
  align: 'left' | 'center';
  titleSizePt: number;
  subtitleSizePt: number;
  /** Vertical space before the title block, pt. */
  topSpacePt: number;
  /** Where the accent rule sits relative to the title. */
  rule: 'above-title' | 'below-title' | 'below-subtitle' | 'none';
  /** Field order under the title block. */
  metaOrder: Array<'author' | 'date' | 'company'>;
  uppercaseTitle: boolean;
}

/** The cover gallery. Adding a design is a data entry here. */
export const COVER_TEMPLATES: CoverTemplate[] = [
  {
    id: 'classic',
    accent: '#1f3864',
    align: 'center',
    titleSizePt: 36,
    subtitleSizePt: 16,
    topSpacePt: 144,
    rule: 'below-subtitle',
    metaOrder: ['author', 'company', 'date'],
    uppercaseTitle: false,
  },
  {
    id: 'modern',
    accent: '#0f766e',
    align: 'left',
    titleSizePt: 40,
    subtitleSizePt: 16,
    topSpacePt: 96,
    rule: 'above-title',
    metaOrder: ['author', 'date', 'company'],
    uppercaseTitle: false,
  },
  {
    id: 'minimal',
    accent: '#525252',
    align: 'left',
    titleSizePt: 28,
    subtitleSizePt: 13,
    topSpacePt: 72,
    rule: 'none',
    metaOrder: ['author', 'date'],
    uppercaseTitle: false,
  },
  {
    id: 'report',
    accent: '#7c2d12',
    align: 'left',
    titleSizePt: 32,
    subtitleSizePt: 15,
    topSpacePt: 120,
    rule: 'below-title',
    metaOrder: ['company', 'author', 'date'],
    uppercaseTitle: true,
  },
  {
    id: 'proposal',
    accent: '#6d28d9',
    align: 'center',
    titleSizePt: 34,
    subtitleSizePt: 15,
    topSpacePt: 132,
    rule: 'below-subtitle',
    metaOrder: ['company', 'author', 'date'],
    uppercaseTitle: false,
  },
  {
    id: 'academic',
    accent: '#111827',
    align: 'center',
    titleSizePt: 24,
    subtitleSizePt: 14,
    topSpacePt: 108,
    rule: 'none',
    metaOrder: ['author', 'company', 'date'],
    uppercaseTitle: false,
  },
];

export const MAX_FIELD_LENGTH = 300;

/** Structural Tiptap JSON block (subset this engine reads/writes). */
export interface CoverBlock {
  type: string;
  attrs?: Record<string, unknown>;
  content?: Array<{
    type: string;
    text?: string | undefined;
    marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
  }>;
}
