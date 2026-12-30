import { describe, expect, test } from 'bun:test';
import {
  canonicalLookupUrl,
  dedupeLookupResults,
  detectLookupIdentifier,
  foldLookupText,
  groupLookupResults,
  LOOKUP_INSERT_MODES,
  LOOKUP_KINDS,
  LOOKUP_PROVIDERS,
  lookupResultToSource,
  normalizeLookupQuery,
  normalizeLookupResult,
  normalizeLookupResults,
  planLookupInsert,
  providersForQuery,
  pushLookupHistory,
  rankLookupResults,
  validateLookup,
} from '@dockflow/plugin-document/functions/researcher';

describe('researcher query', () => {
  test('normalises text, kind, language and folded terms', () => {
    const q = normalizeLookupQuery({
      text: '  "Příliš  žluťoučký kůň" ',
      kind: 'define',
      language: 'CS',
    });
    expect(q.text).toBe('Příliš žluťoučký kůň');
    expect(q.kind).toBe('define');
    expect(q.language).toBe('cs');
    expect(q.terms).toEqual(['prilis', 'zlutoucky', 'kun']);
    expect(q.identifier).toBeNull();
    expect(foldLookupText('Žluťoučký')).toBe('zlutoucky');
  });
  test('junk resolves to an empty explore query', () => {
    expect(normalizeLookupQuery({ kind: 'bogus' })).toEqual({
      text: '',
      kind: 'explore',
      language: '',
      identifier: null,
      terms: [],
    });
    expect(LOOKUP_KINDS).toContain('academic');
  });
  test('detects DOI, ISBN and URL identifiers', () => {
    expect(detectLookupIdentifier('doi:10.1000/xyz123.')).toEqual({
      type: 'doi',
      value: '10.1000/xyz123',
    });
    expect(detectLookupIdentifier('https://doi.org/10.1038/nature12373')).toEqual({
      type: 'doi',
      value: '10.1038/nature12373',
    });
    expect(detectLookupIdentifier('ISBN 978-3-16-148410-0')).toEqual({
      type: 'isbn',
      value: '9783161484100',
    });
    expect(detectLookupIdentifier('https://example.com/a')).toEqual({
      type: 'url',
      value: 'https://example.com/a',
    });
    expect(detectLookupIdentifier('plain words here')).toBeNull();
  });
  test('providers for a kind come back best weight first', () => {
    expect(providersForQuery(normalizeLookupQuery({ text: 'x', kind: 'define' }))).toEqual([
      'encyclopedia',
      'dictionary',
    ]);
    expect(providersForQuery(normalizeLookupQuery('photosynthesis'))[0]).toBe('academic');
    expect(LOOKUP_PROVIDERS.every((p) => p.weight > 0)).toBe(true);
  });
});

describe('researcher results', () => {
  const raw = [
    {
      providerId: 'academic',
      title: 'Photosynthesis in leaves',
      snippet: 'How photosynthesis works',
      url: 'https://www.example.com/paper/?utm_source=x#top',
      authors: 'Novák, Jan; Smith, Ann',
      year: 'published 2021',
      publisher: 'Nature',
      doi: '10.1000/abc',
    },
    {
      providerId: 'web',
      title: 'Photosynthesis in leaves (mirror)',
      url: 'https://example.com/paper',
      doi: '10.1000/ABC',
    },
    { providerId: 'dictionary', title: 'photosynthesis', snippet: 'noun: a process' },
    { title: '', url: 'javascript:alert(1)' },
    'junk',
  ];

  test('normalises junk, repairs unsafe urls and drops empty hits', () => {
    const results = normalizeLookupResults(raw);
    expect(results).toHaveLength(3);
    expect(results[0]?.authors).toEqual(['Novák, Jan', 'Smith, Ann']);
    expect(results[0]?.year).toBe('2021');
    expect(results[0]?.sourceType).toBe('journal');
    expect(normalizeLookupResult({ title: 'x', url: 'file:///etc/passwd' })?.url).toBe('');
    expect(normalizeLookupResult(null)).toBeNull();
  });
  test('canonical url strips tracking, www, fragment and trailing slash', () => {
    expect(canonicalLookupUrl('https://www.example.com/a/?utm_medium=m&b=1#frag')).toBe(
      'https://example.com/a?b=1',
    );
    expect(canonicalLookupUrl('not a url')).toBe('');
  });
  test('dedupe keys on DOI before URL, first occurrence wins', () => {
    const deduped = dedupeLookupResults(normalizeLookupResults(raw));
    expect(deduped.map((r) => r.providerId)).toEqual(['academic', 'dictionary']);
  });
  test('ranking prefers phrase-in-title and is deterministic', () => {
    const q = normalizeLookupQuery('photosynthesis in leaves');
    const ranked = rankLookupResults(q, normalizeLookupResults(raw));
    expect(ranked[0]?.providerId).toBe('academic');
    expect(rankLookupResults(q, normalizeLookupResults(raw))).toEqual(ranked);
    const groups = groupLookupResults(ranked);
    expect(groups[0]?.providerId).toBe('academic');
    expect(groups.flatMap((g) => g.results)).toEqual(ranked);
  });
  test('a DOI query ranks the matching DOI first', () => {
    const q = normalizeLookupQuery('10.1000/abc');
    const ranked = rankLookupResults(q, normalizeLookupResults(raw));
    expect(ranked[0]?.doi).toBe('10.1000/abc');
  });
});

