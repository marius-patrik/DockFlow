import { block } from './block';

export interface LinkedFlowResult {
  /** Text rendered in each box, keyed by box id. */
  segments: Record<string, string>;
  /** Text that fits nowhere in the chain (never dropped silently). */
  overflow: string;
  capacities: Record<string, number>;
}

export const BUILDING_BLOCK_CATEGORIES = [
  'autotext',
  'document-property',
  'field',
  'header',
  'footer',
  'cover',
  'table',
  'text-box',
] as const;

export type BuildingBlockCategory = (typeof BUILDING_BLOCK_CATEGORIES)[number];

export interface BuildingBlock {
  id: string;
  name: string;
  category: BuildingBlockCategory;
  description: string;
  /** Literal text, or a property/field key for those categories. */
  content: string;
  builtIn: boolean;
}

export const DOCUMENT_PROPERTIES = [
  'title',
  'author',
  'subject',
  'keywords',
  'category',
  'comments',
  'company',
  'manager',
] as const;

export const FIELD_TYPES = [
  'page',
  'numpages',
  'date',
  'time',
  'filename',
  'author',
  'title',
  'subject',
  'keywords',
  'comments',
] as const;

export const BUILDING_BLOCKS: BuildingBlock[] = [
  block('autotext-address', 'Address', 'autotext', 'Street 1\nCity, ZIP'),
  block('autotext-closing', 'Closing', 'autotext', 'Kind regards,'),
  block('autotext-disclaimer', 'Disclaimer', 'autotext', 'This document is confidential.'),
  block('autotext-attention', 'Attention line', 'autotext', 'Attention: '),
  ...DOCUMENT_PROPERTIES.map((property) =>
    block(`property-${property}`, property, 'document-property', property),
  ),
  ...FIELD_TYPES.map((field) => block(`field-${field}`, field, 'field', field)),
  block('header-title-date', 'Title and date', 'header', '{title}\t{date}'),
  block('footer-page-x-of-y', 'Page X of Y', 'footer', 'Page {page} of {pages}'),
  block('cover-title', 'Cover title', 'cover', 'Document title\nSubtitle'),
  block('table-simple', 'Simple table', 'table', 'Column 1\tColumn 2\nValue\tValue'),
  block('textbox-sidebar', 'Sidebar text box', 'text-box', 'Sidebar'),
];

export interface BuildingBlockContext {
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string;
  category?: string;
  comments?: string;
  company?: string;
  manager?: string;
  filename?: string;
  page?: number;
  totalPages?: number;
  date?: string;
  locale?: string;
}

export const DATE_TIME_FORMATS = [
  { id: 'date-long', label: '27 December 2026', options: { dateStyle: 'long' } },
  { id: 'date-full', label: 'Sunday, 27 December 2026', options: { dateStyle: 'full' } },
  { id: 'date-medium', label: '27 Dec 2026', options: { dateStyle: 'medium' } },
  { id: 'date-short', label: '27/12/2026', options: { dateStyle: 'short' } },
  { id: 'date-iso', label: '2026-12-27', options: null },
  { id: 'time', label: '14:30', options: { hour: '2-digit', minute: '2-digit' } },
  {
    id: 'time-seconds',
    label: '14:30:05',
    options: { hour: '2-digit', minute: '2-digit', second: '2-digit' },
  },
  {
    id: 'date-time',
    label: '27 December 2026 14:30',
    options: { dateStyle: 'long', hour: '2-digit', minute: '2-digit' },
  },
] as const;

export const OBJECT_TYPES = [
  { id: 'document', label: 'Document' },
  { id: 'spreadsheet', label: 'Spreadsheet' },
  { id: 'chart', label: 'Chart' },
  { id: 'presentation', label: 'Presentation' },
  { id: 'image', label: 'Image' },
  { id: 'package', label: 'Package' },
] as const;

export const HORIZONTAL_LINE_STYLES = [
  { id: 'solid', label: 'Solid', colour: '#404040', widthPt: 1 },
  { id: 'double', label: 'Double', colour: '#404040', widthPt: 2.25 },
  { id: 'dashed', label: 'Dashed', colour: '#808080', widthPt: 1 },
  { id: 'dotted', label: 'Dotted', colour: '#808080', widthPt: 1 },
  { id: 'accent', label: 'Accent', colour: '#2f5597', widthPt: 2.25 },
] as const;

export const DROP_CAP_MODES = ['dropped', 'in-margin'] as const;

export type DropCapMode = (typeof DROP_CAP_MODES)[number];

export interface DropCap {
  mode: DropCapMode | null;
  lines: number;
  distanceCm: number;
  fontFamily: string;
}
