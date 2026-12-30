/**
 * VS Code extension diagnostics (parity §14, PLAN row 49): the pure
 * engine behind `languages.createDiagnosticCollection` — diagnostic
 * normalisation (range, message, severity, source, code with link
 * target, tags, related information), collection state with the
 * `set` / `delete` / `clear` / `dispose` operations an extension
 * performs, and the Problems-panel model (grouped by URI, severity
 * counts, filter) every surface renders from that state.
 *
 * Pure and shared client/server. There is no extension host yet:
 * nothing here runs extension code or paints squiggles — it decides,
 * from the data an extension would publish, what is valid, what the
 * collection state is after each operation, and what Problems shows,
 * so host, CLI and MCP agree before any code runs. LSP diagnostics
 * and the shipped Problems panel are separate surfaces; this module
 * only models the extension API contract.
 *
 * Fail-closed with named issues: a diagnostic with a malformed range,
 * empty message or unknown severity is dropped by name; a malformed
 * optional field (source, code, tag, related information) is named
 * and that field dropped, never silently coerced. Extension ids are
 * case-insensitive (`publisher.name`) and normalise to lowercase.
 * Positions are zero-based, exactly as the VS Code API defines them.
 */

export const MAX_DIAGNOSTIC_COLLECTIONS = 1_000;
export const MAX_DIAGNOSTIC_URIS_PER_COLLECTION = 10_000;
export const MAX_DIAGNOSTICS_PER_URI = 10_000;
export const MAX_DIAGNOSTIC_MESSAGE_CHARS = 10_000;
export const MAX_RELATED_INFORMATION = 100;

/** VS Code `DiagnosticSeverity`: Error 0, Warning 1, Information 2, Hint 3. */
export type DiagnosticSeverity = 'error' | 'warning' | 'information' | 'hint';

export const DIAGNOSTIC_SEVERITY_VALUE: Record<DiagnosticSeverity, number> = {
  error: 0,
  warning: 1,
  information: 2,
  hint: 3,
};

/** VS Code `DiagnosticTag`: Unnecessary 1, Deprecated 2. */
export type DiagnosticTag = 'unnecessary' | 'deprecated';

export interface DiagnosticRange {
  startLine: number;
  startCharacter: number;
  endLine: number;
  endCharacter: number;
}

export interface DiagnosticRelatedInformation {
  uri: string;
  range: DiagnosticRange;
  message: string;
}

export interface ExtensionDiagnostic {
  range: DiagnosticRange;
  message: string;
  severity: DiagnosticSeverity;
  source?: string | undefined;
  code?: string | number | undefined;
  /** Link target for the code (`codeDescription.href`); http(s) only. */
  codeTarget?: string | undefined;
  tags: DiagnosticTag[];
  relatedInformation: DiagnosticRelatedInformation[];
}

export type DiagnosticIssueCode =
  | 'invalid-extension-id'
  | 'invalid-collection'
  | 'duplicate-collection'
  | 'unknown-collection'
  | 'collection-disposed'
  | 'invalid-uri'
  | 'invalid-diagnostic'
  | 'invalid-range'
  | 'invalid-message'
  | 'invalid-severity'
  | 'invalid-source'
  | 'invalid-code'
  | 'invalid-tag'
  | 'invalid-related-information'
  | 'invalid-operation'
  | 'too-many-collections'
  | 'too-many-uris'
  | 'too-many-diagnostics';

export interface DiagnosticIssue {
  code: DiagnosticIssueCode;
  message: string;
  entry?: string | undefined;
}

export interface DiagnosticCollectionState {
  extensionId: string;
  /** Collection name; defaults to the extension id when unnamed. */
  name: string;
  entries: { uri: string; diagnostics: ExtensionDiagnostic[] }[];
}

export interface DiagnosticsState {
  collections: DiagnosticCollectionState[];
  /** Collections disposed via the API; publishing to one is refused. */
  disposed: { extensionId: string; name: string }[];
}

const EXTENSION_ID = /^[a-z0-9][a-z0-9-]*\.[a-z0-9][a-z0-9-]*$/i;
const URI_SCHEME = /^([a-z][a-z0-9+.-]*):/i;
const MAX_POSITION = 10_000_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function issue(code: DiagnosticIssueCode, message: string, entry?: string): DiagnosticIssue {
  return entry === undefined ? { code, message } : { code, message, entry };
}

export function normalizeExtensionId(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const id = value.trim().toLowerCase();
  return EXTENSION_ID.test(id) ? id : undefined;
}

