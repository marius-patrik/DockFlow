/**
 * Document §8 Mailings auto-check + preview find engine.
 * Pure functions over the RecipientTable in `mailings.ts`: simulate a
 * merge before finishing it (Word's "Auto check for errors") and find
 * a recipient inside the merged preview. The simulation reports
 * template fields the data source does not have, blank values for
 * fields the template uses, and the recipient validation problems
 * from `validateRecipients`; excluded and SkipIf-skipped records are
 * counted, never flagged. Panel wiring remains separate checklist
 * work.
 */
import {
  normalizeRecipientTable,
  type RecipientTable,
  runMerge,
  validateRecipients,
} from './mailings';

const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const PSEUDO_FIELDS = new Set(['addressblock', 'greetingline', 'mergerecord']);

/**
 * Merge fields a template references, in first-use order: «Field»,
 * {{Field}}, and the field of {{#if Field=value}} / {{SkipIf
 * Field=value}} rules. AddressBlock, GreetingLine and MergeRecord
 * are composed by the merge itself, not data-source fields.
 */
export function mergeTemplateFields(template: string): string[] {
  const text = typeof template === 'string' ? template : '';
  const fields: string[] = [];
  const seen = new Set<string>();
  const add = (raw: string) => {
    const field = raw.trim();
    if (!field || PSEUDO_FIELDS.has(fold(field)) || seen.has(fold(field))) return;
    seen.add(fold(field));
    fields.push(field);
  };
  for (const match of text.matchAll(
    /\{\{(?:#if|SkipIf)\s+([^}=]+)=[^}]*\}\}|«([^»]+)»|\{\{([^}]+)\}\}/g,
  )) {
    const field = ((match[1] ?? match[2] ?? match[3]) as string).trim();
    if (field.startsWith('#') || field.startsWith('/') || field === 'else') continue;
    add(field);
  }
  return fields;
}

export interface MergeCheckIssue {
  index: number;
  problems: string[];
}

export interface MergeCheckReport {
  /** True when the simulated merge has no unknown fields or issues. */
  ok: boolean;
  /** Included records simulated (documents + skipped). */
  checked: number;
  documents: { index: number; text: string }[];
  skipped: number[];
  /** Template fields with no matching data-source field, as written. */
  unknownFields: string[];
  issues: MergeCheckIssue[];
}

/** Simulate the merge and report every error Word would surface. */
export function checkMerge(template: string, table: RecipientTable): MergeCheckReport {
  const normalized = normalizeRecipientTable(table);
  const text = typeof template === 'string' ? template : '';
  const sourceByFold = new Map(normalized.fields.map((field) => [fold(field), field]));
  const templateFields = mergeTemplateFields(text);
  const unknownFields = templateFields.filter((field) => !sourceByFold.has(fold(field)));
  const usedSourceFields = templateFields
    .map((field) => sourceByFold.get(fold(field)))
    .filter((field): field is string => field !== undefined);

  const merged = runMerge(text, normalized);
  const skipped = new Set(merged.skipped);
  const problemsByIndex = new Map<number, string[]>();
  const addProblem = (index: number, problem: string) => {
    const problems = problemsByIndex.get(index) ?? [];
    if (!problems.includes(problem)) problems.push(problem);
    problemsByIndex.set(index, problems);
  };
  for (const issue of validateRecipients(normalized))
    if (!skipped.has(issue.index))
      for (const problem of issue.problems) addProblem(issue.index, problem);
  normalized.records.forEach((record, index) => {
    if (!normalized.included[index] || skipped.has(index)) return;
    for (const field of usedSourceFields)
      if (!(record[field] ?? '').trim()) addProblem(index, `empty-field:${field}`);
  });

  const issues = [...problemsByIndex.entries()]
    .sort(([a], [b]) => a - b)
    .map(([index, problems]) => ({ index, problems }));
  return {
    ok: unknownFields.length === 0 && issues.length === 0,
    checked: normalized.included.filter(Boolean).length,
    documents: merged.documents,
    skipped: merged.skipped,
    unknownFields,
    issues,
  };
}

export interface PreviewHit {
  /** Position in the preview documents array. */
  position: number;
  /** Recipient record index that produced the document. */
  index: number;
}

/**
 * Find recipient in preview: folded substring search over the merged
 * documents, starting after `startAfter` and wrapping once. An empty
 * query or no match returns null.
 */
export function findInPreview(
  documents: readonly { index: number; text: string }[],
  query: string,
  startAfter = -1,
): PreviewHit | null {
  const needle = fold(typeof query === 'string' ? query : '');
  if (!needle || !Array.isArray(documents) || documents.length === 0) return null;
  const start = Number.isFinite(startAfter) ? Math.floor(startAfter) : -1;
  for (let step = 1; step <= documents.length; step++) {
    const position = (((start + step) % documents.length) + documents.length) % documents.length;
    const document = documents[position];
    if (document && fold(document.text ?? '').includes(needle))
      return { position, index: document.index };
  }
  return null;
}

/** Server-facing name for the auto-check simulation. */
export const checkMergeErrors = checkMerge;

/**
 * Find the next/previous recipient whose field values match the
 * query (folded substring), starting after `from` and wrapping
 * once. Only included records are previewed, so excluded records
 * never match. Null when nothing matches.
 */
export function findRecipientInPreview(
  table: RecipientTable,
  query: string,
  options: { from?: number; direction?: 'next' | 'previous' } = {},
): { index: number } | null {
  const normalized = normalizeRecipientTable(table);
  const needle = fold(typeof query === 'string' ? query : '');
  if (!needle || normalized.records.length === 0) return null;
  const from = Number.isFinite(options.from) ? Math.floor(options.from as number) : -1;
  const step = options.direction === 'previous' ? -1 : 1;
  const count = normalized.records.length;
  for (let offset = 1; offset <= count; offset++) {
    const index = (((from + step * offset) % count) + count) % count;
    if (!normalized.included[index]) continue;
    const record = normalized.records[index] ?? {};
    if (normalized.fields.some((field) => fold(record[field] ?? '').includes(needle)))
      return { index };
  }
  return null;
}
