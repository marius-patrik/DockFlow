/**
 * Extensions view search (§14 of the VS Code requirements): the query
 * language typed into the Extensions search box — `@installed`,
 * `@recommended`, `@builtin`, `@updates`, `@category:…`, `@tag:…`,
 * `@ext:publisher.name`, `@sort:…` plus free text — parsed and applied
 * as a pure engine. The view/marketplace layers own fetching and
 * rendering; this module owns only what a query means.
 */

/** Lifecycle scopes a query can restrict to; several combine with AND. */
export type ExtensionSearchScope =
  'installed' | 'builtin' | 'recommended' | 'updates' | 'disabled' | 'enabled';

/** `@sort:` orders; `default` preserves the caller's (relevance) order. */
export type ExtensionSearchSort =
  'default' | 'installs' | 'rating' | 'name' | 'updateDate' | 'publishedDate';

export interface ExtensionSearchQuery {
  scopes: ExtensionSearchScope[];
  /** `@category:` values, lowercased; any one may match. */
  categories: string[];
  /** `@tag:` values, lowercased; any one may match. */
  tags: string[];
  /** `@ext:` / `@id:` values, lowercased `publisher.name`; any may match. */
  extensionIds: string[];
  sort: ExtensionSearchSort;
  /** Free-text terms (quoted phrases stay whole); every term must match. */
  textTerms: string[];
}

/** The slice of an extension record the search engine reads. */
export interface SearchableExtension {
  /** `publisher.name`, any case. */
  id: string;
  name: string;
  displayName?: string;
  description?: string;
  publisher: string;
  categories?: readonly string[];
  tags?: readonly string[];
  installed?: boolean;
  builtin?: boolean;
  recommended?: boolean;
  disabled?: boolean;
  updateAvailable?: boolean;
  installs?: number;
  rating?: number;
  /** ISO timestamps; unparseable/missing sort last under date orders. */
  updatedAt?: string;
  publishedAt?: string;
}
