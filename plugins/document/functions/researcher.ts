/**
 * Document References Researcher / Smart Lookup depth (Word parity §7
 * Research / other): the pure engine behind a lookup pane — query
 * normalisation and identifier detection, a provider catalogue,
 * junk-repair of provider results, deduplication, deterministic
 * ranking, grouping, conversion of a result into a citable
 * `SourceRecord`, insert plans (quote / citation / link / plain text)
 * and lookup history. No network here: providers are searched by the
 * server procedure and their raw hits are fed through this module, so
 * the pane and `document.references.*` (auto-MCP) share one contract.
 * The pane UI itself remains separate checklist work.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { normalizeSource, type SourceRecord, type SourceType } from './references';

export const LOOKUP_KINDS = [
  'explore',
  'define',
  'synonyms',
  'translate',
  'academic',
  'images',
] as const;
export type LookupKind = (typeof LOOKUP_KINDS)[number];

export const LOOKUP_PROVIDERS = [
  { id: 'web', label: 'Web', kinds: ['explore', 'academic'], citable: true, weight: 1 },
  {
    id: 'encyclopedia',
    label: 'Encyclopedia',
    kinds: ['explore', 'define'],
    citable: true,
    weight: 3,
  },
  {
    id: 'dictionary',
    label: 'Dictionary',
    kinds: ['define', 'synonyms'],
    citable: false,
    weight: 3,
  },
  { id: 'thesaurus', label: 'Thesaurus', kinds: ['synonyms'], citable: false, weight: 2 },
  { id: 'translation', label: 'Translation', kinds: ['translate'], citable: false, weight: 2 },
  { id: 'academic', label: 'Academic', kinds: ['academic', 'explore'], citable: true, weight: 4 },
  { id: 'images', label: 'Images', kinds: ['images'], citable: false, weight: 1 },
] as const;
export type LookupProviderId = (typeof LOOKUP_PROVIDERS)[number]['id'];

export interface LookupQuery {
  /** Normalised search text (whitespace collapsed, outer quotes stripped). */
  text: string;
  kind: LookupKind;
  /** BCP-47-ish language tag, lower-cased; empty = document language. */
  language: string;
  /** Detected identifier in the text, when the whole query is one. */
  identifier: { type: 'doi' | 'isbn' | 'url'; value: string } | null;
  /** Distinct lowercase search terms (diacritics folded), order kept. */
  terms: string[];
}

export interface LookupResult {
  id: string;
  providerId: LookupProviderId;
  title: string;
  snippet: string;
  /** http(s) only; anything else is repaired to empty (fail-closed). */
  url: string;
  authors: string[];
  year: string;
  publisher: string;
  sourceType: SourceType;
  doi: string;
}

export interface RankedLookupResult extends LookupResult {
  score: number;
}

export interface LookupIssue {
  code: string;
  message: string;
}

const str = (v: unknown, max: number): string =>
  typeof v === 'string' ? v.trim().slice(0, max) : '';
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;

export const foldLookupText = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const DOI_RE = /^10\.\d{4,9}\/\S+$/i;
const ISBN_RE = /^(?:97[89][-\s]?)?(?:\d[-\s]?){9}[\dXx]$/;

export function detectLookupIdentifier(
  text: string,
): { type: 'doi' | 'isbn' | 'url'; value: string } | null {
  const t = text.trim();
  const doi = t.replace(/^doi:\s*/i, '').replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '');
  if (DOI_RE.test(doi)) return { type: 'doi', value: doi.replace(/[.,;]+$/, '') };
  if (/^https?:\/\/\S+$/i.test(t)) return { type: 'url', value: t };
  const isbn = t.replace(/^isbn:?\s*/i, '');
  if (ISBN_RE.test(isbn) && isbn.replace(/[-\s]/g, '').length >= 10) {
    return { type: 'isbn', value: isbn.replace(/[-\s]/g, '').toUpperCase() };
  }
  return null;
}

