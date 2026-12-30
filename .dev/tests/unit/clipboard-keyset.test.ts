import { describe, expect, test } from 'bun:test';
import { fetchAllClipboardItems } from '../../../packages/client/src/lib/clipboard/fetch-all-clipboard-items';
import { clipboardKeysetPage } from '../../../packages/server/src/clipboard-keyset-page';
import { decodeClipboardCursor } from '../../../packages/server/src/decode-clipboard-cursor';
import { encodeClipboardCursor } from '../../../packages/server/src/encode-clipboard-cursor';

describe('clipboard keyset cursor (database.md §22)', () => {
  test('round-trips the pinned/updatedAt/id sort tuple', () => {
    const pinned = { pinned: true, updatedAt: '2026-12-30T08:00:00.000Z', id: 42 };
    const unpinned = { pinned: false, updatedAt: '2026-12-29T08:00:00.000Z', id: 7 };
    expect(decodeClipboardCursor(encodeClipboardCursor(pinned))).toEqual(pinned);
    expect(decodeClipboardCursor(encodeClipboardCursor(unpinned))).toEqual(unpinned);
  });

  test('malformed cursors fail closed with a named error', () => {
    expect(() => decodeClipboardCursor('not-a-cursor!!')).toThrow('Invalid pagination cursor');
    expect(() =>
      decodeClipboardCursor(
        Buffer.from(JSON.stringify({ pinned: 'yes', updatedAt: '2026-12-30', id: 1 })).toString(
          'base64url',
        ),
      ),
    ).toThrow('Invalid pagination cursor');
    expect(() =>
      decodeClipboardCursor(encodeClipboardCursor({ pinned: false, updatedAt: 'nope', id: 1 })),
    ).toThrow('Invalid pagination cursor');
    expect(() =>
      decodeClipboardCursor(
        encodeClipboardCursor({ pinned: false, updatedAt: '2026-12-30T08:00:00.000Z', id: 0 }),
      ),
    ).toThrow('Invalid pagination cursor');
  });

  const row = (id: number, pinned: boolean, size: number) => ({
    id,
    pinned,
    updatedAt: new Date(`2026-12-30T08:0${id}:00.000Z`),
    size,
  });

  test('probe row mints nextCursor from the last returned row', () => {
    const rows = [row(3, true, 1), row(2, false, 1), row(1, false, 1)];
    const page = clipboardKeysetPage(rows, 2, (r) => r.size, 1024);
    expect(page.items.map((r) => r.id)).toEqual([3, 2]);
    expect(decodeClipboardCursor(page.nextCursor!)).toEqual({
      pinned: false,
      updatedAt: '2026-12-30T08:02:00.000Z',
      id: 2,
    });
  });

  test('exact page ends with nextCursor null', () => {
    const page = clipboardKeysetPage([row(2, true, 1), row(1, false, 1)], 2, (r) => r.size, 1024);
    expect(page.items.map((r) => r.id)).toEqual([2, 1]);
    expect(page.nextCursor).toBeNull();
  });

  test('byte bound truncates and cursor resumes at the truncation point', () => {
    const rows = [row(3, false, 60), row(2, false, 60), row(1, false, 1)];
    const page = clipboardKeysetPage(rows, 3, (r) => r.size, 100);
    expect(page.items.map((r) => r.id)).toEqual([3]);
    expect(decodeClipboardCursor(page.nextCursor ?? undefined)?.id).toBe(3);
  });

  test('oversized first row still rides so paging progresses', () => {
    const page = clipboardKeysetPage([row(1, false, 5000)], 1, (r) => r.size, 100);
    expect(page.items.map((r) => r.id)).toEqual([1]);
    expect(page.nextCursor).toBeNull();
  });

  test('client fetch-all concatenates pages until nextCursor null', async () => {
    const pages = new Map<string | null, { items: number[]; nextCursor: string | null }>([
      [null, { items: [3, 2], nextCursor: 'c2' }],
      ['c2', { items: [1], nextCursor: null }],
    ]);
    const seen: (string | null)[] = [];
    const items = await fetchAllClipboardItems(async (cursor) => {
      seen.push(cursor);
      return pages.get(cursor)!;
    });
    expect(items).toEqual([3, 2, 1]);
    expect(seen).toEqual([null, 'c2']);
  });

  test('client fetch-all fails closed on a repeated cursor', async () => {
    await expect(
      fetchAllClipboardItems(async () => ({ items: [1], nextCursor: 'same' })),
    ).rejects.toThrow('Clipboard pagination made no progress');
  });
});
