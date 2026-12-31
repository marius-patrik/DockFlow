/**
 * Loaded scripts (VS Code parity §12, PLAN 45): the model behind the
 * Run and Debug view's loaded-scripts section — the sources a debug
 * adapter reports as loaded, kept current from loaded-source events
 * (new / changed / removed), grouped by origin for display, filtered
 * by search text, and resolved to an open target (a file on disk, or
 * content fetched from the adapter by source reference). Pure,
 * shared client/server; wiring to a debug adapter and rendering the
 * section remain.
 *
 * Fail-closed with named issues: a source with no name, a negative or
 * non-integer source reference, or neither a path nor a positive
 * source reference (nothing to open) is reported, never silently
 * listed as openable. Identity is the source reference when positive
 * (adapter-owned content), otherwise the path, otherwise the name —
 * the same identity an event uses to change or remove an entry.
 */

export type LoadedSourcePresentation = 'normal' | 'emphasize' | 'deemphasize';

export interface LoadedSource {
  /** Display name, e.g. 'main.js' or '<node_internals>/internal/main'. */
  name: string;
  /** Path on disk, when the source is a real file. */
  path?: string | undefined;
  /**
   * Adapter source reference: > 0 means content must be fetched from
   * the adapter; 0/undefined means the path (if any) is authoritative.
   */
  sourceReference?: number | undefined;
  /** Where the source came from, e.g. 'program', 'module', 'internal'. */
  origin?: string | undefined;
  presentationHint?: LoadedSourcePresentation | undefined;
}

export interface LoadedSourceIssue {
  code:
    | 'missing-name'
    | 'invalid-source-reference'
    | 'not-openable'
    | 'unknown-removal'
    | 'duplicate-source';
  /** Identity key of the offending source, when one can be formed. */
  key: string;
  message: string;
}

export type LoadedSourceEventReason = 'new' | 'changed' | 'removed';

export interface LoadedSourceEvent {
  reason: LoadedSourceEventReason;
  source: LoadedSource;
}

/** Stable identity: adapter reference wins, then path, then name. */
export function loadedSourceKey(source: LoadedSource): string {
  if (
    source.sourceReference !== undefined &&
    Number.isInteger(source.sourceReference) &&
    source.sourceReference > 0
  ) {
    return `ref:${source.sourceReference}`;
  }
  if (source.path !== undefined && source.path !== '') {
    return `path:${source.path}`;
  }
  return `name:${source.name}`;
}

export function validateLoadedSource(source: LoadedSource): LoadedSourceIssue[] {
  const issues: LoadedSourceIssue[] = [];
  const key = loadedSourceKey(source);
  if (source.name.trim() === '') {
    issues.push({ code: 'missing-name', key, message: 'Loaded source has no name.' });
  }
  if (
    source.sourceReference !== undefined &&
    (!Number.isInteger(source.sourceReference) || source.sourceReference < 0)
  ) {
    issues.push({
      code: 'invalid-source-reference',
      key,
      message: `Source reference ${source.sourceReference} is not a non-negative integer.`,
    });
  }
  const hasPath = source.path !== undefined && source.path !== '';
  const hasReference =
    source.sourceReference !== undefined &&
    Number.isInteger(source.sourceReference) &&
    source.sourceReference > 0;
  if (!hasPath && !hasReference) {
    issues.push({
      code: 'not-openable',
      key,
      message: `Loaded source '${source.name}' has neither a path nor a source reference.`,
    });
  }
  return issues;
}

function isUsable(source: LoadedSource): boolean {
  return validateLoadedSource(source).every((issue) => issue.code === 'not-openable');
}

/**
 * Replace the whole list from an adapter snapshot. Later duplicates of
 * the same identity win and are reported; unusable entries (no name,
 * invalid reference) are dropped with their issues, while merely
 * not-openable entries stay listed (VS Code shows them, greyed).
 */
export function loadedSourcesFromSnapshot(snapshot: readonly LoadedSource[]): {
  sources: LoadedSource[];
  issues: LoadedSourceIssue[];
} {
  const byKey = new Map<string, LoadedSource>();
  const issues: LoadedSourceIssue[] = [];
  for (const source of snapshot) {
    issues.push(...validateLoadedSource(source));
    if (!isUsable(source)) continue;
    const key = loadedSourceKey(source);
    if (byKey.has(key)) {
      issues.push({
        code: 'duplicate-source',
        key,
        message: `Duplicate loaded source '${source.name}' in snapshot; last one wins.`,
      });
    }
    byKey.set(key, source);
  }
  return { sources: [...byKey.values()], issues };
}

/**
 * Apply one loaded-source event immutably. 'new' and 'changed' upsert
 * by identity (a 'changed' for an unknown identity inserts, matching
 * adapters that only send changed); 'removed' deletes by identity and
 * reports an unknown removal instead of pretending it happened.
 */