export function normalizeLookupQuery(raw: unknown): LookupQuery {
  const r = (raw ?? {}) as Record<string, unknown>;
  const rawText = typeof raw === 'string' ? raw : str(r.text, 500);
  const text = rawText
    .replace(/\s+/g, ' ')
    .replace(/^["“”']+|["“”']+$/g, '')
    .trim()
    .slice(0, 500);
  const terms = [
    ...new Set(
      foldLookupText(text)
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length > 1),
    ),
  ].slice(0, 32);
  return {
    text,
    kind: oneOf(r.kind, LOOKUP_KINDS, 'explore'),
    language: str(r.language, 35).toLowerCase(),
    identifier: text ? detectLookupIdentifier(text) : null,
    terms,
  };
}

/** Providers able to answer this query kind, best weight first. */
export function providersForQuery(query: LookupQuery): LookupProviderId[] {
  return LOOKUP_PROVIDERS.filter((p) => (p.kinds as readonly string[]).includes(query.kind))
    .slice()
    .sort((a, b) => b.weight - a.weight)
    .map((p) => p.id);
}

const safeUrl = (v: unknown): string => {
  const raw = str(v, 2000);
  if (!/^https?:\/\/\S+$/i.test(raw)) return '';
  try {
    const url = new URL(raw);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : '';
  } catch (error) {
    ignoreCaughtError(
      'validate lookup result url',
      error,
      'an unparseable provider url is dropped as unsafe, which the empty result records',
    );
    return '';
  }
};

/** Canonical form for dedupe: no tracking params, fragment, www or trailing slash. */
export function canonicalLookupUrl(value: string): string {
  const safe = safeUrl(value);
  if (!safe) return '';
  const url = new URL(safe);
  url.hash = '';
  url.hostname = url.hostname.replace(/^www\./, '').toLowerCase();
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_|fbclid|gclid|mc_)/i.test(key)) url.searchParams.delete(key);
  }
  url.pathname = url.pathname.replace(/\/+$/, '') || '/';
  return url.toString().replace(/\/$/, '');
}

export function normalizeLookupResult(raw: unknown): LookupResult | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  const title = str(r.title, 500);
  const url = safeUrl(r.url);
  if (!title && !url) return null;
  const providerId = oneOf(
    r.providerId,
    LOOKUP_PROVIDERS.map((p) => p.id),
    'web',
  );
  const authors = (Array.isArray(r.authors) ? r.authors : str(r.authors, 1000).split(/[;\n]/))
    .map((a) => str(a, 200))
    .filter(Boolean)
    .slice(0, 50);
  const yearMatch = str(r.year, 40).match(/\b(1[5-9]\d\d|20\d\d)\b/);
  const doi = str(r.doi, 200).replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '');
  return {
    id: str(r.id, 200) || canonicalLookupUrl(url) || foldLookupText(title).slice(0, 120),
    providerId,
    title: title || url,
    snippet: str(r.snippet, 2000).replace(/\s+/g, ' '),
    url,
    authors,
    year: yearMatch?.[1] ?? '',
    publisher: str(r.publisher, 500),
    sourceType: oneOf(
      r.sourceType,
      ['book', 'journal', 'website', 'report', 'conference', 'film', 'other'] as const,
      doi ? 'journal' : url ? 'website' : 'other',
    ),
    doi: DOI_RE.test(doi) ? doi : '',
  };
}

export function normalizeLookupResults(raw: unknown): LookupResult[] {
  return (Array.isArray(raw) ? raw : [])
    .slice(0, 500)
    .map(normalizeLookupResult)
    .filter((r): r is LookupResult => r !== null);
}

