/**
 * Document §8 Mailings main-document ↔ data-source link engine.
 * Pure functions: a saved link records which recipient source a merge
 * document is bound to (typed list, existing list, or contacts), the
 * field mapping, a recipient snapshot for embedded sources, and a
 * fingerprint of the recipients at link time. Reopening a linked
 * document yields an explicit decision (connect silently, prompt to
 * run the source query, prompt because the source is missing or has
 * changed), relinking preserves still-valid field mappings, and
 * removing merge data converts the document back to a normal document
 * with its merge-field placeholders retained. Panel/dialog wiring and
 * persisting the link inside a document file remain separate work.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  MERGE_KINDS,
  type MergeKind,
  matchFields,
  normalizeRecipientTable,
  type RecipientTable,
} from './mailings';
import {
  type ExistingListFormat,
  planRecipientSource,
  type RecipientSourceKind,
} from './mailings-recipients';

export interface MergeDataSourceLink {
  version: 1;
  /** Merge document kind; a normal document carries no link. */
  mergeKind: Exclude<MergeKind, 'normal'>;
  sourceKind: RecipientSourceKind;
  format: ExistingListFormat;
  route: 'type-new' | 'parse-text' | 'contacts' | 'server-convert';
  /** Existing-list file name; empty for typed lists and contacts. */
  fileName: string;
  /** Recipient header fields captured at link time. */
  fields: string[];
  /** Canonical address field → source field (null when unmapped). */
  mapping: Record<string, string | null>;
  recordCount: number;
  includedCount: number;
  /** Fingerprint of the recipient table at link time ('' if unknown). */
  fingerprint: string;
  /** External sources prompt on open before connecting (Word's
   * run-the-query prompt); embedded typed lists open silently. */
  promptOnOpen: boolean;
  /** Embedded recipient snapshot (typed lists, contacts, or an
   * explicitly embedded existing-list snapshot); null otherwise. */
  savedTable: RecipientTable | null;
  /** ISO timestamp supplied by the caller; '' when unknown. */
  linkedAt: string;
}

export interface MergeLinkResult {
  link: MergeDataSourceLink | null;
  /** Named refusals/warnings; a null link means a fatal refusal. */
  issues: string[];
}

const clean = (value: unknown, cap = 500): string =>
  typeof value === 'string' ? value.trim().slice(0, cap) : '';

const cleanFields = (value: unknown): string[] =>
  Array.isArray(value)
    ? [...new Set(value.map((f) => clean(f, 200)).filter(Boolean))].slice(0, 64)
    : [];

/** Deterministic FNV-1a fingerprint over fields, records, inclusion. */
export function recipientTableFingerprint(table: RecipientTable): string {
  const normalized = normalizeRecipientTable(table);
  let hash = 0x811c9dc5;
  const mix = (text: string) => {
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    hash ^= 0x1f;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  };
  for (const field of normalized.fields) mix(field);
  normalized.records.forEach((record, i) => {
    mix(normalized.included[i] ? '1' : '0');
    for (const field of normalized.fields) mix(record[field] ?? '');
  });
  return `fnv1a:${hash.toString(16).padStart(8, '0')}`;
}

function cleanMapping(
  value: unknown,
  fields: string[],
  issues: string[],
): Record<string, string | null> {
  const auto = matchFields(fields);
  if (!value || typeof value !== 'object') return auto;
  const out: Record<string, string | null> = { ...auto };
  for (const [canonical, target] of Object.entries(value as Record<string, unknown>).slice(0, 64)) {
    const key = clean(canonical, 200);
    if (!key) continue;
    if (target === null) {
      out[key] = null;
    } else if (typeof target === 'string' && fields.includes(target)) {
      out[key] = target;
    } else {
      out[key] = null;
      issues.push(`unknown-mapping-field:${key}=${clean(target, 200)}`);
    }
  }
  return out;
}

export interface CreateMergeLinkInput {
  mergeKind?: MergeKind;
  sourceKind?: RecipientSourceKind;
  fileName?: string;
  table?: RecipientTable;
  mapping?: Record<string, string | null>;
  promptOnOpen?: boolean;
  /** Embed a recipient snapshot for an existing-list source too. */
  embedTable?: boolean;
  linkedAt?: string;
}

/** Create the saved link binding a merge document to its data source. */
export function createMergeDataSourceLink(input: CreateMergeLinkInput): MergeLinkResult {
  const issues: string[] = [];
  const mergeKind = input.mergeKind ?? 'letters';
  if (mergeKind === 'normal' || !MERGE_KINDS.includes(mergeKind))
    return { link: null, issues: ['normal-document-has-no-data-source'] };
  const sourceKind = input.sourceKind ?? 'existing-list';
  const fileName = sourceKind === 'existing-list' ? clean(input.fileName) : '';
  const plan = planRecipientSource(sourceKind, fileName);
  if (plan.route === 'refused')
    return { link: null, issues: [`refused-source:${plan.format}:${fileName}`] };
  const table = normalizeRecipientTable(input.table ?? { fields: [], records: [] });
  if (table.fields.length === 0) return { link: null, issues: ['empty-recipient-table'] };
  const embed = input.embedTable ?? sourceKind !== 'existing-list';
  return {
    link: {
      version: 1,
      mergeKind,
      sourceKind,
      format: plan.format,
      route: plan.route,
      fileName,
      fields: table.fields,
      mapping: cleanMapping(input.mapping, table.fields, issues),
      recordCount: table.records.length,
      includedCount: table.included.filter(Boolean).length,
      fingerprint: recipientTableFingerprint(table),
      promptOnOpen: input.promptOnOpen ?? sourceKind !== 'new-list',
      savedTable: embed ? table : null,
      linkedAt: clean(input.linkedAt, 64),
    },
    issues,
  };
}

