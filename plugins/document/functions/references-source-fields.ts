import { normalizeSource, SOURCE_TYPES, type SourceRecord, type SourceType } from './references';

/**
 * References §7 "Add new source": full per-type field sets (Word Create
 * Source dialog). Pure engine: the field catalogue per source type,
 * junk-tolerant normalisation of the extended fields, and validation
 * (required fields, year/URL/date/page-range shapes, ISBN/ISSN
 * checksums, DOI shape). Core fields stay on `SourceRecord`; the
 * per-type extras ride in `fields`, so old saves stay valid and
 * unknown keys are dropped at the boundary. Bar wiring is separate.
 */

export type SourceFieldKind = 'text' | 'year' | 'url' | 'date' | 'pages' | 'isbn' | 'issn' | 'doi';

export interface SourceFieldDef {
  key: string;
  /** Core fields live on SourceRecord; extras live in `fields`. */
  core: boolean;
  required: boolean;
  kind: SourceFieldKind;
  maxLength: number;
}

const core = (
  key: string,
  required = false,
  kind: SourceFieldKind = 'text',
  maxLength = 1000,
): SourceFieldDef => ({ key, core: true, required, kind, maxLength });
const extra = (
  key: string,
  required = false,
  kind: SourceFieldKind = 'text',
  maxLength = 500,
): SourceFieldDef => ({ key, core: false, required, kind, maxLength });

const AUTHORS = core('authors', true);
const TITLE = core('title', true);
const YEAR = core('year', true, 'year', 20);
const PUBLISHER = core('publisher');
const CITY = core('city', false, 'text', 200);
const PAGES = core('pages', false, 'pages', 100);
const URL_FIELD = core('url', false, 'url', 2000);
const ACCESSED = core('accessed', false, 'date', 100);

/** Word's Create Source field set per type, in dialog order. */
export const SOURCE_FIELD_SETS: Record<SourceType, readonly SourceFieldDef[]> = {
  book: [
    AUTHORS,
    TITLE,
    YEAR,
    CITY,
    PUBLISHER,
    extra('edition'),
    core('volume', false, 'text', 50),
    extra('numberOfVolumes', false, 'text', 50),
    extra('translator'),
    extra('editor'),
    extra('series'),
    extra('shortTitle'),
    extra('isbn', false, 'isbn', 30),
    extra('comments', false, 'text', 2000),
  ],
  journal: [
    AUTHORS,
    TITLE,
    core('journal', true),
    YEAR,
    PAGES,
    core('volume', false, 'text', 50),
    core('issue', false, 'text', 50),
    extra('month', false, 'text', 50),
    extra('day', false, 'text', 50),
    extra('issn', false, 'issn', 30),
    extra('doi', false, 'doi', 200),
    URL_FIELD,
    ACCESSED,
    extra('comments', false, 'text', 2000),
  ],
  website: [
    AUTHORS,
    TITLE,
    extra('siteName', true),
    YEAR,
    extra('month', false, 'text', 50),
    extra('day', false, 'text', 50),
    core('url', true, 'url', 2000),
    ACCESSED,
    extra('comments', false, 'text', 2000),
  ],
  report: [
    AUTHORS,
    TITLE,
    extra('institution', true),
    YEAR,
    CITY,
    PUBLISHER,
    extra('reportNumber', false, 'text', 100),
    extra('department'),
    URL_FIELD,
    ACCESSED,
    extra('comments', false, 'text', 2000),
  ],
  conference: [
    AUTHORS,
    TITLE,
    extra('conferenceName', true),
    YEAR,
    PAGES,
    CITY,
    PUBLISHER,
    extra('editor'),
    extra('conferenceLocation'),
    extra('isbn', false, 'isbn', 30),
    extra('doi', false, 'doi', 200),
    extra('comments', false, 'text', 2000),
  ],
  film: [
    extra('director', true),
    TITLE,
    YEAR,
    extra('studio'),
    extra('medium', false, 'text', 100),
    extra('duration', false, 'text', 50),
    CITY,
    extra('comments', false, 'text', 2000),
  ],
  other: [
    AUTHORS,
    TITLE,
    YEAR,
    PUBLISHER,
    CITY,
    URL_FIELD,
    ACCESSED,
    extra('comments', false, 'text', 2000),
  ],
};

export function normalizeSourceType(value: unknown): SourceType {
  return SOURCE_TYPES.includes(value as SourceType) ? (value as SourceType) : 'book';
}

/** Field definitions for a (possibly junk) source type, dialog order. */
export function sourceFieldsFor(type: unknown): readonly SourceFieldDef[] {
  return SOURCE_FIELD_SETS[normalizeSourceType(type)];
}

export interface ExtendedSourceRecord extends SourceRecord {
  /** Per-type extra fields, only keys in the type's field set. */
  fields: Record<string, string>;
}

/**
 * Keep only the type's extra fields, trimmed and capped; unknown keys
 * and empty values are dropped so persisted records stay minimal.
 */
