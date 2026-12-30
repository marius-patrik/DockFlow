/**
 * Document §8 Mailings — Finish & Merge (.agents/notes/requirements/document-mailings.md).
 * Pure engine for the three finish routes Word offers after preview:
 * merge to a new document (one section per record), print documents
 * (record range), and send email messages (To field, subject, format).
 * Dockflow has no mail or print transport, so print/email return an
 * honest status-only plan with the fully rendered output ready to hand
 * to a transport; nothing here claims a message was sent or printed.
 */
import {
  matchFields,
  renderMerge,
  type RecipientTable,
} from './mailings';

/** Word's Merge Records choice: All / Current record / From–To. */
export type RecordSelection =
  | { kind: 'all' }
  | { kind: 'current'; index: number }
  | { kind: 'range'; from: number; to: number };

export interface SelectedRecord {
  /** Index into table.records. */
  index: number;
  /** 1-based merge-sequence number among included records. */
  recordNumber: number;
}

export interface RecordSelectionResult {
  records: SelectedRecord[];
  /** Named problems, e.g. 'range-inverted', 'record-out-of-range:9'. */
  issues: string[];
}

/**
 * Resolve a Merge Records selection. Range bounds are merge-sequence
 * numbers (1-based among included records, as in Word's From/To boxes),
 * clamped to the included count with out-of-range bounds named.
 * Current names a table index; an excluded current record selects none.
 */
export function selectMergeRecords(
  table: RecipientTable,
  selection: RecordSelection = { kind: 'all' },
): RecordSelectionResult {
  const included: SelectedRecord[] = [];
  table.records.forEach((_, index) => {
    if (table.included[index]) included.push({ index, recordNumber: included.length + 1 });
  });
  if (selection.kind === 'all') return { records: included, issues: [] };
  if (selection.kind === 'current') {
    const found = included.find((r) => r.index === selection.index);
    return found
      ? { records: [found], issues: [] }
      : { records: [], issues: [`current-record-not-included:${selection.index}`] };
  }
  const issues: string[] = [];
  let { from, to } = selection;
  if (!Number.isFinite(from) || !Number.isFinite(to)) {
    return { records: [], issues: ['range-not-a-number'] };
  }
  from = Math.trunc(from);
  to = Math.trunc(to);
  if (from > to) return { records: [], issues: ['range-inverted'] };
  if (from < 1) issues.push(`record-out-of-range:${from}`);
  if (to > included.length) issues.push(`record-out-of-range:${to}`);
  const records = included.filter((r) => r.recordNumber >= from && r.recordNumber <= to);
  if (records.length === 0 && issues.length === 0) issues.push('range-selects-no-records');
  return { records, issues };
}

export type SectionBreak = 'next-page' | 'continuous' | 'none';

export interface FinishedDocument {
  index: number;
  recordNumber: number;
  text: string;
  /** Section this record occupies in the merged-to document. */
  section: { breakBefore: SectionBreak; headerFooterLinked: boolean };
}

export interface FinishMergeResult {
  documents: FinishedDocument[];
  /** Selected records a SkipIf rule suppressed. */
  skipped: number[];
  issues: string[];
  /** All documents joined as one new document, section breaks marked. */
  combinedText: string;
}

const BREAK_MARKER: Record<SectionBreak, string> = {
  'next-page': '\n\n--- section break (next page) ---\n\n',
  continuous: '\n\n--- section break (continuous) ---\n\n',
  none: '\n\n',
};

/**
 * Merge to a new document: each selected record renders independently
 * (its own section, headers/footers unlinked from the previous record,
 * so per-record formatting/sections survive) and the combined text
 * carries the section break between records. First record never has a
 * break before it.
 */
export function finishMergeToDocument(
  template: string,
  table: RecipientTable,
  options: { selection?: RecordSelection; sectionBreak?: SectionBreak } = {},
): FinishMergeResult {
  const sectionBreak = options.sectionBreak ?? 'next-page';
  const { records, issues } = selectMergeRecords(table, options.selection);
  const mapping = matchFields(table.fields);
  const documents: FinishedDocument[] = [];
  const skipped: number[] = [];
  for (const { index, recordNumber } of records) {
    const text = renderMerge(template, table.records[index] ?? {}, { mapping, recordNumber });
    if (text === null) skipped.push(index);
    else
      documents.push({
        index,
        recordNumber,
        text,
        section: {
          breakBefore: documents.length === 0 ? 'none' : sectionBreak,
          headerFooterLinked: documents.length === 0,
        },
      });
  }
  return {
    documents,
    skipped,
    issues,
    combinedText: documents.map((d) => d.text).join(BREAK_MARKER[sectionBreak]),
  };
}