/** A URI with a scheme and no whitespace/control characters; scheme lowercased. */
export function normalizeDiagnosticUri(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const uri = value.trim();
  const hasControlOrSpace = [...uri].some((char) => {
    const code = char.charCodeAt(0);
    return code <= 0x20 || code === 0x7f;
  });
  if (uri.length === 0 || uri.length > 4_096 || hasControlOrSpace) {
    return undefined;
  }
  const match = URI_SCHEME.exec(uri);
  if (!match?.[1] || uri.length <= match[0].length) return undefined;
  return `${match[1].toLowerCase()}:${uri.slice(match[0].length)}`;
}

function position(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_POSITION
    ? value
    : undefined;
}

export function normalizeDiagnosticRange(value: unknown): DiagnosticRange | undefined {
  if (!isRecord(value)) return undefined;
  const startLine = position(value.startLine);
  const startCharacter = position(value.startCharacter);
  const endLine = position(value.endLine);
  const endCharacter = position(value.endCharacter);
  if (
    startLine === undefined ||
    startCharacter === undefined ||
    endLine === undefined ||
    endCharacter === undefined ||
    endLine < startLine ||
    (endLine === startLine && endCharacter < startCharacter)
  ) {
    return undefined;
  }
  return { startLine, startCharacter, endLine, endCharacter };
}

function normalizeSeverity(value: unknown): DiagnosticSeverity | undefined {
  if (value === undefined) return 'error';
  if (typeof value === 'number') {
    return (Object.keys(DIAGNOSTIC_SEVERITY_VALUE) as DiagnosticSeverity[]).find(
      (name) => DIAGNOSTIC_SEVERITY_VALUE[name] === value,
    );
  }
  if (typeof value === 'string') {
    const name = value.trim().toLowerCase();
    return name in DIAGNOSTIC_SEVERITY_VALUE ? (name as DiagnosticSeverity) : undefined;
  }
  return undefined;
}

function normalizeTags(value: unknown, issues: DiagnosticIssue[]): DiagnosticTag[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    issues.push(issue('invalid-tag', 'tags must be an array'));
    return [];
  }
  const tags = new Set<DiagnosticTag>();
  for (const tag of value) {
    if (tag === 1 || tag === 'unnecessary') tags.add('unnecessary');
    else if (tag === 2 || tag === 'deprecated') tags.add('deprecated');
    else issues.push(issue('invalid-tag', `unknown diagnostic tag: ${String(tag)}`));
  }
  return [...tags].sort();
}

function normalizeRelated(
  value: unknown,
  issues: DiagnosticIssue[],
): DiagnosticRelatedInformation[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    issues.push(issue('invalid-related-information', 'relatedInformation must be an array'));
    return [];
  }
  const related: DiagnosticRelatedInformation[] = [];
  for (const entry of value.slice(0, MAX_RELATED_INFORMATION)) {
    const uri = isRecord(entry) ? normalizeDiagnosticUri(entry.uri) : undefined;
    const range = isRecord(entry) ? normalizeDiagnosticRange(entry.range) : undefined;
    const message =
      isRecord(entry) && typeof entry.message === 'string' ? entry.message.trim() : '';
    if (!uri || !range || message.length === 0) {
      issues.push(
        issue('invalid-related-information', 'related information needs uri, range and message'),
      );
      continue;
    }
    related.push({ uri, range, message: message.slice(0, MAX_DIAGNOSTIC_MESSAGE_CHARS) });
  }
  return related;
}

function applySourceAndCode(
  diagnostic: ExtensionDiagnostic,
  raw: Record<string, unknown>,
  issues: DiagnosticIssue[],
): void {
  if (raw.source !== undefined) {
    const source = typeof raw.source === 'string' ? raw.source.trim() : '';
    if (source.length > 0 && source.length <= 200) diagnostic.source = source;
    else issues.push(issue('invalid-source', 'source must be a string of at most 200 chars'));
  }
  if (raw.code === undefined) return;
  const code = isRecord(raw.code) ? raw.code.value : raw.code;
  const target = isRecord(raw.code) ? raw.code.target : undefined;
  if (!((typeof code === 'string' && code.trim().length > 0) || typeof code === 'number')) {
    issues.push(issue('invalid-code', 'code must be a non-empty string or a number'));
    return;
  }
  diagnostic.code = typeof code === 'string' ? code.trim() : code;
  if (target === undefined) return;
  const uri = normalizeDiagnosticUri(target);
  if (uri && (uri.startsWith('http:') || uri.startsWith('https:'))) {
    diagnostic.codeTarget = uri;
  } else {
    issues.push(issue('invalid-code', 'code target must be an http(s) URI'));
  }
}

