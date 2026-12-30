import type {
  ExtensionSearchQuery,
  ExtensionSearchScope,
  ExtensionSearchSort,
} from './extension-search-types';

const SCOPES: ReadonlySet<string> = new Set([
  'installed',
  'builtin',
  'recommended',
  'updates',
  'disabled',
  'enabled',
]);

const SORTS: ReadonlySet<string> = new Set([
  'installs',
  'rating',
  'name',
  'updateDate',
  'publishedDate',
]);

/**
 * Split on whitespace, keeping `"quoted phrases"` (and a qualifier value
 * like `@category:"Programming Languages"`) as one token. An unterminated
 * quote runs to the end of the input rather than failing the search.
 */
function tokenize(input: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quoted = false;
  for (const char of input) {
    if (char === '"') {
      quoted = !quoted;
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

/**
 * Parse an Extensions search-box query. Recognised `@scope` and
 * `@qualifier:value` tokens become structure; anything else — including
 * an unknown `@word` — is a free-text term, so a typo narrows the search
 * visibly instead of silently widening it. Repeated scopes/qualifiers
 * dedupe; a later `@sort:` replaces an earlier one.
 */
function pushUnique<T>(list: T[], value: T): void {
  if (!list.includes(value)) list.push(value);
}

export function parseExtensionSearchQuery(input: string): ExtensionSearchQuery {
  const query: ExtensionSearchQuery = {
    scopes: [],
    categories: [],
    tags: [],
    extensionIds: [],
    sort: 'default',
    textTerms: [],
  };
  for (const token of tokenize(input)) {
    const qualifier = /^@([A-Za-z]+):(.+)$/.exec(token);
    const key = qualifier?.[1];
    const rawValue = qualifier?.[2];
    if (key !== undefined && rawValue !== undefined) {
      const value = rawValue.toLowerCase();
      switch (key.toLowerCase()) {
        case 'category':
          pushUnique(query.categories, value);
          continue;
        case 'tag':
          pushUnique(query.tags, value);
          continue;
        case 'ext':
        case 'id':
          pushUnique(query.extensionIds, value);
          continue;
        case 'sort': {
          // Sort names are camelCase (`updateDate`); match case-insensitively
          // but store the canonical spelling.
          const canonical = [...SORTS].find((sort) => sort.toLowerCase() === value);
          if (canonical) {
            query.sort = canonical as ExtensionSearchSort;
            continue;
          }
          break;
        }
        default:
          break;
      }
      query.textTerms.push(token);
      continue;
    }
    const scope = token.startsWith('@') ? token.slice(1).toLowerCase() : '';
    if (SCOPES.has(scope)) {
      const canonical = scope as ExtensionSearchScope;
      pushUnique(query.scopes, canonical);
    } else {
      query.textTerms.push(token);
    }
  }
  return query;
}