export interface PrintPlan extends FinishMergeResult {
  status: 'status-only';
  reason: 'no-print-transport';
  copies: number;
  /** Documents × copies, the sheet count a printer would be asked for. */
  sheets: number;
}

/** Print documents: rendered selection + copy count, status-only. */
export function finishMergePrintPlan(
  template: string,
  table: RecipientTable,
  options: { selection?: RecordSelection; copies?: number } = {},
): PrintPlan {
  const merged = finishMergeToDocument(template, table, { selection: options.selection });
  const raw = options.copies ?? 1;
  const copies = Number.isFinite(raw) ? Math.min(99, Math.max(1, Math.trunc(raw))) : 1;
  return {
    ...merged,
    status: 'status-only',
    reason: 'no-print-transport',
    copies,
    sheets: merged.documents.length * copies,
  };
}

export type EmailFormat = 'html' | 'attachment' | 'plain';
export const EMAIL_FORMATS = ['html', 'attachment', 'plain'] as const;

export interface EmailMessage {
  index: number;
  recordNumber: number;
  to: string;
  subject: string;
  format: EmailFormat;
  body: string;
  /** Present only for format 'attachment': the merged document file. */
  attachment?: { filename: string; contentType: string; text: string };
}

export interface EmailPlan {
  status: 'status-only';
  reason: 'no-mail-transport';
  /** Field the To addresses came from (null when none could be found). */
  toField: string | null;
  format: EmailFormat;
  messages: EmailMessage[];
  /** Selected records not messaged, with the named reason. */
  undeliverable: { index: number; reason: string }[];
  issues: string[];
}

const escapeHtml = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Plain merged text to a simple HTML body: paragraphs, line breaks. */
export function mergeTextToHtml(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((para) => `<p>${escapeHtml(para).replace(/\n/g, '<br>')}</p>`)
    .join('\n');
}

/**
 * Send email messages (plan): To comes from the named field (default:
 * the matched Email field), the subject is itself a merge template,
 * and the format decides body shape — HTML body, plain-text body, or
 * the merged document as a .txt attachment with an empty body, as in
 * Word. Records with a missing/invalid address are named
 * undeliverable, never silently dropped. Status-only: no transport.
 */
export function finishMergeEmailPlan(
  template: string,
  table: RecipientTable,
  options: {
    selection?: RecordSelection;
    toField?: string;
    subject?: string;
    format?: EmailFormat;
    attachmentName?: string;
  } = {},
): EmailPlan {
  const format = options.format ?? 'html';
  const mapping = matchFields(table.fields);
  const toField =
    options.toField && table.fields.includes(options.toField)
      ? options.toField
      : (mapping.Email ?? null);
  const issues: string[] = [];
  if (options.toField && !table.fields.includes(options.toField))
    issues.push(`unknown-to-field:${options.toField}`);
  if (!toField) issues.push('no-email-field');
  const subjectTemplate = options.subject ?? '';
  if (!subjectTemplate.trim()) issues.push('missing-subject');

  const { records, issues: selectionIssues } = selectMergeRecords(table, options.selection);
  issues.push(...selectionIssues);
  const messages: EmailMessage[] = [];
  const undeliverable: EmailPlan['undeliverable'] = [];
  for (const { index, recordNumber } of records) {
    const record = table.records[index] ?? {};
    const to = toField ? (record[toField] ?? '').trim() : '';
    if (!to) {
      undeliverable.push({ index, reason: 'missing-email-address' });
      continue;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      undeliverable.push({ index, reason: 'invalid-email-address' });
      continue;
    }
    const text = renderMerge(template, record, { mapping, recordNumber });
    if (text === null) {
      undeliverable.push({ index, reason: 'skipped-by-rule' });
      continue;
    }
    const subject =
      renderMerge(subjectTemplate, record, { mapping, recordNumber }) ?? subjectTemplate;
    const message: EmailMessage = {
      index,
      recordNumber,
      to,
      subject,
      format,
      body: format === 'html' ? mergeTextToHtml(text) : format === 'plain' ? text : '',
    };
    if (format === 'attachment') {
      const named = options.attachmentName
        ? renderMerge(options.attachmentName, record, { mapping, recordNumber })
        : null;
      message.attachment = {
        filename: `${(named || `document-${recordNumber}`).replace(/[\\/:*?"<>|]/g, '-')}.txt`,
        contentType: 'text/plain',
        text,
      };
    }
    messages.push(message);
  }
  return { status: 'status-only', reason: 'no-mail-transport', toField, format, messages, undeliverable, issues };
}
