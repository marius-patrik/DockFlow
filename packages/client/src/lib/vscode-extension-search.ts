/**
 * VS Code Extensions view search (§14) — pure query engine.
 *
 * Parses the search-box filter syntax (`@installed`, `@builtin`,
 * `@category:"SCM Providers"`, `tag:node`, `@id:publisher.name`,
 * `@sort:installs`, free text), serializes it back canonically, and
 * applies it to extension entries the caller already holds (installed
 * set, marketplace results, recommendations). Marketplace fetching,
 * install/enable state and recommendation sources stay with the caller:
 * every flag read here is observed state fed in, never invented.
 */

export type ExtensionSearchScope =
  | 'builtin'
  | 'deprecated'
  | 'disabled'
  | 'enabled'
  | 'featured'
  | 'installed'
  | 'popular'
  | 'recentlyPublished'
  | 'recommended'
  | 'updates'
  | 'workspaceUnsupported';

export type ExtensionSearchSort = 'installs' | 'name' | 'publishedDate' | 'rating' | 'updateDate';

export interface ExtensionSearchIssue {
  code: 'unknown-filter' | 'missing-value' | 'unknown-sort' | 'unknown-category';
  token: string;
}

export interface ExtensionSearchQuery {
  text: string;
  scopes: ExtensionSearchScope[];
  categories: string[];
  tags: string[];
  ids: string[];
  sort: ExtensionSearchSort | null;
  issues: ExtensionSearchIssue[];
}

/** Marketplace categories, canonical spelling (search accepts any case). */
export const EXTENSION_CATEGORIES = [
  'AI',
  'Azure',
  'Chat',
  'Data Science',
  'Debuggers',
  'Extension Packs',
  'Education',
  'Formatters',
  'Keymaps',
  'Language Packs',
  'Linters',
  'Machine Learning',
  'Notebooks',
  'Programming Languages',
  'SCM Providers',
  'Snippets',
  'Testing',
  'Themes',
  'Visualization',
  'Other',
] as const;

const SCOPES: readonly ExtensionSearchScope[] = [
  'builtin',
  'deprecated',
  'disabled',
  'enabled',
  'featured',
  'installed',
  'popular',
  'recentlyPublished',
  'recommended',
  'updates',
  'workspaceUnsupported',
];

const SORTS: readonly ExtensionSearchSort[] = [
  'installs',
  'name',
  'publishedDate',
  'rating',
  'updateDate',
];

/** `@outdated` is the older spelling of the `@updates` scope. */
const SCOPE_ALIASES: Record<string, ExtensionSearchScope> = { outdated: 'updates' };

