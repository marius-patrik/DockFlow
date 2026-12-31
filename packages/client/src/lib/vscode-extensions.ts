/**
 * VS Code extensions parity (§14, PLAN row 49): the pure engine
 * behind workspace recommendations (`.vscode/extensions.json`) and
 * the Extensions view search box (`@installed`, `@recommended`,
 * `@builtin`, `@updates`, `@enabled`, `@disabled`,
 * `@category:<name>`, `@sort:<key>` plus free text).
 *
 * Pure and shared client/server. There is no extension host and no
 * marketplace client yet: nothing here installs, updates or runs an
 * extension — it parses, validates and resolves recommendation and
 * query data so those surfaces have one canonical contract.
 *
 * Fail-closed with named issues: a malformed extension id, a
 * duplicate, an id that is both recommended and unwanted, or an
 * unknown `@filter` is reported by name, never silently dropped or
 * guessed at. Extension ids are case-insensitive
 * (`publisher.name`, optionally pinned `publisher.name@1.2.3`) and
 * normalise to lowercase; the pinned version is preserved verbatim.
 */

export interface ExtensionId {
  /** Normalised `publisher.name`, lowercase. */
  id: string;
  publisher: string;
  name: string;
  /** Pinned version from `publisher.name@1.2.3`, when present. */
  version?: string | undefined;
}

export interface ExtensionsFile {
  recommendations: ExtensionId[];
  unwantedRecommendations: ExtensionId[];
}

export interface ExtensionsIssue {
  code:
    | 'not-an-object'
    | 'invalid-id'
    | 'duplicate-id'
    | 'conflicting-id'
    | 'unknown-key'
    | 'unknown-filter'
    | 'invalid-sort';
  message: string;
  /** The offending entry/filter text, when known. */
  entry?: string | undefined;
}