/**
 * Normalise one diagnostic as an extension would construct it.
 * Core fields (range, message, severity) refuse the diagnostic;
 * optional fields refuse only themselves. Every refusal is named.
 */
export function normalizeDiagnostic(raw: unknown): {
  diagnostic: ExtensionDiagnostic | undefined;
  issues: DiagnosticIssue[];
} {
  const issues: DiagnosticIssue[] = [];
  if (!isRecord(raw)) {
    return { diagnostic: undefined, issues: [issue('invalid-diagnostic', 'not an object')] };
  }
  const range = normalizeDiagnosticRange(raw.range);
  if (!range) {
    issues.push(issue('invalid-range', 'range needs ordered zero-based start/end positions'));
  }
  const message = typeof raw.message === 'string' ? raw.message.trim() : '';
  if (message.length === 0) {
    issues.push(issue('invalid-message', 'message must be a non-empty string'));
  } else if (message.length > MAX_DIAGNOSTIC_MESSAGE_CHARS) {
    issues.push(issue('invalid-message', `message exceeds ${MAX_DIAGNOSTIC_MESSAGE_CHARS} chars`));
  }
  const severity = normalizeSeverity(raw.severity);
  if (!severity) {
    issues.push(issue('invalid-severity', `unknown severity: ${String(raw.severity)}`));
  }
  if (
    !range ||
    message.length === 0 ||
    message.length > MAX_DIAGNOSTIC_MESSAGE_CHARS ||
    !severity
  ) {
    return { diagnostic: undefined, issues };
  }

  const diagnostic: ExtensionDiagnostic = {
    range,
    message,
    severity,
    tags: normalizeTags(raw.tags, issues),
    relatedInformation: normalizeRelated(raw.relatedInformation, issues),
  };
  applySourceAndCode(diagnostic, raw, issues);
  return { diagnostic, issues };
}

function collectionKey(extensionId: string, name: string): string {
  return `${extensionId}\n${name}`;
}

function collectionName(extensionId: string, value: unknown): string | undefined {
  if (value === undefined) return extensionId;
  if (typeof value !== 'string') return undefined;
  const name = value.trim();
  return name.length > 0 && name.length <= 200 ? name : undefined;
}

function normalizeEntries(
  raw: unknown,
  issues: DiagnosticIssue[],
): { uri: string; diagnostics: ExtensionDiagnostic[] }[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    issues.push(issue('invalid-collection', 'entries must be an array'));
    return [];
  }
  if (raw.length > MAX_DIAGNOSTIC_URIS_PER_COLLECTION) {
    issues.push(issue('too-many-uris', `entries exceed ${MAX_DIAGNOSTIC_URIS_PER_COLLECTION}`));
  }
  const byUri = new Map<string, ExtensionDiagnostic[]>();
  for (const entry of raw.slice(0, MAX_DIAGNOSTIC_URIS_PER_COLLECTION)) {
    const uri = isRecord(entry) ? normalizeDiagnosticUri(entry.uri) : undefined;
    if (!uri || !isRecord(entry) || !Array.isArray(entry.diagnostics)) {
      issues.push(issue('invalid-uri', 'entry needs a URI and a diagnostics array'));
      continue;
    }
    if (entry.diagnostics.length > MAX_DIAGNOSTICS_PER_URI) {
      issues.push(
        issue(
          'too-many-diagnostics',
          `diagnostics for ${uri} exceed ${MAX_DIAGNOSTICS_PER_URI}`,
          uri,
        ),
      );
    }
    const diagnostics: ExtensionDiagnostic[] = [];
    for (const rawDiagnostic of entry.diagnostics.slice(0, MAX_DIAGNOSTICS_PER_URI)) {
      const { diagnostic, issues: diagnosticIssues } = normalizeDiagnostic(rawDiagnostic);
      issues.push(...diagnosticIssues.map((found) => ({ ...found, entry: uri })));
      if (diagnostic) diagnostics.push(diagnostic);
    }
    // `set(uri, diagnostics)` replaces; an empty set clears the URI.
    if (diagnostics.length > 0) byUri.set(uri, diagnostics);
    else byUri.delete(uri);
  }
  return [...byUri.entries()]
    .map(([uri, diagnostics]) => ({ uri, diagnostics }))
    .sort((a, b) => a.uri.localeCompare(b.uri));
}

