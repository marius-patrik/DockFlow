/**
 * Document §8 Mailings — Finish & Merge dispatch-plan engine.
 * Pure functions over the RecipientTable in `mailings.ts`:
 * print documents with a record range (all / current record /
 * from–to / custom list, copies + collation order) and send email
 * messages (To field, per-record subject, HTML / attachment / plain
 * format). This plans the dispatch only: print and mail transport
 * stay status-only (no printer or mail transport in Dockflow), so a
 * plan is `dispatch: 'planned'`, never a claim anything was printed
 * or sent. Invalid input refuses by name in `issues`/`refused` and
 * flips `ok` to false; valid records still plan so a dialog can show
 * exactly what would happen. Dialog wiring remains checklist work.
 */
import { matchFields, normalizeRecipientTable, type RecipientTable, renderMerge } from './mailings';

export type RecordRangeMode = 'all' | 'current' | 'from-to' | 'custom';

export type RecordRangeSelection =
  | { mode: 'all' }
  | { mode: 'current'; position: number }
  | { mode: 'from-to'; from: number; to: number }
  | { mode: 'custom'; spec: string };

export interface RecordRangeResult {
  /** 1-based positions in the included-record sequence, ascending, deduped. */
  positions: number[];
  issues: string[];
}

const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const isPosition = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1;

/**
 * Parse a custom record-range spec (`1,3,5-7`, `all`) against the
 * included-record count. Out-of-range, reversed and unparseable
 * tokens refuse by name; the surviving positions are deduped and
 * ascending (records always dispatch in recipient order).
 */
export function parseRecordRangeSpec(spec: string, total: number): RecordRangeResult {
  const issues: string[] = [];
  const positions = new Set<number>();
  const tokens = String(spec ?? '')
    .split(/[,;]/)
    .map((token) => token.trim())
    .filter(Boolean);
  if (tokens.length === 0) issues.push('empty-range-spec');
  for (const token of tokens) {
    if (fold(token) === 'all') {
      for (let position = 1; position <= total; position++) positions.add(position);
      continue;
    }
    const range = token.match(/^(\d+)\s*[-–]\s*(\d+)$/);
    const single = token.match(/^\d+$/);
    if (range) {
      const from = Number(range[1]);
      const to = Number(range[2]);
      if (from > to) {
        issues.push(`reversed-range:${from}-${to}`);
        continue;
      }
      for (let position = from; position <= to; position++) {
        if (position < 1 || position > total) issues.push(`record-out-of-range:${position}`);
        else positions.add(position);
      }
    } else if (single) {
      const position = Number(token);
      if (position < 1 || position > total) issues.push(`record-out-of-range:${position}`);
      else positions.add(position);
    } else {
      issues.push(`invalid-range-token:${token}`);
    }
  }
  return { positions: [...positions].sort((a, b) => a - b), issues };
}

/** Resolve a dialog record-range selection against the included count. */
export function resolveRecordRange(
  selection: RecordRangeSelection | undefined,
  total: number,
): RecordRangeResult {
  const mode = (selection as { mode?: unknown } | undefined)?.mode ?? 'all';
  switch (mode) {
    case 'all':
      return {
        positions: Array.from({ length: Math.max(0, total) }, (_, i) => i + 1),
        issues: [],
      };
    case 'current': {
      const position = (selection as { position?: unknown }).position;
      if (!isPosition(position) || position > total)
        return { positions: [], issues: [`record-out-of-range:${String(position)}`] };
      return { positions: [position], issues: [] };
    }
    case 'from-to': {
      const { from, to } = selection as { from?: unknown; to?: unknown };
      if (!isPosition(from) || !isPosition(to))
        return { positions: [], issues: [`invalid-range:${String(from)}-${String(to)}`] };
      if (from > to) return { positions: [], issues: [`reversed-range:${from}-${to}`] };
      return parseRecordRangeSpec(`${from}-${to}`, total);
    }
    case 'custom':
      return parseRecordRangeSpec(String((selection as { spec?: unknown }).spec ?? ''), total);
    default:
      return { positions: [], issues: [`unknown-range-mode:${String(mode)}`] };
  }
}

interface SelectedRecord {
  /** Index into table.records. */
  index: number;
  /** 1-based position among included records (preview navigation order). */
  position: number;
  record: Record<string, string>;
}

function selectRecords(
  table: RecipientTable,
  range: RecordRangeSelection | undefined,
): { selected: SelectedRecord[]; totalIncluded: number; issues: string[] } {
  const included: SelectedRecord[] = [];
  table.records.forEach((record, index) => {
    if (table.included[index]) included.push({ index, position: included.length + 1, record });
  });
  const resolved = resolveRecordRange(range, included.length);
  const issues = [...resolved.issues];
  if (included.length === 0) issues.push('no-included-records');
  else if (resolved.positions.length === 0 && issues.length === 0)
    issues.push('no-records-selected');
  const wanted = new Set(resolved.positions);
  return {
    selected: included.filter((entry) => wanted.has(entry.position)),
    totalIncluded: included.length,
    issues,
  };
}