/** First occurrence wins; identity is DOI, else canonical URL, else title+year. */
export function dedupeLookupResults(results: LookupResult[]): LookupResult[] {
  const seen = new Set<string>();
  const out: LookupResult[] = [];
  for (const result of results) {
    const key = result.doi
      ? `doi:${result.doi.toLowerCase()}`
      : canonicalLookupUrl(result.url)
        ? `url:${canonicalLookupUrl(result.url)}`
        : `title:${foldLookupText(result.title)}|${result.year}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(result);
  }
  return out;
}

const providerWeight = (id: LookupProviderId): number =>
  LOOKUP_PROVIDERS.find((p) => p.id === id)?.weight ?? 1;

/**
 * Deterministic ranking: exact phrase in the title beats term overlap,
 * title hits beat snippet hits, provider weight breaks relevance ties,
 * then title order — so the same input always ranks the same way.
 */
export function rankLookupResults(
  query: LookupQuery,
  results: LookupResult[],
): RankedLookupResult[] {
  const phrase = foldLookupText(query.text);
  return dedupeLookupResults(results)
    .map((result) => {
      const title = foldLookupText(result.title);
      const snippet = foldLookupText(result.snippet);
      let score = providerWeight(result.providerId);
      if (phrase.length > 2 && title.includes(phrase)) score += 40;
      else if (phrase.length > 2 && snippet.includes(phrase)) score += 12;
      for (const term of query.terms) {
        if (title.includes(term)) score += 8;
        else if (snippet.includes(term)) score += 2;
      }
      if (
        query.identifier?.type === 'doi' &&
        result.doi.toLowerCase() === query.identifier.value.toLowerCase()
      ) {
        score += 100;
      }
      if (result.authors.length > 0) score += 1;
      if (result.year) score += 1;
      return { ...result, score };
    })
    .sort(
      (a, b) => b.score - a.score || a.title.localeCompare(b.title) || a.id.localeCompare(b.id),
    );
}

/** Ranked results grouped by provider, groups in best-result order. */
export function groupLookupResults(
  ranked: RankedLookupResult[],
): { providerId: LookupProviderId; results: RankedLookupResult[] }[] {
  const groups: { providerId: LookupProviderId; results: RankedLookupResult[] }[] = [];
  for (const result of ranked) {
    const group = groups.find((g) => g.providerId === result.providerId);
    if (group) group.results.push(result);
    else groups.push({ providerId: result.providerId, results: [result] });
  }
  return groups;
}

/** A citable source for the References source list; null when the
 *  provider is not citable (dictionary/thesaurus/translation/images). */
export function lookupResultToSource(result: LookupResult, accessed: string): SourceRecord | null {
  const provider = LOOKUP_PROVIDERS.find((p) => p.id === result.providerId);
  if (!provider?.citable) return null;
  return normalizeSource({
    type: result.sourceType,
    authors: result.authors,
    title: result.title,
    year: result.year,
    publisher: result.publisher,
    journal: result.sourceType === 'journal' ? result.publisher : '',
    url: result.doi ? `https://doi.org/${result.doi}` : result.url,
    accessed: result.url || result.doi ? str(accessed, 100) : '',
    placeholder: false,
  });
}

export const LOOKUP_INSERT_MODES = ['quote', 'citation', 'link', 'text'] as const;
export type LookupInsertMode = (typeof LOOKUP_INSERT_MODES)[number];

export interface LookupInsertPlan {
  mode: LookupInsertMode;
  /** Text to insert at the caret (empty for a bare citation insert). */
  text: string;
  /** Source to add to the document list, when the mode cites. */
  source: SourceRecord | null;
  /** Link target for link mode, else empty. */
  href: string;
}

const truncateWords = (value: string, max: number): string => {
  if (value.length <= max) return value;
  const cut = value.slice(0, max);
  const at = cut.lastIndexOf(' ');
  return `${(at > 0 ? cut.slice(0, at) : cut).trimEnd()}…`;
};

export function planLookupInsert(
  result: LookupResult,
  mode: LookupInsertMode,
  options: { accessed?: string; maxQuoteLength?: number } = {},
): LookupInsertPlan {
  const source = lookupResultToSource(result, options.accessed ?? '');
  switch (mode) {
    case 'quote': {
      const body = truncateWords(result.snippet || result.title, options.maxQuoteLength ?? 280);
      return { mode, text: `“${body}”`, source, href: '' };
    }
    case 'citation':
      return { mode, text: '', source, href: '' };
    case 'link':
      return { mode, text: result.title, source: null, href: result.url };
    case 'text':
      return { mode, text: result.snippet || result.title, source: null, href: '' };
  }
}

/** MRU lookup history: newest first, case-insensitive dedupe, capped. */
export function pushLookupHistory(history: unknown, query: LookupQuery, cap = 50): string[] {
  const prior = (Array.isArray(history) ? history : []).map((h) => str(h, 500)).filter(Boolean);
  if (!query.text) return [...new Set(prior)].slice(0, cap);
  const key = foldLookupText(query.text);
  return [query.text, ...prior.filter((h) => foldLookupText(h) !== key)].slice(0, cap);
}

export function validateLookup(query: LookupQuery, results: LookupResult[]): LookupIssue[] {
  const issues: LookupIssue[] = [];
  if (!query.text) issues.push({ code: 'empty-query', message: 'Lookup query is empty.' });
  if (providersForQuery(query).length === 0) {
    issues.push({ code: 'no-provider', message: `No provider answers ${query.kind} lookups.` });
  }
  if (query.text && results.length === 0) {
    issues.push({ code: 'no-results', message: 'No provider returned a usable result.' });
  }
  const uncitable = results.filter(
    (r) => !LOOKUP_PROVIDERS.find((p) => p.id === r.providerId)?.citable,
  ).length;
  if (uncitable > 0) {
    issues.push({
      code: 'uncitable-results',
      message: `${uncitable} result(s) can be inserted but not cited.`,
    });
  }
  return issues;
}