/** Parse the collections an extension set would publish, into state. */
export function parseDiagnosticCollections(raw: unknown): {
  state: DiagnosticsState;
  issues: DiagnosticIssue[];
} {
  const issues: DiagnosticIssue[] = [];
  const state: DiagnosticsState = { collections: [], disposed: [] };
  if (raw === undefined) return { state, issues };
  if (!Array.isArray(raw)) {
    return { state, issues: [issue('invalid-collection', 'collections must be an array')] };
  }
  if (raw.length > MAX_DIAGNOSTIC_COLLECTIONS) {
    issues.push(issue('too-many-collections', `collections exceed ${MAX_DIAGNOSTIC_COLLECTIONS}`));
  }
  const seen = new Set<string>();
  for (const entry of raw.slice(0, MAX_DIAGNOSTIC_COLLECTIONS)) {
    const extensionId = isRecord(entry) ? normalizeExtensionId(entry.extensionId) : undefined;
    if (!extensionId || !isRecord(entry)) {
      issues.push(issue('invalid-extension-id', 'collection needs a publisher.name extension id'));
      continue;
    }
    const name = collectionName(extensionId, entry.name);
    if (!name) {
      issues.push(issue('invalid-collection', 'collection name must be 1-200 chars', extensionId));
      continue;
    }
    const key = collectionKey(extensionId, name);
    if (seen.has(key)) {
      issues.push(issue('duplicate-collection', `duplicate collection ${name}`, extensionId));
      continue;
    }
    seen.add(key);
    state.collections.push({
      extensionId,
      name,
      entries: normalizeEntries(entry.entries, issues),
    });
  }
  state.collections.sort((a, b) =>
    collectionKey(a.extensionId, a.name).localeCompare(collectionKey(b.extensionId, b.name)),
  );
  return { state, issues };
}

export type DiagnosticOperation =
  | {
      type: 'set';
      extensionId: string;
      name?: string | undefined;
      uri: string;
      diagnostics: readonly unknown[];
    }
  | { type: 'delete'; extensionId: string; name?: string | undefined; uri: string }
  | { type: 'clear'; extensionId: string; name?: string | undefined }
  | { type: 'dispose'; extensionId: string; name?: string | undefined };

function parseOperation(raw: unknown): DiagnosticOperation | undefined {
  if (!isRecord(raw)) return undefined;
  const extensionId = normalizeExtensionId(raw.extensionId);
  if (!extensionId) return undefined;
  const name = collectionName(extensionId, raw.name);
  if (!name) return undefined;
  if (raw.type === 'clear' || raw.type === 'dispose') {
    return { type: raw.type, extensionId, name };
  }
  const uri = normalizeDiagnosticUri(raw.uri);
  if (!uri) return undefined;
  if (raw.type === 'delete') return { type: 'delete', extensionId, name, uri };
  if (raw.type === 'set' && Array.isArray(raw.diagnostics)) {
    return { type: 'set', extensionId, name, uri, diagnostics: raw.diagnostics };
  }
  return undefined;
}

/**
 * Apply `set` / `delete` / `clear` / `dispose` operations in order,
 * exactly as the collection API behaves: `set` replaces one URI (an
 * empty set removes it) and creates the collection on first use,
 * `delete` removes one URI, `clear` empties the collection, and
 * `dispose` removes it and refuses later publishing to it. The input
 * state is not mutated.
 */
export function applyDiagnosticOperations(
  input: DiagnosticsState,
  rawOperations: unknown,
): { state: DiagnosticsState; issues: DiagnosticIssue[] } {
  const issues: DiagnosticIssue[] = [];
  const state: DiagnosticsState = structuredClone(input);
  if (rawOperations === undefined) return { state, issues };
  if (!Array.isArray(rawOperations)) {
    return { state, issues: [issue('invalid-operation', 'operations must be an array')] };
  }
  for (const raw of rawOperations) {
    const operation = parseOperation(raw);
    if (!operation) {
      issues.push(issue('invalid-operation', 'operation needs a known type, extension id and URI'));
      continue;
    }
    const name = operation.name ?? operation.extensionId;
    const key = collectionKey(operation.extensionId, name);
    if (state.disposed.some((gone) => collectionKey(gone.extensionId, gone.name) === key)) {
      issues.push(
        issue('collection-disposed', `collection ${name} is disposed`, operation.extensionId),
      );
      continue;
    }
    let collection = state.collections.find(
      (found) => collectionKey(found.extensionId, found.name) === key,
    );
    if (!collection) {
      if (operation.type !== 'set') {
        issues.push(issue('unknown-collection', `no collection ${name}`, operation.extensionId));
        continue;
      }
      if (state.collections.length >= MAX_DIAGNOSTIC_COLLECTIONS) {
        issues.push(
          issue('too-many-collections', `collections exceed ${MAX_DIAGNOSTIC_COLLECTIONS}`),
        );
        continue;
      }
      collection = { extensionId: operation.extensionId, name, entries: [] };
      state.collections.push(collection);
    }
    if (operation.type === 'dispose') {
      state.collections = state.collections.filter((found) => found !== collection);
      state.disposed.push({ extensionId: operation.extensionId, name });
    } else if (operation.type === 'clear') {
      collection.entries = [];
    } else if (operation.type === 'delete') {
      collection.entries = collection.entries.filter((entry) => entry.uri !== operation.uri);
    } else {
      const entries = normalizeEntries(
        [{ uri: operation.uri, diagnostics: operation.diagnostics }],
        issues,
      );
      collection.entries = collection.entries.filter((entry) => entry.uri !== operation.uri);
      collection.entries.push(...entries);
      collection.entries.sort((a, b) => a.uri.localeCompare(b.uri));
    }
  }
  state.collections.sort((a, b) =>
    collectionKey(a.extensionId, a.name).localeCompare(collectionKey(b.extensionId, b.name)),
  );
  return { state, issues };
}

