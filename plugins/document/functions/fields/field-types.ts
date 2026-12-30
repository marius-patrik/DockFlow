export type FieldCategory =
  | 'date-time'
  | 'document-information'
  | 'document-automation'
  | 'equations'
  | 'index-tables'
  | 'links-references'
  | 'mail-merge'
  | 'numbering'
  | 'user-information';

export type FieldStatus = 'supported' | 'partial' | 'status-only';

export interface FieldCatalogueEntry {
  name: string;
  category: FieldCategory;
  description: string;
  switches: string[];
  status: FieldStatus;
  note?: string;
}

export const FIELD_CATEGORIES: FieldCategory[] = [
  'date-time',
  'document-information',
  'document-automation',
  'equations',
  'index-tables',
  'links-references',
  'mail-merge',
  'numbering',
  'user-information',
];

export interface DocumentField {
  instruction: string;
  result: string;
  locked: boolean;
}

export interface FieldBookmark {
  text: string;
  page?: number;
  paragraphNumber?: string;
}

export interface FieldContext {
  now?: string;
  properties?: Record<string, string | number | undefined>;
  customProperties?: Record<string, string | number | undefined>;
  user?: { name?: string; initials?: string; address?: string };
  counts?: { words?: number; chars?: number; pages?: number; sectionPages?: number };
  page?: number;
  section?: number;
  bookmarks?: Record<string, FieldBookmark>;
  variables?: Record<string, string>;
  mergeRecord?: Record<string, string>;
  mergeRecordNumber?: number;
  mergeSequence?: number;
  answers?: Record<string, string>;
  autoText?: Record<string, string>;
  styleRefs?: Record<string, string>;
  notes?: Record<string, number>;
  generated?: Record<string, string>;
  tableValues?: { above?: number[]; below?: number[]; left?: number[]; right?: number[] };
  /** Mutated during evaluation so SEQ/LISTNUM advance in document order. */
  seqCounters?: Record<string, number>;
}

export interface ParsedField {
  name: string;
  args: string[];
  switches: Record<string, string | true>;
  raw: string;
}

export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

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

export const CARD_WORDS = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
  'twenty',
];
