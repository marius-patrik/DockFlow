import { describe, expect, test } from 'bun:test';
import {
  isPrivateHostname,
  marketplaceQuery,
  normaliseTopic,
  parseImportSource,
  socialPreviewUrl,
  topicSearchQuery,
  trendingQuery,
  validatePinnedSelection,
} from '../../../packages/client/src/lib/github-discovery';

describe('github discovery', () => {
  test('trending query windows + language', () => {
    const now = new Date('2026-12-27T12:00:00Z');
    expect(trendingQuery('day', undefined, now)).toBe('created:>2026-12-26 stars:>10');
    expect(trendingQuery('week', 'TypeScript', now)).toBe(
      'created:>2026-12-20 stars:>10 language:"TypeScript"',
    );
    expect(trendingQuery('month', '  ', now)).toBe('created:>2026-11-27 stars:>10');
  });

  test('marketplace categories + search term', () => {
    expect(marketplaceQuery('actions', undefined)).toBe('topic:github-action');
    expect(marketplaceQuery('ci', 'cache')).toBe(
      'topic:github-action topic:ci cache in:name,description',
    );
    expect(marketplaceQuery('unknown', undefined)).toBe('topic:github-action');
  });

  test('topic normalisation', () => {
    expect(normaliseTopic(' Machine Learning! ')).toBe('machine-learning');
    expect(topicSearchQuery('C++')).toBe('topic:c');
  });

  test('social preview url encodes segments', () => {
    expect(socialPreviewUrl('octo', 'hello world')).toBe(
      'https://opengraph.githubassets.com/1/octo/hello%20world',
    );
  });

  test('private hostnames refused', () => {
    for (const host of [
      'localhost',
      'x.local',
      '10.0.0.5',
      '172.16.1.1',
      '192.168.1.1',
      '127.0.0.1',
      '169.254.1.1',
      '100.64.0.1',
      '::1',
      'fe80::1',
    ])
      expect(isPrivateHostname(host)).toBe(true);
    expect(isPrivateHostname('github.com')).toBe(false);
    expect(isPrivateHostname('8.8.8.8')).toBe(false);
  });

  test('import source validation', () => {
    expect(parseImportSource('https://gitlab.com/group/my repo.git')?.suggestedName).toBe(
      'my-repo',
    );
    expect(parseImportSource('https://bitbucket.org/team/project')?.hostname).toBe('bitbucket.org');
    expect(parseImportSource('http://gitlab.com/a/b')).toBeNull();
    expect(parseImportSource('https://user:pass@gitlab.com/a/b')).toBeNull();
    expect(parseImportSource('https://192.168.1.10/a/b')).toBeNull();
    expect(parseImportSource('https://gitlab.com:8443/a/b')).toBeNull();
    expect(parseImportSource('git@gitlab.com:a/b.git')).toBeNull();
    expect(parseImportSource('https://gitlab.com/')).toBeNull();
    expect(parseImportSource('not a url')).toBeNull();
  });

  test('pinned selection rules', () => {
    expect(validatePinnedSelection(['a', 'b']).ok).toBe(true);
    expect(validatePinnedSelection(['a', 'a']).ok).toBe(false);
    expect(validatePinnedSelection(['1', '2', '3', '4', '5', '6', '7']).ok).toBe(false);
  });
});
