import { describe, expect, test } from 'bun:test';
import { buildSearchQuery } from '../../../packages/client/src/lib/build-search-query';
import { filterNotifications } from '../../../packages/client/src/lib/filter-notifications';
import {
  GITHUB_SEARCH_TYPE_LABELS,
  GITHUB_SEARCH_TYPES,
} from '../../../packages/client/src/lib/github-search';
import { groupNotifications } from '../../../packages/client/src/lib/group-notifications';
import { parseSavedNotificationIds } from '../../../packages/client/src/lib/parse-saved-notification-ids';
import { parseSavedSearches } from '../../../packages/client/src/lib/parse-saved-searches';
import { qualifiersForType } from '../../../packages/client/src/lib/qualifiers-for-type';
import { upsertSavedSearch } from '../../../packages/client/src/lib/upsert-saved-search';

describe('buildSearchQuery', () => {
  test('splits shared endpoints with type qualifiers', () => {
    expect(buildSearchQuery('issues', 'bug')).toBe('bug type:issue');
    expect(buildSearchQuery('pulls', 'bug')).toBe('bug type:pr');
    expect(buildSearchQuery('orgs', 'acme')).toBe('acme type:org');
    expect(buildSearchQuery('users', 'username')).toBe('username type:user');
    expect(buildSearchQuery('code', 'useState')).toBe('useState');
  });
  test('explicit qualifier wins', () => {
    expect(buildSearchQuery('issues', 'bug type:pr')).toBe('bug type:pr');
    expect(buildSearchQuery('pulls', 'is:pr draft')).toBe('is:pr draft');
  });
});

describe('qualifiersForType', () => {
  test('code gets path qualifiers, repos get stars', () => {
    expect(qualifiersForType('code').some((q) => q.qualifier.startsWith('path:'))).toBe(true);
    expect(qualifiersForType('code').some((q) => q.qualifier.startsWith('stars:'))).toBe(false);
    expect(qualifiersForType('repositories').some((q) => q.qualifier.startsWith('stars:'))).toBe(
      true,
    );
  });
});

describe('saved searches', () => {
  test('parse validates, dedupes, caps', () => {
    const parsed = parseSavedSearches(
      JSON.stringify([
        { name: 'Bugs', type: 'issues', query: 'label:bug' },
        { name: 'Dupe', type: 'issues', query: 'LABEL:BUG' },
        { name: 'Bad', type: 'nope', query: 'x' },
        { name: '', type: 'code', query: 'x' },
        'garbage',
      ]),
    );
    expect(parsed).toEqual([{ name: 'Bugs', type: 'issues', query: 'label:bug' }]);
    expect(parseSavedSearches('not json')).toEqual([]);
    expect(parseSavedSearches(null)).toEqual([]);
  });
  test('upsert moves to front and replaces same query', () => {
    const saved = upsertSavedSearch([{ name: 'Old', type: 'code', query: 'foo' }], {
      name: 'New',
      type: 'code',
      query: 'FOO',
    });
    expect(saved).toEqual([{ name: 'New', type: 'code', query: 'FOO' }]);
  });
});

const notification = (over: Partial<Parameters<typeof groupNotifications>[0][number]>) => ({
  id: '1',
  unread: true,
  reason: 'mention',
  updatedAt: '2026-12-27T10:00:00Z',
  subjectTitle: 'Fix bug',
  subjectType: 'Issue',
  repoFullName: 'a/b',
  ...over,
});

describe('notifications grouping/filtering', () => {
  test('filter matches title/repo/reason', () => {
    const items = [
      notification({}),
      notification({ id: '2', subjectTitle: 'Release', repoFullName: 'c/d' }),
    ];
    expect(filterNotifications(items, 'release')).toHaveLength(1);
    expect(filterNotifications(items, 'c/d')).toHaveLength(1);
    expect(filterNotifications(items, '')).toHaveLength(2);
  });
  test('group by repo newest first, by date bucketed', () => {
    const items = [
      notification({ id: '1', repoFullName: 'a/b', updatedAt: '2026-12-24T10:00:00Z' }),
      notification({ id: '2', repoFullName: 'c/d', updatedAt: '2026-12-27T09:00:00Z' }),
    ];
    expect(groupNotifications(items, 'repo').map((g) => g.label)).toEqual(['c/d', 'a/b']);
    const byDate = groupNotifications(items, 'date', new Date('2026-12-27T12:00:00Z'));
    expect(byDate.map((g) => g.label)).toEqual(['Today', 'This week']);
    expect(groupNotifications(items, 'none')[0]?.items).toHaveLength(2);
    expect(groupNotifications([], 'repo')).toEqual([]);
  });
  test('saved ids parse', () => {
    expect(parseSavedNotificationIds('["1","2","1","x",3]')).toEqual(['1', '2']);
    expect(parseSavedNotificationIds('nope')).toEqual([]);
  });
});

describe('GITHUB_SEARCH_TYPE_LABELS', () => {
  test('every search type has a label', () => {
    for (const type of GITHUB_SEARCH_TYPES) expect(GITHUB_SEARCH_TYPE_LABELS[type]).toBeTruthy();
    expect(GITHUB_SEARCH_TYPE_LABELS.pulls).toBe('Pull requests');
  });
});
