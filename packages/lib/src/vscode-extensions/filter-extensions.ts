import type {
  ExtensionSearchQuery,
  ExtensionSearchScope,
  SearchableExtension,
} from './extension-search-types';
import { parseExtensionSearchQuery } from './parse-extension-search-query';

function inScope(extension: SearchableExtension, scope: ExtensionSearchScope): boolean {
  switch (scope) {
    case 'installed':
      return extension.installed === true;
    case 'builtin':
      return extension.builtin === true;
    case 'recommended':
      return extension.recommended === true;
    case 'updates':
      return extension.updateAvailable === true;
    case 'disabled':
      return extension.installed === true && extension.disabled === true;
    case 'enabled':
      return extension.installed === true && extension.disabled !== true;
  }
}

function matches(extension: SearchableExtension, query: ExtensionSearchQuery) {
  if (!query.scopes.every((scope) => inScope(extension, scope))) return false;
  if (query.extensionIds.length > 0 && !query.extensionIds.includes(extension.id.toLowerCase())) {
    return false;
  }
  const categories = (extension.categories ?? []).map((value) => value.toLowerCase());
  if (
    query.categories.length > 0 &&
    !query.categories.some((value) => categories.includes(value))
  ) {
    return false;
  }
  const tags = (extension.tags ?? []).map((value) => value.toLowerCase());
  if (query.tags.length > 0 && !query.tags.some((value) => tags.includes(value))) {
    return false;
  }
  const haystack = [
    extension.id,
    extension.name,
    extension.displayName ?? '',
    extension.description ?? '',
    extension.publisher,
  ]
    .join('\n')
    .toLowerCase();
  return query.textTerms.every((term) => haystack.includes(term.toLowerCase()));
}

function dateValue(value: string | undefined): number {
  const parsed = value === undefined ? Number.NaN : Date.parse(value);
  return Number.isNaN(parsed) ? Number.NEGATIVE_INFINITY : parsed;
}

function compare(
  a: SearchableExtension,
  b: SearchableExtension,
  query: ExtensionSearchQuery,
): number {
  switch (query.sort) {
    case 'installs':
      return (b.installs ?? -1) - (a.installs ?? -1);
    case 'rating':
      return (b.rating ?? -1) - (a.rating ?? -1);
    case 'name':
      return (a.displayName ?? a.name).localeCompare(b.displayName ?? b.name);
    case 'updateDate': {
      const diff = dateValue(b.updatedAt) - dateValue(a.updatedAt);
      return Number.isNaN(diff) ? 0 : diff;
    }
    case 'publishedDate': {
      const diff = dateValue(b.publishedAt) - dateValue(a.publishedAt);
      return Number.isNaN(diff) ? 0 : diff;
    }
    case 'default':
      return 0;
  }
}

/**
 * Apply an Extensions search query (raw string or pre-parsed) to a list:
 * scopes and qualifier kinds combine with AND, repeated values of one
 * qualifier with OR, every free-text term must appear (case-insensitive
 * substring over id/name/display name/description/publisher). Returns a
 * new array; `@sort:` orders are stable, missing sort values last.
 */
export function filterExtensions<T extends SearchableExtension>(
  extensions: readonly T[],
  query: string | ExtensionSearchQuery,
): T[] {
  const parsed = typeof query === 'string' ? parseExtensionSearchQuery(query) : query;
  return extensions
    .filter((extension) => matches(extension, parsed))
    .sort((a, b) => compare(a, b, parsed));
}
