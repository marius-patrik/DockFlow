/**
 * Document §8 Mailings main-document ↔ data-source link engine.
 * Pure and junk-tolerant: the saved link descriptor a merge main
 * document carries (source kind/locator, table or query, field
 * snapshot + match-fields mapping, header/delimiter/encoding, record
 * count and a content fingerprint), the reopen decision (prompt to
 * run the data command, load silently, or prompt to locate/remove a
 * missing source), field drift against a freshly read table, refresh
 * and relink, and removing merge data (detach the link and strip the
 * merge fields, converting the main document back to normal).
 * Reading the source itself stays with the recipient-source engine
 * and the server; this module only decides and describes.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { matchFields, normalizeRecipientTable, type RecipientTable } from './mailings';

export type MergeSourceKind = 'new-list' | 'existing-list' | 'contacts' | 'server';

export interface MergeDataSourceLink {
  version: 1;
  sourceKind: MergeSourceKind;
  /** File path, contacts store id, or server data-source id. */
  locator: string;
  /** Named table/sheet inside the source, when the source has many. */
  table: string | null;
  /** Saved query/filter text for server sources, when present. */
  query: string | null;
  /** Field snapshot taken when the link was made or last refreshed. */
  fields: string[];
  /** Match-fields mapping: canonical field -> source field or null. */
  fieldMapping: Record<string, string | null>;
  headerRow: boolean;
  delimiter: string | null;
  encoding: string | null;
  recordCount: number;
  /** Content fingerprint of the table snapshot (see fingerprintTable). */
  fingerprint: string;
  /** Word-style "prompt before running the data command on open". */
  promptOnOpen: boolean;
  linkedAt: string;
  lastRefreshedAt: string;
}

export interface DataSourceLinkResult {
  link: MergeDataSourceLink | null;
  issues: string[];
}

const SOURCE_KINDS: MergeSourceKind[] = ['new-list', 'existing-list', 'contacts', 'server'];
const MAX_FIELDS = 64;
const MAX_TEXT = 1024;

const cleanText = (value: unknown, max = MAX_TEXT): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

const cleanNullable = (value: unknown): string | null => cleanText(value) || null;

/** Deterministic FNV-1a fingerprint over fields, records, and inclusion. */
export function fingerprintTable(table: RecipientTable): string {
  const normalized = normalizeRecipientTable(table);
  let hash = 0x811c9dc5;
  const feed = (text: string) => {
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    hash ^= 0x1f;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  };
  for (const field of normalized.fields) feed(field);
  normalized.records.forEach((record, index) => {
    feed(normalized.included[index] ? '1' : '0');
    for (const field of normalized.fields) feed(record[field] ?? '');
  });
  return `fnv1a:${hash.toString(16).padStart(8, '0')}`;
}

export interface CreateDataSourceLinkInput {
  sourceKind: MergeSourceKind;
  locator?: string;
  table?: string | null;
  query?: string | null;
  fieldMapping?: Record<string, string | null>;
  headerRow?: boolean;
  delimiter?: string | null;
  encoding?: string | null;
  promptOnOpen?: boolean;
  /** ISO timestamp; injected so the engine stays deterministic. */
  now: string;
}

/** Create the saved link for a main document bound to a recipient table. */
export function createDataSourceLink(
  input: CreateDataSourceLinkInput,
  table: RecipientTable,
): DataSourceLinkResult {
  const issues: string[] = [];
  if (!SOURCE_KINDS.includes(input.sourceKind))
    issues.push(`unknown-source-kind:${input.sourceKind}`);
  const locator = cleanText(input.locator);
  if ((input.sourceKind === 'existing-list' || input.sourceKind === 'server') && !locator)
    issues.push('missing-locator');
  const normalized = normalizeRecipientTable(table);
  if (normalized.fields.length === 0) issues.push('no-fields');
  if (issues.length) return { link: null, issues };
  const now = cleanText(input.now) || new Date(0).toISOString();
  return {
    issues,
    link: {
      version: 1,
      sourceKind: input.sourceKind,
      locator,
      table: cleanNullable(input.table),
      query: cleanNullable(input.query),
      fields: normalized.fields.slice(0, MAX_FIELDS),
      fieldMapping: input.fieldMapping ?? matchFields(normalized.fields),
      headerRow: input.headerRow ?? true,
      delimiter: cleanNullable(input.delimiter),
      encoding: cleanNullable(input.encoding),
      recordCount: normalized.records.length,
      fingerprint: fingerprintTable(normalized),
      promptOnOpen: input.promptOnOpen ?? true,
      linkedAt: now,
      lastRefreshedAt: now,
    },
  };
}