export interface ProblemsDiagnostic extends ExtensionDiagnostic {
  extensionId: string;
  collection: string;
}

export interface ProblemsFilter {
  severities?: readonly DiagnosticSeverity[] | undefined;
  /** Case-insensitive substring over message, source and code. */
  query?: string | undefined;
  uri?: string | undefined;
}

export interface ProblemsModel {
  groups: { uri: string; diagnostics: ProblemsDiagnostic[] }[];
  counts: Record<DiagnosticSeverity, number>;
  total: number;
  /** URIs carrying at least one diagnostic, before filtering. */
  files: number;
  filteredTotal: number;
}

/** The Problems-panel model: merged across collections, grouped, counted, filtered. */
export function problemsModel(state: DiagnosticsState, filter: ProblemsFilter = {}): ProblemsModel {
  const counts: Record<DiagnosticSeverity, number> = {
    error: 0,
    warning: 0,
    information: 0,
    hint: 0,
  };
  const byUri = new Map<string, ProblemsDiagnostic[]>();
  for (const collection of state.collections) {
    for (const entry of collection.entries) {
      const list = byUri.get(entry.uri) ?? [];
      for (const diagnostic of entry.diagnostics) {
        counts[diagnostic.severity] += 1;
        list.push({
          ...diagnostic,
          extensionId: collection.extensionId,
          collection: collection.name,
        });
      }
      byUri.set(entry.uri, list);
    }
  }
  const query = filter.query?.trim().toLowerCase();
  // An unnormalisable URI filter matches nothing, never everything.
  const uriFilter =
    filter.uri === undefined ? undefined : (normalizeDiagnosticUri(filter.uri) ?? filter.uri);
  let filteredTotal = 0;
  const groups: ProblemsModel['groups'] = [];
  for (const uri of [...byUri.keys()].sort((a, b) => a.localeCompare(b))) {
    if (uriFilter !== undefined && uri !== uriFilter) continue;
    const diagnostics = (byUri.get(uri) ?? [])
      .filter(
        (diagnostic) =>
          (!filter.severities || filter.severities.includes(diagnostic.severity)) &&
          (!query ||
            diagnostic.message.toLowerCase().includes(query) ||
            (diagnostic.source?.toLowerCase().includes(query) ?? false) ||
            String(diagnostic.code ?? '')
              .toLowerCase()
              .includes(query)),
      )
      .sort(
        (a, b) =>
          DIAGNOSTIC_SEVERITY_VALUE[a.severity] - DIAGNOSTIC_SEVERITY_VALUE[b.severity] ||
          a.range.startLine - b.range.startLine ||
          a.range.startCharacter - b.range.startCharacter ||
          a.extensionId.localeCompare(b.extensionId) ||
          a.message.localeCompare(b.message),
      );
    if (diagnostics.length > 0) {
      filteredTotal += diagnostics.length;
      groups.push({ uri, diagnostics });
    }
  }
  return {
    groups,
    counts,
    total: counts.error + counts.warning + counts.information + counts.hint,
    files: byUri.size,
    filteredTotal,
  };
}

export interface ExtensionDiagnosticsInput {
  collections?: unknown;
  operations?: unknown;
  filter?: ProblemsFilter | undefined;
}

/** Parse collections, apply operations, and build the Problems model. */
export function planExtensionDiagnostics(input: ExtensionDiagnosticsInput): {
  state: DiagnosticsState;
  problems: ProblemsModel;
  issues: DiagnosticIssue[];
} {
  const parsed = parseDiagnosticCollections(input.collections);
  const applied = applyDiagnosticOperations(parsed.state, input.operations);
  return {
    state: applied.state,
    problems: problemsModel(applied.state, input.filter),
    issues: [...parsed.issues, ...applied.issues],
  };
}
