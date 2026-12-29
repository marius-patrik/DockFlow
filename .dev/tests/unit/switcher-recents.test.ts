import { describe, expect, test } from 'bun:test';
import { buildSwitcherEntries } from '../../../packages/client/src/lib/switcher/build-switcher-entries';
import { parseRecentEntities } from '../../../packages/client/src/lib/switcher/parse-recent-entities';
import { pushRecentEntity } from '../../../packages/client/src/lib/switcher/push-recent-entity';
import type { RecentEntity } from '../../../packages/client/src/lib/switcher/recent-entity-key';
import { resolveSwitcherRecentLimit } from '../../../packages/client/src/lib/switcher/resolve-switcher-recent-limit';

const entity = (kind: RecentEntity['kind'], id: string, at = 1): RecentEntity => ({
  kind,
  id,
  label: id,
  at,
});

describe('closed-entity recents (UX §2)', () => {
  test('parse keeps valid entities in order and drops junk/duplicates', () => {
    expect(
      parseRecentEntities([
        { kind: 'chat', id: '7', label: 'Plan', at: 3 },
        { kind: 'nope', id: 'x' },
        { kind: 'chat', id: '7', label: 'Dupe', at: 2 },
        { kind: 'site', id: 'https://example.com', detail: 'https://example.com' },
        'junk',
        { kind: 'table', id: '' },
      ]),
    ).toEqual([
      { kind: 'chat', id: '7', label: 'Plan', at: 3 },
      {
        kind: 'site',
        id: 'https://example.com',
        label: 'https://example.com',
        detail: 'https://example.com',
        at: 0,
      },
    ]);
    expect(parseRecentEntities('nope')).toEqual([]);
  });

  test('push puts the newest first, dedupes and caps', () => {
    const start = [entity('file', 'a.ts', 1), entity('chat', '1', 1)];
    expect(pushRecentEntity(start, entity('file', 'a.ts', 5)).map((e) => e.id)).toEqual([
      'a.ts',
      '1',
    ]);
    expect(pushRecentEntity(start, entity('diagram', 'd1', 5), 2).map((e) => e.id)).toEqual([
      'd1',
      'a.ts',
    ]);
  });

  test('entries: open panels first, then every closed kind, open files excluded', () => {
    const entries = buildSwitcherEntries({
      openCandidates: ['files', 'editor:packages/client/src/open.ts'],
      recents: [
        entity('chat', '7'),
        entity('diagram', 'flow-1'),
        entity('table', 'public.users'),
        entity('site', 'https://example.com'),
        entity('file', 'packages/client/src/open.ts'),
      ],
      recentFiles: ['packages/client/src/open.ts', 'packages/client/src/closed.ts'],
      openFiles: ['packages/client/src/open.ts'],
      favourites: [],
      recentLimit: 10,
    });
    expect(entries.map((entry) => entry.id)).toEqual([
      'files',
      'editor:packages/client/src/open.ts',
      'recent:chat:7',
      'recent:diagram:flow-1',
      'recent:table:public.users',
      'recent:site:https://example.com',
      'recent:file:packages/client/src/closed.ts',
    ]);
  });

  test('favourite recents pin to the top of the recents section; limit caps', () => {
    const entries = buildSwitcherEntries({
      openCandidates: ['files'],
      recents: [entity('chat', '7'), entity('site', 'https://example.com')],
      recentFiles: ['packages/client/src/a.ts'],
      openFiles: [],
      favourites: ['recent:file:packages/client/src/a.ts'],
      recentLimit: 2,
    });
    expect(entries.map((entry) => entry.id)).toEqual([
      'files',
      'recent:file:packages/client/src/a.ts',
      'recent:chat:7',
    ]);
  });

  test('open-only setting hides recents; junk falls back to the default cap', () => {
    expect(resolveSwitcherRecentLimit('open-only')).toBe(0);
    expect(resolveSwitcherRecentLimit('recent-5')).toBe(5);
    expect(resolveSwitcherRecentLimit('recent-20')).toBe(20);
    expect(resolveSwitcherRecentLimit('whatever')).toBe(10);
    expect(resolveSwitcherRecentLimit(undefined)).toBe(10);
    const entries = buildSwitcherEntries({
      openCandidates: ['files'],
      recents: [entity('chat', '7')],
      recentFiles: [],
      openFiles: [],
      favourites: [],
      recentLimit: 0,
    });
    expect(entries.map((entry) => entry.id)).toEqual(['files']);
  });
});