describe('researcher insert + citation', () => {
  const academic = normalizeLookupResults([
    {
      providerId: 'academic',
      title: 'Leaf optics',
      snippet: 'word '.repeat(100).trim(),
      authors: ['Novák, Jan'],
      year: '2021',
      publisher: 'Nature',
      doi: '10.1000/abc',
    },
  ])[0] as NonNullable<ReturnType<typeof normalizeLookupResult>>;
  const dictionary = normalizeLookupResults([
    { providerId: 'dictionary', title: 'leaf', snippet: 'noun' },
  ])[0] as NonNullable<ReturnType<typeof normalizeLookupResult>>;

  test('citable results become source records, dictionary hits do not', () => {
    const source = lookupResultToSource(academic, '2026-12-30');
    expect(source?.title).toBe('Leaf optics');
    expect(source?.url).toBe('https://doi.org/10.1000/abc');
    expect(source?.accessed).toBe('2026-12-30');
    expect(source?.placeholder).toBe(false);
    expect(lookupResultToSource(dictionary, '2026-12-30')).toBeNull();
  });
  test('insert plans per mode', () => {
    expect(LOOKUP_INSERT_MODES).toEqual(['quote', 'citation', 'link', 'text']);
    const quote = planLookupInsert(academic, 'quote', { accessed: '2026-12-30' });
    expect(quote.text.startsWith('“word')).toBe(true);
    expect(quote.text.endsWith('…”')).toBe(true);
    expect(quote.text.length).toBeLessThanOrEqual(283);
    expect(quote.source?.title).toBe('Leaf optics');
    const citation = planLookupInsert(academic, 'citation');
    expect(citation.text).toBe('');
    expect(citation.source?.authors).toEqual(['Novák, Jan']);
    const link = planLookupInsert(dictionary, 'link');
    expect(link).toEqual({ mode: 'link', text: 'leaf', source: null, href: '' });
    expect(planLookupInsert(dictionary, 'text').text).toBe('noun');
  });
  test('history is MRU, deduped case-insensitively and capped', () => {
    const history = pushLookupHistory(
      ['Photosynthesis', 'gravity'],
      normalizeLookupQuery('photosynthesis'),
    );
    expect(history).toEqual(['photosynthesis', 'gravity']);
    expect(pushLookupHistory(history, normalizeLookupQuery(''), 1)).toEqual(['photosynthesis']);
  });
  test('validation names empty query, no results and uncitable hits', () => {
    expect(validateLookup(normalizeLookupQuery(''), []).map((i) => i.code)).toEqual([
      'empty-query',
    ]);
    expect(validateLookup(normalizeLookupQuery('gravity'), []).map((i) => i.code)).toEqual([
      'no-results',
    ]);
    const issues = validateLookup(normalizeLookupQuery('leaf'), [dictionary]);
    expect(issues.map((i) => i.code)).toEqual(['uncitable-results']);
  });
});
