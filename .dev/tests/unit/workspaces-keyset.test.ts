import { describe, expect, test } from 'bun:test';
import { fetchAllWorkspacePages } from '../../../packages/client/src/lib/fetch-all-workspace-pages';
import { decodeKeysetCursor } from '../../../packages/server/src/decode-keyset-cursor';
import { workspaceKeysetPage } from '../../../packages/server/src/workspace-keyset-page';

/**
 * PLAN row 10 / database.md §22: keyset pagination on the workspace
 * list APIs (`workspaces.list`, `members`, `listInvites`) — pages
 * resume strictly after the last returned `(created_at, id)` tuple,
 * and the client walks every page instead of capping at page one.
 */
const row = (id: string, minute: number) => ({
  id,
  createdAt: new Date(Date.UTC(2026, 11, 30, 10, minute)),
});
const cursorOf = (r: ReturnType<typeof row>) => ({
  createdAt: r.createdAt.toISOString(),
  id: r.id,
});

describe('workspaceKeysetPage', () => {
  test('probe row beyond the limit becomes nextCursor on the last returned row', () => {
    const page = workspaceKeysetPage([row('a', 1), row('b', 2), row('c', 3)], 2, cursorOf);
    expect(page.items.map((r) => r.id)).toEqual(['a', 'b']);
    expect(decodeKeysetCursor(page.nextCursor ?? '')).toEqual({
      createdAt: '2026-12-30T10:02:00.000Z',
      id: 'b',
    });
  });

  test('exact page and empty page end with a null cursor', () => {
    expect(workspaceKeysetPage([row('a', 1), row('b', 2)], 2, cursorOf).nextCursor).toBeNull();
    const empty = workspaceKeysetPage([], 50, cursorOf);
    expect(empty.items).toEqual([]);
    expect(empty.nextCursor).toBeNull();
  });

  test('walking pages by cursor yields every row exactly once, in order', () => {
    const all = Array.from({ length: 23 }, (_, i) => row(`w${String(i).padStart(2, '0')}`, i));
    for (const limit of [1, 2, 5, 23, 100]) {
      const seen: string[] = [];
      let after: { createdAt: string; id: string } | null = null;
      for (;;) {
        const rest = all.filter(
          (r) =>
            !after ||
            r.createdAt.toISOString() > after.createdAt ||
            (r.createdAt.toISOString() === after.createdAt && r.id > after.id),
        );
        const page = workspaceKeysetPage(rest.slice(0, limit + 1), limit, cursorOf);
        seen.push(...page.items.map((r) => r.id));
        if (!page.nextCursor) break;
        after = decodeKeysetCursor(page.nextCursor);
      }
      expect(seen).toEqual(all.map((r) => r.id));
    }
  });

  test('member rows cursor on joinedAt + userId', () => {
    const members = [
      { userId: 'u1', joinedAt: new Date('2026-12-30T10:00:00Z') },
      { userId: 'u2', joinedAt: new Date('2026-12-30T10:00:00Z') },
      { userId: 'u3', joinedAt: new Date('2026-12-30T10:00:00Z') },
    ];
    const page = workspaceKeysetPage(members, 2, (m) => ({
      createdAt: m.joinedAt.toISOString(),
      id: m.userId,
    }));
    expect(decodeKeysetCursor(page.nextCursor ?? '').id).toBe('u2');
  });
});

describe('fetchAllWorkspacePages', () => {
  test('concatenates pages following nextCursor until null', async () => {
    const pages = new Map<string | null, { items: string[]; nextCursor: string | null }>([
      [null, { items: ['a', 'b'], nextCursor: 'c1' }],
      ['c1', { items: ['c'], nextCursor: 'c2' }],
      ['c2', { items: ['d', 'e'], nextCursor: null }],
    ]);
    const fetched: (string | null)[] = [];
    const items = await fetchAllWorkspacePages(async (cursor) => {
      fetched.push(cursor);
      const page = pages.get(cursor);
      if (!page) throw new Error(`unexpected cursor ${cursor}`);
      return page;
    });
    expect(items).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(fetched).toEqual([null, 'c1', 'c2']);
  });

  test('a page that makes no progress fails closed instead of looping', async () => {
    await expect(
      fetchAllWorkspacePages(async () => ({ items: [] as string[], nextCursor: 'again' })),
    ).rejects.toThrow('Keyset pagination made no progress');
    await expect(
      fetchAllWorkspacePages(async (cursor) => ({
        items: ['x'],
        nextCursor: cursor ?? 'same',
      })),
    ).rejects.toThrow('Keyset pagination made no progress');
  });
});