/** Junk-tolerant parse of a persisted link; null when unusable. */
export function normalizeDataSourceLink(value: unknown): MergeDataSourceLink | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<MergeDataSourceLink>;
  if (raw.version !== 1) return null;
  if (!SOURCE_KINDS.includes(raw.sourceKind as MergeSourceKind)) return null;
  const fields = Array.isArray(raw.fields)
    ? [...new Set(raw.fields.filter((f): f is string => typeof f === 'string' && !!f.trim()))]
        .map((f) => f.trim())
        .slice(0, MAX_FIELDS)
    : [];
  if (fields.length === 0) return null;
  const locator = cleanText(raw.locator);
  if ((raw.sourceKind === 'existing-list' || raw.sourceKind === 'server') && !locator) return null;
  const mapping: Record<string, string | null> = {};
  if (raw.fieldMapping && typeof raw.fieldMapping === 'object') {
    for (const [canonical, source] of Object.entries(raw.fieldMapping).slice(0, MAX_FIELDS))
      mapping[canonical] = typeof source === 'string' && source.trim() ? source.trim() : null;
  }
  const count =
    typeof raw.recordCount === 'number' && Number.isFinite(raw.recordCount)
      ? Math.max(0, Math.floor(raw.recordCount))
      : 0;
  return {
    version: 1,
    sourceKind: raw.sourceKind as MergeSourceKind,
    locator,
    table: cleanNullable(raw.table),
    query: cleanNullable(raw.query),
    fields,
    fieldMapping: Object.keys(mapping).length ? mapping : matchFields(fields),
    headerRow: raw.headerRow !== false,
    delimiter: cleanNullable(raw.delimiter),
    encoding: cleanNullable(raw.encoding),
    recordCount: count,
    fingerprint: cleanText(raw.fingerprint, 64),
    promptOnOpen: raw.promptOnOpen !== false,
    linkedAt: cleanText(raw.linkedAt, 64),
    lastRefreshedAt: cleanText(raw.lastRefreshedAt, 64),
  };
}

/** Serialize for storage inside the main document; parse is its inverse. */
export function serializeDataSourceLink(link: MergeDataSourceLink): string {
  return JSON.stringify(link);
}

export function parseDataSourceLink(text: string): MergeDataSourceLink | null {
  try {
    return normalizeDataSourceLink(JSON.parse(text));
  } catch (error) {
    ignoreCaughtError(
      'parse mailings data source link',
      error,
      'unparseable saved link JSON reads as no link, which the reopen flow prompts on',
    );
    return null;
  }
}

export interface FieldDrift {
  addedFields: string[];
  removedFields: string[];
  /** Canonical fields whose mapped source field no longer exists. */
  brokenMappings: string[];
  recordCountDelta: number;
  contentChanged: boolean;
}

/** Compare a freshly read table against the link's saved snapshot. */
export function fieldDrift(link: MergeDataSourceLink, table: RecipientTable): FieldDrift {
  const normalized = normalizeRecipientTable(table);
  const before = new Set(link.fields);
  const after = new Set(normalized.fields);
  return {
    addedFields: normalized.fields.filter((f) => !before.has(f)),
    removedFields: link.fields.filter((f) => !after.has(f)),
    brokenMappings: Object.entries(link.fieldMapping)
      .filter(([, source]) => source !== null && !after.has(source))
      .map(([canonical]) => canonical),
    recordCountDelta: normalized.records.length - link.recordCount,
    contentChanged: fingerprintTable(normalized) !== link.fingerprint,
  };
}

export type ReopenAction = 'none' | 'prompt' | 'load-silently' | 'locate-or-remove';

export interface ReopenDecision {
  action: ReopenAction;
  reasons: string[];
  drift: FieldDrift | null;
}

/**
 * Decide what reopening the main document does with its data link.
 * `probe.table` is the freshly read source when it could be read;
 * `probe.available: false` means the locator no longer resolves.
 */
