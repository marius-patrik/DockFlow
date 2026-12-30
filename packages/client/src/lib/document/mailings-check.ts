/**
 * Document §8 Mailings: find-recipient-in-preview navigation and the
 * auto-check-for-errors simulated merge (Word's Check for Errors).
 * Pure: given the main-document template and the recipient table it
 * reports, in deterministic order, every problem a real merge would hit
 * — merge fields with no matching data-source field, empty values for
 * referenced fields, recipient validation problems and duplicate
 * recipients — alongside the simulated merge outcome, without
 * producing documents.
 */
import { type RecipientTable, runMerge, validateRecipients } from './mailings';

const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

/** Tokens the merge renderer resolves itself, never data-source fields. */
const BUILTIN_FIELDS = new Set(['addressblock', 'greetingline', 'mergerecord']);

/**
 * Merge fields referenced by a template, in first-use order:
 * «Field» and {{Field}} placeholders, plus the field named by an
 * {{#if Field=value}} / {{SkipIf Field=value}} rule. Built-in
 * AddressBlock/GreetingLine/MergeRecord placeholders are excluded.
 */
export function templateMergeFields(template: string): string[] {
  const fields: string[] = [];
  const seen = new Set<string>();
  const add = (raw: string) => {
    const field = raw.trim();
    const key = fold(field);
    if (!field || BUILTIN_FIELDS.has(key) || seen.has(key)) return;
    seen.add(key);
    fields.push(field);
  };
  for (const match of template.matchAll(/\{\{(?:#if|SkipIf)\s+([^}=]+)=[^}]*\}\}/g)) {
    add(match[1] as string);
  }
  for (const match of template.matchAll(/«([^»]+)»|\{\{([^}]+)\}\}/g)) {
    const token = (match[1] ?? match[2] ?? '').trim();
    if (/^(#if|SkipIf|\/if|else)\b/.test(token)) continue;
    add(token);
  }
  return fields;
}

export interface MergeCheckIssue {
  /** Recipient index, or null for a document-level problem. */
  index: number | null;
  code:
    | 'no-recipients'
    | 'none-included'
    | 'unknown-field'
    | 'empty-field'
    | 'duplicate-recipient'
    | 'missing-name'
    | 'missing-address'
    | 'invalid-email';
  field?: string;
  /** For duplicate-recipient: the earlier record this one repeats. */
  duplicateOf?: number;
}

export interface MergeCheckReport {
  ok: boolean;
  /** Fields the template references, first-use order. */
  fields: string[];
  /** Referenced fields with no matching data-source field. */
  unknownFields: string[];
  issues: MergeCheckIssue[];
  /** Simulated merge outcome over the included recipients. */
  simulated: { documents: number; skipped: number; included: number };
}

/**
 * Auto-check for errors: simulate the merge and collect the full error
 * report. Document-level issues come first, then per-recipient issues
 * in record order. Only included recipients are checked, matching what
 * Finish & Merge would produce.
 */
export function checkMergeErrors(template: string, table: RecipientTable): MergeCheckReport {
  const fields = templateMergeFields(template);
  const byFold = new Map(table.fields.map((field) => [fold(field), field]));
  const unknownFields = fields.filter((field) => !byFold.has(fold(field)));
  const issues: MergeCheckIssue[] = [];
  const included = table.records.filter((_, i) => table.included[i]).length;

  if (table.records.length === 0) issues.push({ index: null, code: 'no-recipients' });
  else if (included === 0) issues.push({ index: null, code: 'none-included' });
  for (const field of unknownFields) {
    issues.push({ index: null, code: 'unknown-field', field });
  }

  const knownFields = fields
    .map((field) => byFold.get(fold(field)))
    .filter((field): field is string => field !== undefined);
  const validation = new Map(validateRecipients(table).map((issue) => [issue.index, issue]));
  const seenRecords = new Map<string, number>();
  table.records.forEach((record, index) => {
    if (!table.included[index]) return;
    for (const field of knownFields) {
      if (!(record[field] ?? '').trim()) {
        issues.push({ index, code: 'empty-field', field });
      }
    }
    for (const problem of validation.get(index)?.problems ?? []) {
      issues.push({ index, code: problem as MergeCheckIssue['code'] });
    }
    const key = table.fields.map((field) => fold(record[field] ?? '')).join('|');
    const first = seenRecords.get(key);
    if (first === undefined) seenRecords.set(key, index);
    else issues.push({ index, code: 'duplicate-recipient', duplicateOf: first });
  });

  const simulated = runMerge(template, table);
  return {
    ok: issues.length === 0,
    fields,
    unknownFields,
    issues,
    simulated: {
      documents: simulated.documents.length,
      skipped: simulated.skipped.length,
      included,
    },
  };
}

export interface PreviewFindResult {
  /** Every record index matching the query, in record order. */
  matches: number[];
  /** The match to preview next, wrapping around; null when no match. */
  index: number | null;
}

/**
 * Find recipient in preview: folded (case/diacritic-insensitive)
 * substring search across every field, then step from the record
 * currently previewed to the next (or previous) match, wrapping at
 * the ends. An empty query matches every record.
 */
export function findRecipientInPreview(
  table: RecipientTable,
  query: string,
  options: { from?: number; direction?: 'next' | 'previous' } = {},
): PreviewFindResult {
  const needle = fold(query);
  const matches = table.records
    .map((record, i) => ({ record, i }))
    .filter(
      ({ record }) =>
        !needle || table.fields.some((field) => fold(record[field] ?? '').includes(needle)),
    )
    .map(({ i }) => i);
  if (matches.length === 0) return { matches, index: null };
  const from = options.from ?? -1;
  if (options.direction === 'previous') {
    const before = matches.filter((i) => i < from);
    return { matches, index: before[before.length - 1] ?? (matches[matches.length - 1] as number) };
  }
  return { matches, index: matches.find((i) => i > from) ?? (matches[0] as number) };
}