export function normalizeSourceFields(type: unknown, value: unknown): Record<string, string> {
  const v = (value ?? {}) as Record<string, unknown>;
  const fields: Record<string, string> = {};
  for (const def of sourceFieldsFor(type)) {
    if (def.core) continue;
    const raw = v[def.key];
    if (typeof raw !== 'string') continue;
    const cleaned = raw.trim().slice(0, def.maxLength);
    if (cleaned) fields[def.key] = cleaned;
  }
  return fields;
}

/** Build a full source record from dialog values (core + extras). */
export function buildSourceRecord(value: unknown): ExtendedSourceRecord {
  const v = (value ?? {}) as Record<string, unknown>;
  const source = normalizeSource(v);
  // Extras may arrive nested under `fields` or flat from the dialog.
  const nested = (v.fields ?? {}) as Record<string, unknown>;
  return { ...source, fields: normalizeSourceFields(source.type, { ...v, ...nested }) };
}

export interface SourceValidation {
  /** Required field keys with no value, in dialog order. */
  missingRequired: string[];
  /** Present fields whose value fails its kind check. */
  invalid: Array<{ key: string; kind: SourceFieldKind }>;
  valid: boolean;
}

const YEAR_RE = /^(n\.d\.|\d{4})$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PAGES_RE = /^[\d]+(\s*[-–—]\s*[\d]+)?$/;
const DOI_RE = /^10\.\d{4,9}\/\S+$/;

/** ISBN-10 / ISBN-13 checksum (hyphens and spaces ignored). */
export function isValidIsbn(value: string): boolean {
  const digits = value.replace(/[\s-]/g, '').toUpperCase();
  if (/^\d{9}[\dX]$/.test(digits)) {
    let sum = 0;
    for (let i = 0; i < 10; i += 1) {
      sum += (digits[i] === 'X' ? 10 : Number(digits[i])) * (10 - i);
    }
    return sum % 11 === 0;
  }
  if (/^\d{13}$/.test(digits)) {
    let sum = 0;
    for (let i = 0; i < 13; i += 1) sum += Number(digits[i]) * (i % 2 === 0 ? 1 : 3);
    return sum % 10 === 0;
  }
  return false;
}

/** ISSN checksum (hyphens and spaces ignored). */
export function isValidIssn(value: string): boolean {
  const digits = value.replace(/[\s-]/g, '').toUpperCase();
  if (!/^\d{7}[\dX]$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 8; i += 1) {
    sum += (digits[i] === 'X' ? 10 : Number(digits[i])) * (8 - i);
  }
  return sum % 11 === 0;
}

function fieldValue(source: ExtendedSourceRecord, def: SourceFieldDef): string {
  if (!def.core) return source.fields[def.key] ?? '';
  const raw = (source as unknown as Record<string, unknown>)[def.key];
  return Array.isArray(raw) ? raw.join('; ') : typeof raw === 'string' ? raw : '';
}

function kindOk(kind: SourceFieldKind, value: string): boolean {
  switch (kind) {
    case 'year':
      return YEAR_RE.test(value);
    case 'url':
      return /^https?:\/\/\S+$/.test(value);
    case 'date':
      return DATE_RE.test(value) && !Number.isNaN(Date.parse(value));
    case 'pages':
      return PAGES_RE.test(value);
    case 'isbn':
      return isValidIsbn(value);
    case 'issn':
      return isValidIssn(value);
    case 'doi':
      return DOI_RE.test(value.replace(/^doi:\s*/i, ''));
    default:
      return true;
  }
}

/** Validate a built record against its type's field set. */
export function validateSource(source: ExtendedSourceRecord): SourceValidation {
  const missingRequired: string[] = [];
  const invalid: SourceValidation['invalid'] = [];
  for (const def of sourceFieldsFor(source.type)) {
    const value = fieldValue(source, def).trim();
    if (!value) {
      if (def.required && !source.placeholder) missingRequired.push(def.key);
      continue;
    }
    if (!kindOk(def.kind, value)) invalid.push({ key: def.key, kind: def.kind });
  }
  return { missingRequired, invalid, valid: missingRequired.length === 0 && invalid.length === 0 };
}

export interface SourceCompleteness {
  filled: number;
  total: number;
  requiredFilled: number;
  requiredTotal: number;
  /** 0–100, share of all fields in the set that carry a value. */
  percent: number;
}

export function sourceCompleteness(source: ExtendedSourceRecord): SourceCompleteness {
  const defs = sourceFieldsFor(source.type);
  let filled = 0;
  let requiredFilled = 0;
  let requiredTotal = 0;
  for (const def of defs) {
    const has = fieldValue(source, def).trim().length > 0;
    if (has) filled += 1;
    if (def.required) {
      requiredTotal += 1;
      if (has) requiredFilled += 1;
    }
  }
  return {
    filled,
    total: defs.length,
    requiredFilled,
    requiredTotal,
    percent: defs.length === 0 ? 100 : Math.round((filled / defs.length) * 100),
  };
}
