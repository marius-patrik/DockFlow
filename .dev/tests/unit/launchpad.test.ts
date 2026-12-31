import { describe, expect, test } from 'bun:test';
import { buildLaunchpad } from '../../../packages/client/src/lib/launchpad/build-launchpad';

const conversation = (id: number, updatedAt: string) => ({
  id,
  title: `Agent ${id}`,
  kind: 'agent',
  updatedAt,
});

describe('launchpad sections', () => {
  test('recent files dedupe, drop blanks and cap, keeping recency order', () => {
    const launchpad = buildLaunchpad({
      recentFiles: ['b.ts', 'a.ts', 'b.ts', '  ', 'c.ts', 'd.ts', 'e.ts', 'f.ts', 'g.ts'],
      conversations: [],
      pinnedPanels: [],
      validPanelIds: [],
    });
    expect(launchpad.files).toEqual(['b.ts', 'a.ts', 'c.ts', 'd.ts', 'e.ts', 'f.ts']);
    expect(launchpad.returning).toBe(true);
  });

  test('conversations sort by last activity, invalid dates last, capped', () => {
    const launchpad = buildLaunchpad({
      recentFiles: [],
      conversations: [
        conversation(1, '2026-12-20T10:00:00Z'),
        conversation(2, 'not-a-date'),
        conversation(3, '2026-12-27T10:00:00Z'),
        conversation(4, '2026-12-25T10:00:00Z'),
        conversation(5, '2026-12-26T10:00:00Z'),
        conversation(6, '2026-12-24T10:00:00Z'),
        conversation(7, '2026-12-23T10:00:00Z'),
        conversation(8, '2026-12-22T10:00:00Z'),
      ],
      pinnedPanels: [],
      validPanelIds: [],
    });
    expect(launchpad.conversations.map((entry) => entry.id)).toEqual([3, 5, 4, 6, 7, 8]);
    expect(launchpad.returning).toBe(true);
  });

  test('pinned panels keep pin order, drop unknown and duplicate ids', () => {
    const launchpad = buildLaunchpad({
      recentFiles: [],
      conversations: [],
      pinnedPanels: ['agent', 'gone', 'files', 'agent', 'document'],
      validPanelIds: ['files', 'agent', 'document'],
    });
    expect(launchpad.pinned).toEqual(['agent', 'files', 'document']);
    expect(launchpad.returning).toBe(false);
  });

  test('a fresh user is not returning', () => {
    const launchpad = buildLaunchpad({
      recentFiles: [],
      conversations: [],
      pinnedPanels: ['files'],
      validPanelIds: ['files'],
    });
    expect(launchpad).toEqual({
      files: [],
      conversations: [],
      pinned: ['files'],
      recent: [],
      returning: false,
    });
  });
});