export function applyLoadedSourceEvent(
  sources: readonly LoadedSource[],
  event: LoadedSourceEvent,
): { sources: LoadedSource[]; issues: LoadedSourceIssue[] } {
  const key = loadedSourceKey(event.source);
  if (event.reason === 'removed') {
    if (!sources.some((source) => loadedSourceKey(source) === key)) {
      return {
        sources: [...sources],
        issues: [
          {
            code: 'unknown-removal',
            key,
            message: `Removal of unknown loaded source '${event.source.name}'.`,
          },
        ],
      };
    }
    return {
      sources: sources.filter((source) => loadedSourceKey(source) !== key),
      issues: [],
    };
  }
  const issues = validateLoadedSource(event.source);
  if (!isUsable(event.source)) {
    return { sources: [...sources], issues };
  }
  const index = sources.findIndex((source) => loadedSourceKey(source) === key);
  if (index === -1) {
    return { sources: [...sources, event.source], issues };
  }
  const next = [...sources];
  next[index] = event.source;
  return { sources: next, issues };
}

const PRESENTATION_RANK: Record<LoadedSourcePresentation, number> = {
  emphasize: 0,
  normal: 1,
  deemphasize: 2,
};

function compareSources(a: LoadedSource, b: LoadedSource): number {
  const rank =
    PRESENTATION_RANK[a.presentationHint ?? 'normal'] -
    PRESENTATION_RANK[b.presentationHint ?? 'normal'];
  if (rank !== 0) return rank;
  const byName = a.name.localeCompare(b.name);
  if (byName !== 0) return byName;
  return loadedSourceKey(a).localeCompare(loadedSourceKey(b));
}

export interface LoadedSourceGroup {
  origin: string;
  sources: LoadedSource[];
}

/**
 * Group for display: origin groups in alphabetical order with the
 * default 'program' group first, sources inside a group ordered
 * emphasised, then normal, then de-emphasised, each by name.
 */
export function groupLoadedSources(sources: readonly LoadedSource[]): LoadedSourceGroup[] {
  const groups = new Map<string, LoadedSource[]>();
  for (const source of sources) {
    const origin = source.origin?.trim() ? source.origin.trim() : 'program';
    const group = groups.get(origin);
    if (group) group.push(source);
    else groups.set(origin, [source]);
  }
  return [...groups.entries()]
    .map(([origin, group]) => ({ origin, sources: [...group].sort(compareSources) }))
    .sort((a, b) => {
      if (a.origin === 'program') return -1;
      if (b.origin === 'program') return 1;
      return a.origin.localeCompare(b.origin);
    });
}

/**
 * Search filter: every whitespace-separated token must appear
 * (case-insensitively) in the name, path or origin. Empty query
 * returns everything, order preserved.
 */
export function filterLoadedSources(
  sources: readonly LoadedSource[],
  query: string,
): LoadedSource[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [...sources];
  return sources.filter((source) => {
    const haystack = [source.name, source.path ?? '', source.origin ?? ''].join('\n').toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
}

export type LoadedSourceOpenTarget =
  | { kind: 'file'; path: string }
  | { kind: 'adapter'; sourceReference: number; name: string }
  | { kind: 'refused'; issue: LoadedSourceIssue };

/**
 * Where opening a loaded source goes: a positive source reference
 * means the adapter owns the content (fetch it), otherwise the path
 * is opened as a file. Neither is a named refusal, never a guess.
 */
export function resolveLoadedSourceOpenTarget(source: LoadedSource): LoadedSourceOpenTarget {
  const issues = validateLoadedSource(source);
  const fatal = issues.find((issue) => issue.code !== 'not-openable');
  if (fatal) return { kind: 'refused', issue: fatal };
  if (
    source.sourceReference !== undefined &&
    Number.isInteger(source.sourceReference) &&
    source.sourceReference > 0
  ) {
    return { kind: 'adapter', sourceReference: source.sourceReference, name: source.name };
  }
  if (source.path !== undefined && source.path !== '') {
    return { kind: 'file', path: source.path };
  }
  const issue = issues.find((candidate) => candidate.code === 'not-openable');
  return {
    kind: 'refused',
    issue: issue ?? {
      code: 'not-openable',
      key: loadedSourceKey(source),
      message: `Loaded source '${source.name}' cannot be opened.`,
    },
  };
}

export function loadedSourceCounts(sources: readonly LoadedSource[]): {
  total: number;
  files: number;
  adapterOwned: number;
  notOpenable: number;
} {
  let files = 0;
  let adapterOwned = 0;
  let notOpenable = 0;
  for (const source of sources) {
    const target = resolveLoadedSourceOpenTarget(source);
    if (target.kind === 'file') files += 1;
    else if (target.kind === 'adapter') adapterOwned += 1;
    else notOpenable += 1;
  }
  return { total: sources.length, files, adapterOwned, notOpenable };
}