/** Junk-tolerant normalisation of a persisted link; null when unusable. */
export function normalizeMergeDataSourceLink(value: unknown): MergeDataSourceLink | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const mergeKind = raw.mergeKind as MergeKind;
  if (mergeKind === 'normal' || !MERGE_KINDS.includes(mergeKind)) return null;
  const sourceKind = (['new-list', 'existing-list', 'contacts'] as const).includes(
    raw.sourceKind as RecipientSourceKind,
  )
    ? (raw.sourceKind as RecipientSourceKind)
    : 'existing-list';
  const fileName = sourceKind === 'existing-list' ? clean(raw.fileName) : '';
  const plan = planRecipientSource(sourceKind, fileName);
  if (plan.route === 'refused') return null;
  const savedTable =
    raw.savedTable && typeof raw.savedTable === 'object'
      ? normalizeRecipientTable(raw.savedTable)
      : null;
  const fields = cleanFields(raw.fields);
  const useFields = fields.length > 0 ? fields : (savedTable?.fields ?? []);
  if (useFields.length === 0) return null;
  const issues: string[] = [];
  const recordCount =
    typeof raw.recordCount === 'number' && Number.isFinite(raw.recordCount)
      ? Math.max(0, Math.min(5000, Math.floor(raw.recordCount)))
      : (savedTable?.records.length ?? 0);
  const includedCount =
    typeof raw.includedCount === 'number' && Number.isFinite(raw.includedCount)
      ? Math.max(0, Math.min(recordCount, Math.floor(raw.includedCount)))
      : (savedTable?.included.filter(Boolean).length ?? recordCount);
  return {
    version: 1,
    mergeKind,
    sourceKind,
    format: plan.format,
    route: plan.route,
    fileName,
    fields: useFields,
    mapping: cleanMapping(raw.mapping, useFields, issues),
    recordCount,
    includedCount,
    fingerprint:
      clean(raw.fingerprint, 64) || (savedTable ? recipientTableFingerprint(savedTable) : ''),
    promptOnOpen:
      typeof raw.promptOnOpen === 'boolean' ? raw.promptOnOpen : sourceKind !== 'new-list',
    savedTable: savedTable && savedTable.fields.length > 0 ? savedTable : null,
    linkedAt: clean(raw.linkedAt, 64),
  };
}

/** Stable serialisation for saving the link with the document. */
export function serializeMergeDataSourceLink(link: MergeDataSourceLink): string {
  const normalized = normalizeMergeDataSourceLink(link);
  return JSON.stringify(normalized);
}

export function parseMergeDataSourceLink(text: string): MergeLinkResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    ignoreCaughtError(
      'parse merge data source link',
      error,
      'unparseable saved link JSON is the invalid-link-json issue returned to the caller',
    );
    return { link: null, issues: ['invalid-link-json'] };
  }
  const link = normalizeMergeDataSourceLink(parsed);
  return link ? { link, issues: [] } : { link: null, issues: ['unusable-merge-link'] };
}

export type ReopenPromptKind = 'none' | 'run-query' | 'source-missing' | 'source-changed';
export type ReopenAction =
  | 'connect-source'
  | 'locate-source'
  | 'refresh-recipients'
  | 'use-saved-recipients'
  | 'open-without-data'
  | 'remove-merge-data';

export interface ReopenMergeDecision {
  /** True when the user must answer a prompt before the merge connects. */
  prompt: boolean;
  promptKind: ReopenPromptKind;
  actions: ReopenAction[];
  /** Link fields absent from the current source table. */
  missingFields: string[];
  /** Current table fingerprint differs from the saved fingerprint. */
  sourceChanged: boolean;
  hasSavedRecipients: boolean;
}

/**
 * Decide what reopening a linked merge document does: connect silently,
 * prompt to run the external source query, or prompt because the
 * source is missing/changed. A document with no link opens normally.
 */
