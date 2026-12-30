import { describe, expect, test } from 'bun:test';
import { fetchAllHostPages } from '../../../packages/client/src/lib/fetch-all-host-pages';
import { decodeKeysetCursor } from '../../../packages/server/src/decode-keyset-cursor';
import { hostsKeysetPage } from '../../../packages/server/src/hosts-keyset-page';

const row = (id: number, minute: number) => ({
  id,
  createdAt: new Date(Date.UTC(2026, 11, 30, 10, minute)),
});

describe('hosts keyset pagination (database.md §22)', () => {
  test('probe row mints a cursor carrying the last returned tuple', () => {
    const page = hostsKeysetPage([row(1, 1), row(2, 2), row(3, 3)], 2);
    expect(page.items.map((item) => item.id)).toEqual([1, 2]);
    expect(decodeKeysetCursor(page.nextCursor as string)).toEqual({
      createdAt: row(2, 2).createdAt.toISOString(),
      id: '2',
    });
  });

  test('exact page and empty page end with a null cursor', () => {
    expect(hostsKeysetPage([row(1, 1), row(2, 2)], 2).nextCursor).toBeNull();
    expect(hostsKeysetPage([], 2)).toEqual({ items: [], nextCursor: null });
  });

  test('paging a same-timestamp run visits every host exactly once', async () => {
    const all = [row(1, 5), row(2, 5), row(3, 5), row(4, 6), row(5, 6)];
    const result = await fetchAllHostPages(async (cursor) => {
      const after = cursor ? decodeKeysetCursor(cursor) : null;
      const remaining = after
        ? all.filter(
            (item) =>
              item.createdAt.toISOString() > after.createdAt ||
              (item.createdAt.toISOString() === after.createdAt && item.id > Number(after.id)),
          )
        : all;
      const page = hostsKeysetPage(remaining.slice(0, 3), 2);
      return { hosts: page.items, activeId: 'local' as const, nextCursor: page.nextCursor };
    });
    expect(result.hosts.map((host) => host.id)).toEqual([1, 2, 3, 4, 5]);
    expect(result.activeId).toBe('local');
  });

  test('a repeated cursor fails closed with a named error', async () => {
    await expect(
      fetchAllHostPages(async () => ({ hosts: [row(1, 1)], activeId: 1, nextCursor: 'same' })),
    ).rejects.toThrow('Host pagination made no progress');
  });

  test('malformed cursors fail closed with a named error', () => {
    expect(() => decodeKeysetCursor('not-a-cursor')).toThrow('Invalid pagination cursor');
  });
});