export interface FinishMergePrintOptions {
  range?: RecordRangeSelection;
  /** 1–99; anything else refuses by name. */
  copies?: number;
  /** Collated: whole record set per copy. Uncollated: all copies per record. */
  collate?: boolean;
}

export interface PrintMergeJob {
  index: number;
  position: number;
  text: string;
}

export interface FinishMergePrintPlan {
  ok: boolean;
  jobs: PrintMergeJob[];
  /** Source indexes dropped by a Skip Record If rule. */
  skipped: number[];
  printOrder: { index: number; position: number; copy: number }[];
  copies: number;
  collate: boolean;
  issues: string[];
  dispatch: 'planned';
}

/** Plan Finish & Merge → Print Documents for the selected record range. */
export function planFinishMergePrint(
  template: string,
  rawTable: RecipientTable,
  options: FinishMergePrintOptions = {},
): FinishMergePrintPlan {
  const table = normalizeRecipientTable(rawTable);
  const copies = options.copies ?? 1;
  const collate = options.collate !== false;
  const issues: string[] = [];
  if (!String(template ?? '').trim()) issues.push('empty-template');
  const copiesValid = Number.isInteger(copies) && copies >= 1 && copies <= 99;
  if (!copiesValid) issues.push(`invalid-copies:${String(copies)}`);
  const { selected, issues: rangeIssues } = selectRecords(table, options.range);
  issues.push(...rangeIssues);
  const mapping = matchFields(table.fields);
  const jobs: PrintMergeJob[] = [];
  const skipped: number[] = [];
  for (const entry of selected) {
    const text = renderMerge(template, entry.record, {
      mapping,
      recordNumber: entry.position,
    });
    if (text === null) skipped.push(entry.index);
    else jobs.push({ index: entry.index, position: entry.position, text });
  }
  if (jobs.length === 0 && issues.length === 0) issues.push('no-records-selected');
  const printOrder: FinishMergePrintPlan['printOrder'] = [];
  if (copiesValid) {
    if (collate) {
      for (let copy = 1; copy <= copies; copy++)
        for (const job of jobs) printOrder.push({ index: job.index, position: job.position, copy });
    } else {
      for (const job of jobs)
        for (let copy = 1; copy <= copies; copy++)
          printOrder.push({ index: job.index, position: job.position, copy });
    }
  }
  return {
    ok: issues.length === 0,
    jobs,
    skipped,
    printOrder,
    copies: copiesValid ? copies : 0,
    collate,
    issues,
    dispatch: 'planned',
  };
}

export type EmailMergeFormat = 'html' | 'attachment' | 'plain';
export const EMAIL_MERGE_FORMATS: EmailMergeFormat[] = ['html', 'attachment', 'plain'];

/** Tuple form for schema enums. */
export const EMAIL_FORMATS = ['html', 'attachment', 'plain'] as const;

export interface FinishMergeEmailOptions {
  /** Source field holding the address; defaults to the matched Email field. */
  toField?: string;
  /** Subject template; merge fields render per record. */
  subject?: string;
  format?: EmailMergeFormat;
  range?: RecordRangeSelection;
}

export interface EmailMergeMessage {
  index: number;
  position: number;
  to: string;
  subject: string;
  body: string;
  format: EmailMergeFormat;
  bodyPlacement: 'inline' | 'attachment';
}

export interface FinishMergeEmailPlan {
  ok: boolean;
  messages: EmailMergeMessage[];
  /** Records refused by name (missing/invalid To), never silently dropped. */
  refused: { index: number; position: number; reasons: string[] }[];
  skipped: number[];
  /** Same address planned more than once; reported, still planned. */
  duplicateRecipients: { to: string; positions: number[] }[];
  issues: string[];
  dispatch: 'planned';
}

function resolveToField(
  table: RecipientTable,
  requested: string | undefined,
  issues: string[],
): string | null {
  if (requested !== undefined) {
    const found = table.fields.find((field) => fold(field) === fold(String(requested))) ?? null;
    if (!found) issues.push(`unknown-to-field:${String(requested)}`);
    return found;
  }
  const matched = matchFields(table.fields).Email ?? null;
  if (!matched) issues.push('no-email-field');
  return matched;
}

function duplicateRecipients(messages: EmailMergeMessage[]) {
  const byAddress = new Map<string, { to: string; positions: number[] }>();
  for (const message of messages) {
    const key = message.to.toLowerCase();
    const group = byAddress.get(key) ?? { to: message.to, positions: [] };
    group.positions.push(message.position);
    byAddress.set(key, group);
  }
  return [...byAddress.values()].filter((group) => group.positions.length > 1);
}