export function reopenMergeDocument(
  value: unknown,
  options: {
    sourceAvailable?: boolean | undefined;
    currentTable?: RecipientTable | undefined;
  } = {},
): ReopenMergeDecision {
  const link = normalizeMergeDataSourceLink(value);
  if (!link)
    return {
      prompt: false,
      promptKind: 'none',
      actions: [],
      missingFields: [],
      sourceChanged: false,
      hasSavedRecipients: false,
    };
  const hasSavedRecipients = link.savedTable !== null;
  const current = options.currentTable ? normalizeRecipientTable(options.currentTable) : null;
  const missingFields = current
    ? link.fields.filter((field) => !current.fields.includes(field))
    : [];
  const sourceChanged = current
    ? link.fingerprint !== '' && recipientTableFingerprint(current) !== link.fingerprint
    : false;
  if (options.sourceAvailable === false)
    return {
      prompt: true,
      promptKind: 'source-missing',
      actions: [
        'locate-source',
        ...(hasSavedRecipients ? (['use-saved-recipients'] as const) : []),
        'open-without-data',
        'remove-merge-data',
      ],
      missingFields,
      sourceChanged,
      hasSavedRecipients,
    };
  if (sourceChanged || missingFields.length > 0)
    return {
      prompt: true,
      promptKind: 'source-changed',
      actions: [
        'refresh-recipients',
        ...(hasSavedRecipients ? (['use-saved-recipients'] as const) : []),
        'remove-merge-data',
      ],
      missingFields,
      sourceChanged,
      hasSavedRecipients,
    };
  if (link.promptOnOpen)
    return {
      prompt: true,
      promptKind: 'run-query',
      actions: ['connect-source', 'open-without-data', 'remove-merge-data'],
      missingFields,
      sourceChanged,
      hasSavedRecipients,
    };
  return {
    prompt: false,
    promptKind: 'none',
    actions: ['connect-source'],
    missingFields,
    sourceChanged,
    hasSavedRecipients,
  };
}

export interface RelinkResult extends MergeLinkResult {
  /** Canonical fields whose mapping target vanished in the new source. */
  droppedMapping: string[];
  addedFields: string[];
  removedFields: string[];
}

/** Point a saved link at a (moved/changed) source, preserving mappings
 * whose target field still exists and auto-matching the rest. */
export function relinkMergeDataSource(
  value: unknown,
  next: {
    sourceKind?: RecipientSourceKind | undefined;
    fileName?: string | undefined;
    table: RecipientTable;
  },
): RelinkResult {
  const link = normalizeMergeDataSourceLink(value);
  if (!link)
    return {
      link: null,
      issues: ['unusable-merge-link'],
      droppedMapping: [],
      addedFields: [],
      removedFields: [],
    };
  const table = normalizeRecipientTable(next.table);
  const droppedMapping = Object.entries(link.mapping)
    .filter(([, target]) => target !== null && !table.fields.includes(target))
    .map(([canonical]) => canonical);
  const preserved = Object.fromEntries(
    Object.entries(link.mapping).filter(
      ([, target]) => target !== null && table.fields.includes(target),
    ),
  );
  const created = createMergeDataSourceLink({
    mergeKind: link.mergeKind,
    sourceKind: next.sourceKind ?? link.sourceKind,
    fileName: next.fileName ?? link.fileName,
    table,
    mapping: { ...matchFields(table.fields), ...preserved },
    promptOnOpen: link.promptOnOpen,
    embedTable: link.savedTable !== null,
    linkedAt: link.linkedAt,
  });
  return {
    ...created,
    droppedMapping,
    addedFields: table.fields.filter((f) => !link.fields.includes(f)),
    removedFields: link.fields.filter((f) => !table.fields.includes(f)),
  };
}

export interface RemoveMergeDataResult {
  link: null;
  mergeKind: 'normal';
  /** What was removed, for confirmation copy; null if there was no link. */
  removedSource: {
    sourceKind: RecipientSourceKind;
    fileName: string;
    recordCount: number;
  } | null;
  /** Merge-field placeholders retained in the now-normal document. */
  retainedMergeFields: string[];
  template: string;
}

/**
 * Remove merge data: the document becomes a normal document, the data
 * link and saved recipients are dropped, and merge-field placeholders
 * stay in the text (they render as field names until deleted).
 */
export function removeMergeData(value: unknown, template = ''): RemoveMergeDataResult {
  const link = normalizeMergeDataSourceLink(value);
  const retainedMergeFields: string[] = [];
  for (const match of template.matchAll(/«([^»]+)»|\{\{([^}]+)\}\}/g)) {
    const name = (match[1] ?? match[2] ?? '').trim();
    if (/^[A-Za-z][\w ]*$/.test(name) && !retainedMergeFields.includes(name))
      retainedMergeFields.push(name);
  }
  return {
    link: null,
    mergeKind: 'normal',
    removedSource: link
      ? { sourceKind: link.sourceKind, fileName: link.fileName, recordCount: link.recordCount }
      : null,
    retainedMergeFields: retainedMergeFields.slice(0, 64),
    template,
  };
}

export function dataSourceLinkCatalogue() {
  return {
    sourceKinds: ['new-list', 'existing-list', 'contacts'] as const,
    promptKinds: ['none', 'run-query', 'source-missing', 'source-changed'] as const,
    reopenActions: [
      'connect-source',
      'locate-source',
      'refresh-recipients',
      'use-saved-recipients',
      'open-without-data',
      'remove-merge-data',
    ] as const,
    embeddedByDefault: ['new-list', 'contacts'] as const,
  };
}