/** Split on whitespace, keeping `"quoted values"` (with `\"` escapes) whole. */
function tokenize(input: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < input.length; i++) {
    const char = input[i] as string;
    if (quoted && char === '\\' && input[i + 1] === '"') {
      current += '"';
      i++;
    } else if (char === '"') {
      quoted = !quoted;
      current += char;
    } else if (!quoted && /\s/.test(char)) {
      if (current) tokens.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  if (current) tokens.push(current);
  return tokens;
}

function unquote(value: string): string {
  return value.length >= 2 && value.startsWith('"') && value.endsWith('"')
    ? value.slice(1, -1)
    : value;
}

function canonicalCategory(value: string): string | null {
  const lower = value.toLowerCase();
  return EXTENSION_CATEGORIES.find((category) => category.toLowerCase() === lower) ?? null;
}

function pushUnique<T>(list: T[], value: T): void {
  if (!list.includes(value)) list.push(value);
}

/** Apply a `name:value` filter; returns false when `name` is not one. */
function applyValueFilter(
  query: ExtensionSearchQuery,
  name: string,
  value: string | undefined,
  token: string,
): boolean {
  if (name !== 'category' && name !== 'tag' && name !== 'id' && name !== 'sort') return false;
  if (!value) {
    query.issues.push({ code: 'missing-value', token });
  } else if (name === 'category') {
    const category = canonicalCategory(value);
    if (category) pushUnique(query.categories, category);
    else query.issues.push({ code: 'unknown-category', token });
  } else if (name === 'tag') {
    pushUnique(query.tags, value);
  } else if (name === 'id') {
    pushUnique(query.ids, value.toLowerCase());
  } else {
    const sort = SORTS.find((candidate) => candidate.toLowerCase() === value.toLowerCase());
    if (sort) query.sort = sort;
    else query.issues.push({ code: 'unknown-sort', token });
  }
  return true;
}

export function parseExtensionSearchQuery(input: string): ExtensionSearchQuery {
  const query: ExtensionSearchQuery = {
    text: '',
    scopes: [],
    categories: [],
    tags: [],
    ids: [],
    sort: null,
    issues: [],
  };
  const textTerms: string[] = [];
  for (const token of tokenize(input)) {
    const filter = /^@?([A-Za-z]+)(?::(.*))?$/.exec(token);
    const isFilterToken = token.startsWith('@') || /^(category|tag):/i.test(token);
    if (!isFilterToken || !filter) {
      textTerms.push(unquote(token));
      continue;
    }
    const name = (filter[1] as string).toLowerCase();
    const rawValue = filter[2];
    const value = rawValue === undefined ? undefined : unquote(rawValue);
    const scope =
      SCOPES.find((candidate) => candidate.toLowerCase() === name) ?? SCOPE_ALIASES[name];
    if (scope && value === undefined) {
      pushUnique(query.scopes, scope);
    } else if (!applyValueFilter(query, name, value, token)) {
      query.issues.push({ code: 'unknown-filter', token });
    }
  }
  query.text = textTerms.join(' ');
  return query;
}

function quoteIfNeeded(value: string): string {
  return /[\s"]/.test(value) ? `"${value.replaceAll('"', '\\"')}"` : value;
}

/** Canonical search-box string; parsing it yields the same query (sans issues). */
export function serializeExtensionSearchQuery(query: ExtensionSearchQuery): string {
  const parts: string[] = [
    ...query.scopes.map((scope) => `@${scope}`),
    ...query.ids.map((id) => `@id:${id}`),
    ...query.categories.map((category) => `category:${quoteIfNeeded(category)}`),
    ...query.tags.map((tag) => `tag:${quoteIfNeeded(tag)}`),
  ];
  if (query.sort) parts.push(`@sort:${query.sort}`);
  if (query.text) parts.push(query.text);
  return parts.join(' ');
}

/** Filter/sort suggestions for a partial `@…` token, as the search box offers. */
export function extensionSearchSuggestions(partial: string): string[] {
  const all = [
    ...SCOPES.map((scope) => `@${scope}`),
    '@id:',
    ...EXTENSION_CATEGORIES.map((category) => `@category:${quoteIfNeeded(category)}`),
    '@tag:',
    ...SORTS.map((sort) => `@sort:${sort}`),
  ];
  const lower = partial.toLowerCase().replaceAll('"', '');
  return all.filter((suggestion) => suggestion.toLowerCase().replaceAll('"', '').startsWith(lower));
}

export interface ExtensionSearchEntry {
  id: string;
  name: string;
  publisher?: string;
  description?: string;
  categories?: readonly string[];
  tags?: readonly string[];
  installed?: boolean;
  builtin?: boolean;
  enabled?: boolean;
  deprecated?: boolean;
  featured?: boolean;
  popular?: boolean;
  recommended?: boolean;
  recentlyPublished?: boolean;
  updateAvailable?: boolean;
  workspaceSupported?: boolean;
  installs?: number;
  rating?: number;
  publishedAt?: string;
  updatedAt?: string;
}

function matchesScope(entry: ExtensionSearchEntry, scope: ExtensionSearchScope): boolean {
  switch (scope) {
    case 'builtin':
      return entry.builtin === true;
    case 'deprecated':
      return entry.installed === true && entry.deprecated === true;
    case 'disabled':
      return entry.installed === true && entry.enabled === false;
    case 'enabled':
      return entry.installed === true && entry.enabled !== false;
    case 'featured':
      return entry.featured === true;
    case 'installed':
      return entry.installed === true;
    case 'popular':
      return entry.popular === true;
    case 'recentlyPublished':
      return entry.recentlyPublished === true;
    case 'recommended':
      return entry.recommended === true;
    case 'updates':
      return entry.installed === true && entry.updateAvailable === true;
    case 'workspaceUnsupported':
      return entry.workspaceSupported === false;
  }
}

function matchesText(entry: ExtensionSearchEntry, text: string): boolean {
  const haystack = [
    entry.id,
    entry.name,
    entry.publisher ?? '',
    entry.description ?? '',
    ...(entry.categories ?? []),
    ...(entry.tags ?? []),
  ]
    .join(' ')
    .toLowerCase();
  return text
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => haystack.includes(term));
}

function dateValue(value: string | undefined): number {
  const parsed = value === undefined ? Number.NaN : Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function compareEntries(
  sort: ExtensionSearchSort,
  a: ExtensionSearchEntry,
  b: ExtensionSearchEntry,
): number {
  let primary = 0;
  switch (sort) {
    case 'installs':
      primary = (b.installs ?? 0) - (a.installs ?? 0);
      break;
    case 'rating':
      primary = (b.rating ?? 0) - (a.rating ?? 0);
      break;
    case 'publishedDate':
      primary = dateValue(b.publishedAt) - dateValue(a.publishedAt);
      break;
    case 'updateDate':
      primary = dateValue(b.updatedAt) - dateValue(a.updatedAt);
      break;
    case 'name':
      primary = 0;
      break;
  }
  return primary || a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
}

/**
 * Apply a parsed (or raw) query: every scope/category/tag/id and every
 * free-text term must match (AND, as combined filters behave in VS Code);
 * `@sort:` orders the result, otherwise caller order is preserved.
 */
export function filterExtensions<T extends ExtensionSearchEntry>(
  entries: readonly T[],
  query: ExtensionSearchQuery | string,
): T[] {
  const parsed = typeof query === 'string' ? parseExtensionSearchQuery(query) : query;
  const matched = entries.filter(
    (entry) =>
      parsed.scopes.every((scope) => matchesScope(entry, scope)) &&
      parsed.categories.every((category) =>
        (entry.categories ?? []).some(
          (candidate) => candidate.toLowerCase() === category.toLowerCase(),
        ),
      ) &&
      parsed.tags.every((tag) =>
        (entry.tags ?? []).some((candidate) => candidate.toLowerCase() === tag.toLowerCase()),
      ) &&
      parsed.ids.every((id) => entry.id.toLowerCase() === id) &&
      matchesText(entry, parsed.text),
  );
  return parsed.sort
    ? matched.sort((a, b) => compareEntries(parsed.sort as ExtensionSearchSort, a, b))
    : matched;
}