/** Plan Finish & Merge → Send Email Messages (To field, subject, format). */
export function planFinishMergeEmail(
  template: string,
  rawTable: RecipientTable,
  options: FinishMergeEmailOptions = {},
): FinishMergeEmailPlan {
  const table = normalizeRecipientTable(rawTable);
  const format = options.format ?? 'html';
  const issues: string[] = [];
  if (!String(template ?? '').trim()) issues.push('empty-template');
  if (!EMAIL_MERGE_FORMATS.includes(format)) issues.push(`unknown-email-format:${String(format)}`);
  const subjectTemplate = String(options.subject ?? '');
  if (!subjectTemplate.trim()) issues.push('empty-subject');
  const toField = resolveToField(table, options.toField, issues);
  const { selected, issues: rangeIssues } = selectRecords(table, options.range);
  issues.push(...rangeIssues);
  const mapping = matchFields(table.fields);
  const messages: EmailMergeMessage[] = [];
  const refused: FinishMergeEmailPlan['refused'] = [];
  const skipped: number[] = [];
  if (toField && EMAIL_MERGE_FORMATS.includes(format)) {
    for (const entry of selected) {
      const body = renderMerge(template, entry.record, {
        mapping,
        recordNumber: entry.position,
      });
      if (body === null) {
        skipped.push(entry.index);
        continue;
      }
      const to = (entry.record[toField] ?? '').trim();
      const reasons: string[] = [];
      if (!to) reasons.push('missing-to');
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) reasons.push('invalid-to');
      if (reasons.length > 0) {
        refused.push({ index: entry.index, position: entry.position, reasons });
        continue;
      }
      const subject =
        renderMerge(subjectTemplate, entry.record, {
          mapping,
          recordNumber: entry.position,
        }) ?? '';
      messages.push({
        index: entry.index,
        position: entry.position,
        to,
        subject,
        body,
        format,
        bodyPlacement: format === 'attachment' ? 'attachment' : 'inline',
      });
    }
  }
  if (messages.length === 0 && refused.length === 0 && issues.length === 0)
    issues.push('no-records-selected');
  return {
    ok: issues.length === 0 && refused.length === 0,
    messages,
    refused,
    skipped,
    duplicateRecipients: duplicateRecipients(messages),
    issues,
    dispatch: 'planned',
  };
}

export function finishMergeCatalogue() {
  return {
    printRangeModes: ['all', 'current', 'from-to', 'custom'] satisfies RecordRangeMode[],
    emailFormats: [...EMAIL_MERGE_FORMATS],
    dispatch: 'planned' as const,
    statusOnly: ['print-transport', 'mail-transport'],
  };
}

/** Server-facing selection shape (kind-tagged, 0-based current index). */
export type FinishMergeSelection =
  | { kind: 'all' }
  | { kind: 'current'; index: number }
  | { kind: 'range'; from: number; to: number };

function selectionToRange(
  selection: FinishMergeSelection | undefined,
): RecordRangeSelection | undefined {
  if (!selection || selection.kind === 'all') return { mode: 'all' };
  if (selection.kind === 'current') return { mode: 'current', position: selection.index + 1 };
  return { mode: 'from-to', from: selection.from, to: selection.to };
}

/** Finish & Merge → Print Documents plan (server-facing name/shape). */
export function finishMergePrintPlan(
  template: string,
  table: RecipientTable,
  options: { selection?: FinishMergeSelection; copies?: number } = {},
): FinishMergePrintPlan {
  return planFinishMergePrint(template, table, {
    range: selectionToRange(options.selection),
    copies: options.copies,
  });
}

/** Finish & Merge → Send Email Messages plan (server-facing name/shape). */
export function finishMergeEmailPlan(
  template: string,
  table: RecipientTable,
  options: {
    selection?: FinishMergeSelection;
    toField?: string;
    subject?: string;
    format?: EmailMergeFormat;
    attachmentName?: string;
  } = {},
): FinishMergeEmailPlan & { attachmentName?: string } {
  const plan = planFinishMergeEmail(template, table, {
    range: selectionToRange(options.selection),
    toField: options.toField,
    subject: options.subject,
    format: options.format,
  });
  return options.attachmentName ? { ...plan, attachmentName: options.attachmentName } : plan;
}

/**
 * Finish & Merge → Edit Individual Documents: one merged document
 * per selected record, joined with the requested section break.
 */
export function finishMergeToDocument(
  template: string,
  table: RecipientTable,
  options: {
    selection?: FinishMergeSelection;
    sectionBreak?: 'next-page' | 'continuous' | 'none';
  } = {},
): {
  ok: boolean;
  documents: { index: number; position: number; text: string }[];
  skipped: number[];
  sectionBreak: 'next-page' | 'continuous' | 'none';
  text: string;
  issues: string[];
} {
  const plan = planFinishMergePrint(template, table, {
    range: selectionToRange(options.selection),
  });
  const sectionBreak = options.sectionBreak ?? 'next-page';
  const separator = sectionBreak === 'next-page' ? '\f' : sectionBreak === 'continuous' ? '\n' : '';
  return {
    ok: plan.ok,
    documents: plan.jobs,
    skipped: plan.skipped,
    sectionBreak,
    text: plan.jobs.map((job) => job.text).join(separator),
    issues: plan.issues,
  };
}
