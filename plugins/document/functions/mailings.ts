export type MergeKind = 'letters' | 'email' | 'envelopes' | 'labels' | 'directory' | 'normal';

export const MERGE_KINDS: MergeKind[] = [
  'letters',
  'email',
  'envelopes',
  'labels',
  'directory',
  'normal',
];

export const WIZARD_STEPS = [
  'document-type',
  'starting-document',
  'recipients',
  'write-letter',
  'preview',
  'finish',
] as const;

export interface RecipientTable {
  fields: string[];
  records: Record<string, string>[];
  included: boolean[];
}

export const CANONICAL_FIELDS = [
  'Title',
  'FirstName',
  'LastName',
  'Company',
  'Address1',
  'Address2',
  'City',
  'State',
  'PostalCode',
  'Country',
  'Email',
] as const;

export type FilterOperator = 'equals' | 'not-equals' | 'contains' | 'blank' | 'not-blank';

export interface RecipientFilter {
  field: string;
  operator: FilterOperator;
  value: string;
}

export interface RecipientIssue {
  index: number;
  problems: string[];
}

export interface MergeResult {
  documents: { index: number; text: string }[];
  skipped: number[];
  issues: RecipientIssue[];
}

export interface EnvelopeSize {
  id: string;
  label: string;
  widthMm: number;
  heightMm: number;
}

export const ENVELOPES: EnvelopeSize[] = [
  { id: 'dl', label: 'DL', widthMm: 220, heightMm: 110 },
  { id: 'c6', label: 'C6', widthMm: 162, heightMm: 114 },
  { id: 'c5', label: 'C5', widthMm: 229, heightMm: 162 },
  { id: 'c4', label: 'C4', widthMm: 324, heightMm: 229 },
  { id: '10', label: 'Size 10', widthMm: 241, heightMm: 105 },
  { id: 'monarch', label: 'Monarch', widthMm: 191, heightMm: 98 },
];

export interface LabelSize {
  id: string;
  vendor: string;
  product: string;
  widthMm: number;
  heightMm: number;
  columns: number;
  rows: number;
}

export { addressBlock } from './address-block';
export { findDuplicates } from './find-duplicates';
export { greetingLine } from './greeting-line';
export { labelSheet } from './label-sheet';
export { matchFields } from './match-fields';
export { normalizeRecipientTable } from './normalize-recipient-table';
export { renderMerge } from './render-merge';
export { runMerge } from './run-merge';
export { validateRecipients } from './validate-recipients';

export const LABELS: LabelSize[] = [
  {
    id: 'avery-l7160',
    vendor: 'Avery',
    product: 'L7160',
    widthMm: 63.5,
    heightMm: 38.1,
    columns: 3,
    rows: 7,
  },
  {
    id: 'avery-l7163',
    vendor: 'Avery',
    product: 'L7163',
    widthMm: 99.1,
    heightMm: 38.1,
    columns: 2,
    rows: 7,
  },
  {
    id: 'avery-5160',
    vendor: 'Avery',
    product: '5160',
    widthMm: 66.7,
    heightMm: 25.4,
    columns: 3,
    rows: 10,
  },
  {
    id: 'avery-5163',
    vendor: 'Avery',
    product: '5163',
    widthMm: 101.6,
    heightMm: 50.8,
    columns: 2,
    rows: 5,
  },
];

export { mailingsCatalogue } from './mailings-catalogue';
export { parseRecipientText } from './parse-recipient-text';