export function assessReopen(
  link: MergeDataSourceLink | null,
  probe: { available: boolean; table?: RecipientTable },
): ReopenDecision {
  if (!link) return { action: 'none', reasons: ['no-data-source-link'], drift: null };
  if (!probe.available)
    return {
      action: 'locate-or-remove',
      reasons: [`source-unavailable:${link.locator || link.sourceKind}`],
      drift: null,
    };
  const drift = probe.table ? fieldDrift(link, probe.table) : null;
  const reasons: string[] = [];
  if (drift?.brokenMappings.length)
    reasons.push(`broken-field-mappings:${drift.brokenMappings.join(',')}`);
  if (drift?.removedFields.length) reasons.push(`removed-fields:${drift.removedFields.join(',')}`);
  if (drift?.contentChanged) reasons.push('source-content-changed');
  if (reasons.length) return { action: 'prompt', reasons, drift };
  if (link.promptOnOpen) return { action: 'prompt', reasons: ['prompt-on-open-enabled'], drift };
  return { action: 'load-silently', reasons: ['source-unchanged'], drift };
}

/** Re-snapshot the link after a successful refresh read. */
export function refreshDataSourceLink(
  link: MergeDataSourceLink,
  table: RecipientTable,
  now: string,
): DataSourceLinkResult {
  const normalized = normalizeRecipientTable(table);
  if (normalized.fields.length === 0) return { link: null, issues: ['no-fields'] };
  const drift = fieldDrift(link, normalized);
  const fieldMapping = { ...link.fieldMapping };
  for (const canonical of drift.brokenMappings) fieldMapping[canonical] = null;
  return {
    issues: drift.brokenMappings.map((c) => `broken-field-mapping:${c}`),
    link: {
      ...link,
      fields: normalized.fields.slice(0, MAX_FIELDS),
      fieldMapping,
      recordCount: normalized.records.length,
      fingerprint: fingerprintTable(normalized),
      lastRefreshedAt: cleanText(now) || link.lastRefreshedAt,
    },
  };
}

/** Point the link at a new locator (the locate half of locate-or-remove). */
export function relinkDataSource(
  link: MergeDataSourceLink,
  locator: string,
  table: RecipientTable,
  now: string,
): DataSourceLinkResult {
  if (!cleanText(locator)) return { link: null, issues: ['missing-locator'] };
  const refreshed = refreshDataSourceLink({ ...link, locator: cleanText(locator) }, table, now);
  return refreshed.link
    ? {
        link: { ...refreshed.link, linkedAt: cleanText(now) || link.linkedAt },
        issues: refreshed.issues,
      }
    : refreshed;
}

/** Unique merge-field names used by a template, in first-use order. */
export function mergeFieldsInTemplate(template: string): string[] {
  const names: string[] = [];
  for (const match of template.matchAll(/«([^»]+)»|\{\{([^}]+)\}\}/g)) {
    const name = (match[1] ?? match[2] ?? '').trim();
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

export interface RemoveMergeDataResult {
  text: string;
  link: null;
  kind: 'normal';
  removedFields: string[];
}

/**
 * Remove merge data: detach the data-source link and strip merge
 * fields from the document text, converting it to a normal document.
 * `replacement: 'field-name'` keeps the bare field name as plain text;
 * the default blanks the field. Rule constructs ({{#if}}…{{/if}},
 * {{SkipIf …}}) are removed whole so no rule syntax survives.
 */
export function removeMergeData(
  template: string,
  options: { replacement?: 'blank' | 'field-name' } = {},
): RemoveMergeDataResult {
  const removedFields = mergeFieldsInTemplate(template).filter(
    (name) => !name.startsWith('#') && !name.startsWith('/') && name !== 'else',
  );
  let text = template
    .replace(/\{\{SkipIf[^}]*\}\}/g, '')
    .replace(/\{\{#if[^}]*\}\}([\s\S]*?)(?:\{\{else\}\}[\s\S]*?)?\{\{\/if\}\}/g, '$1');
  text = text.replace(/«([^»]+)»|\{\{([^}]+)\}\}/g, (_m, a?: string, b?: string) =>
    options.replacement === 'field-name' ? (a ?? b ?? '').trim() : '',
  );
  return { text, link: null, kind: 'normal', removedFields };
}