// Publisher and name: alphanumeric segments joined by single dashes,
// as the marketplace requires (no leading/trailing/double dashes).
const SEGMENT = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// Pinned version: semver core with optional prerelease/build parts.
const VERSION =
  /^\d+\.\d+\.\d+(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

/** Parse `publisher.name[@version]`; `undefined` when malformed. */
export function parseExtensionId(raw: unknown): ExtensionId | undefined {
  if (typeof raw !== 'string') return undefined;
  const text = raw.trim();
  const at = text.lastIndexOf('@');
  const base = at > 0 ? text.slice(0, at) : text;
  const version = at > 0 ? text.slice(at + 1) : undefined;
  if (version !== undefined && !VERSION.test(version)) return undefined;
  const dot = base.indexOf('.');
  if (dot <= 0 || dot !== base.lastIndexOf('.')) return undefined;
  const publisher = base.slice(0, dot).toLowerCase();
  const name = base.slice(dot + 1).toLowerCase();
  if (!SEGMENT.test(publisher) || !SEGMENT.test(name)) return undefined;
  return { id: `${publisher}.${name}`, publisher, name, version };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function parseIdList(raw: unknown, listName: string, issues: ExtensionsIssue[]): ExtensionId[] {
  const out: ExtensionId[] = [];
  const seen = new Set<string>();
  for (const entry of Array.isArray(raw) ? raw : []) {
    const parsed = parseExtensionId(entry);
    if (!parsed) {
      issues.push({
        code: 'invalid-id',
        message: `${listName} entry is not a valid publisher.name[@version] id: ${JSON.stringify(entry)}`,
        entry: typeof entry === 'string' ? entry : undefined,
      });
      continue;
    }
    if (seen.has(parsed.id)) {
      issues.push({
        code: 'duplicate-id',
        message: `${listName} lists "${parsed.id}" more than once`,
        entry: parsed.id,
      });
      continue;
    }
    seen.add(parsed.id);
    out.push(parsed);
  }
  return out;
}

/** Parse and validate a `.vscode/extensions.json` payload. */
export function parseExtensionsFile(raw: unknown): {
  file: ExtensionsFile;
  issues: ExtensionsIssue[];
} {
  const issues: ExtensionsIssue[] = [];
  if (!isRecord(raw)) {
    issues.push({ code: 'not-an-object', message: 'extensions.json must be a JSON object' });
    return { file: { recommendations: [], unwantedRecommendations: [] }, issues };
  }
  for (const key of Object.keys(raw)) {
    if (key !== 'recommendations' && key !== 'unwantedRecommendations') {
      issues.push({
        code: 'unknown-key',
        message: `extensions.json key "${key}" is not recommendations/unwantedRecommendations`,
        entry: key,
      });
    }
  }
  const recommendations = parseIdList(raw.recommendations, 'recommendations', issues);
  const unwantedRecommendations = parseIdList(
    raw.unwantedRecommendations,
    'unwantedRecommendations',
    issues,
  );
  const unwanted = new Set(unwantedRecommendations.map((entry) => entry.id));
  for (const entry of recommendations) {
    if (unwanted.has(entry.id)) {
      issues.push({
        code: 'conflicting-id',
        message: `"${entry.id}" is both recommended and unwanted`,
        entry: entry.id,
      });
    }
  }
  // A conflicting id is never offered for install: unwanted wins.
  return {
    file: {
      recommendations: recommendations.filter((entry) => !unwanted.has(entry.id)),
      unwantedRecommendations,
    },
    issues,
  };
}

export interface InstalledExtension {
  id: string;
  version?: string | undefined;
  enabled?: boolean | undefined;
}

export interface RecommendationResolution {
  /** Recommended, not installed: offer these (empty when ignored). */
  toInstall: ExtensionId[];
  /** Recommended and already installed at an acceptable version. */
  satisfied: ExtensionId[];
  /** Recommended with a pinned version, installed at another one. */
  versionMismatch: Array<{ recommended: ExtensionId; installedVersion?: string | undefined }>;
  /** Installed but listed as unwanted in this workspace. */
  unwantedInstalled: ExtensionId[];
  /** Would be offered, suppressed by extensions.ignoreRecommendations. */
  suppressed: ExtensionId[];
}

/**
 * Resolve workspace recommendations against the installed set.
 * `installed` entries are `publisher.name[@version]` strings or
 * `{ id, version }` records; malformed installed entries are ignored
 * here (they are not this workspace file's fault) — validation of
 * the file itself happens in `parseExtensionsFile`.
 */
export function resolveRecommendations(
  file: ExtensionsFile,
  installed: ReadonlyArray<string | InstalledExtension>,
  options: { ignoreRecommendations?: boolean | undefined } = {},
): RecommendationResolution {
  const installedById = new Map<string, string | undefined>();
  for (const entry of installed) {
    const parsed =
      typeof entry === 'string'
        ? parseExtensionId(entry)
        : parseExtensionId(entry.version ? `${entry.id}@${entry.version}` : entry.id);
    if (parsed) installedById.set(parsed.id, parsed.version);
  }
  const resolution: RecommendationResolution = {
    toInstall: [],
    satisfied: [],
    versionMismatch: [],
    unwantedInstalled: [],
    suppressed: [],
  };
  for (const entry of file.recommendations) {
    if (!installedById.has(entry.id)) {
      (options.ignoreRecommendations ? resolution.suppressed : resolution.toInstall).push(entry);
    } else if (entry.version && installedById.get(entry.id) !== entry.version) {
      resolution.versionMismatch.push({
        recommended: entry,
        installedVersion: installedById.get(entry.id),
      });
    } else {
      resolution.satisfied.push(entry);
    }
  }
  for (const entry of file.unwantedRecommendations) {
    if (installedById.has(entry.id)) resolution.unwantedInstalled.push(entry);
  }
  return resolution;
}

export type ExtensionsSort = 'relevance' | 'installs' | 'rating' | 'name';

export interface ExtensionsQuery {
  installed: boolean;
  recommended: boolean;
  builtin: boolean;
  updates: boolean;
  enabled: boolean;
  disabled: boolean;
  category?: string | undefined;
  sort: ExtensionsSort;
  /** Remaining free-text search terms, lowercased. */
  text: string;
}

const FLAG_FILTERS = [
  'installed',
  'recommended',
  'builtin',
  'updates',
  'enabled',
  'disabled',
] as const;
const SORTS: readonly ExtensionsSort[] = ['relevance', 'installs', 'rating', 'name'];

/**
 * Parse an Extensions view query: `@flag` filters,
 * `@category:<name>` / `@category:"<name with spaces>"`,
 * `@sort:installs|rating|name`, and free text. Unknown filters and
 * sort keys are named issues; the rest of the query still parses.
 */
export function parseExtensionsQuery(raw: string): {
  query: ExtensionsQuery;
  issues: ExtensionsIssue[];
} {
  const issues: ExtensionsIssue[] = [];
  const query: ExtensionsQuery = {
    installed: false,
    recommended: false,
    builtin: false,
    updates: false,
    enabled: false,
    disabled: false,
    sort: 'relevance',
    text: '',
  };
  const textParts: string[] = [];
  const tokens = raw.match(/@category:"[^"]*"|\S+/g) ?? [];
  for (const token of tokens) {
    if (!token.startsWith('@')) {
      textParts.push(token.toLowerCase());
      continue;
    }
    const body = token.slice(1);
    const colon = body.indexOf(':');
    const key = (colon === -1 ? body : body.slice(0, colon)).toLowerCase();
    const value = colon === -1 ? undefined : body.slice(colon + 1).replace(/^"|"$/g, '');
    if ((FLAG_FILTERS as readonly string[]).includes(key) && value === undefined) {
      query[key as (typeof FLAG_FILTERS)[number]] = true;
    } else if (key === 'category' && value) {
      query.category = value.toLowerCase();
    } else if (key === 'sort' && value) {
      const sort = value.toLowerCase() as ExtensionsSort;
      if (SORTS.includes(sort)) query.sort = sort;
      else
        issues.push({
          code: 'invalid-sort',
          message: `@sort:${value} is not one of ${SORTS.join('/')}`,
          entry: token,
        });
    } else {
      issues.push({
        code: 'unknown-filter',
        message: `unknown Extensions filter "${token}"`,
        entry: token,
      });
    }
  }
  query.text = textParts.join(' ');
  return { query, issues };
}

export interface ExtensionCatalogueEntry {
  id: string;
  displayName?: string | undefined;
  description?: string | undefined;
  categories?: string[] | undefined;
  installed?: boolean | undefined;
  builtin?: boolean | undefined;
  enabled?: boolean | undefined;
  updateAvailable?: boolean | undefined;
  recommended?: boolean | undefined;
  installs?: number | undefined;
  rating?: number | undefined;
}

function matchesQuery(
  entry: ExtensionCatalogueEntry,
  query: ExtensionsQuery,
  terms: string[],
): boolean {
  if (query.installed && !entry.installed) return false;
  if (query.recommended && !entry.recommended) return false;
  if (query.builtin && !entry.builtin) return false;
  if (query.updates && !entry.updateAvailable) return false;
  if (query.enabled && !(entry.installed && entry.enabled !== false)) return false;
  if (query.disabled && !(entry.installed && entry.enabled === false)) return false;
  if (
    query.category &&
    !(entry.categories ?? []).some((category) => category.toLowerCase() === query.category)
  )
    return false;
  if (terms.length === 0) return true;
  const haystack =
    `${entry.id} ${entry.displayName ?? ''} ${entry.description ?? ''}`.toLowerCase();
  return terms.every((term) => haystack.includes(term));
}

/** Apply a parsed Extensions query to catalogue entries. */
export function filterExtensions(
  entries: readonly ExtensionCatalogueEntry[],
  query: ExtensionsQuery,
): ExtensionCatalogueEntry[] {
  const terms = query.text.split(/\s+/).filter(Boolean);
  const matched = entries.filter((entry) => matchesQuery(entry, query, terms));
  switch (query.sort) {
    case 'installs':
      return [...matched].sort((a, b) => (b.installs ?? 0) - (a.installs ?? 0));
    case 'rating':
      return [...matched].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    case 'name':
      return [...matched].sort((a, b) =>
        (a.displayName ?? a.id).localeCompare(b.displayName ?? b.id),
      );
    default:
      return matched;
  }
}
