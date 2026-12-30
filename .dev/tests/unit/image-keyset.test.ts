import { describe, expect, test } from 'bun:test';
import { fetchAllKeysetPages } from '../../../packages/client/src/lib/fetch-all-keyset-pages';
import { decodeKeysetCursor } from '../../../packages/server/src/decode-keyset-cursor';
import { imageKeysetPage } from '../../../packages/server/src/image-keyset-page';

/**
 * database.md §22: the image documents list pages by
 * (updatedAt, id) keyset cursor; the panel pages through the
 * whole list so it sees every own and shared document.
 */
const doc = (id: string, updatedAt: string) => ({ id, updatedAt });

describe('image keyset page (§22)', () => {
  test('sorts newest first and returns a cursor at the last returned document', () => {
    const page = imageKeysetPage(
      [
        doc('a', '2026-12-30T08:00:00.000Z'),
        doc('c', '2026-12-30T10:00:00.000Z'),
        doc('b', '2026-12-30T09:00:00.000Z'),
      ],
      { limit: 2 },
    );
    expect(page.items.map((item) => item.id)).toEqual(['c', 'b']);
    expect(decodeKeysetCursor(page.nextCursor as string)).toEqual({
      createdAt: '2026-12-30T09:00:00.000Z',
      id: 'b',
    });
  });

  test('the next page resumes after the cursor tuple', () => {
    const docs = [
      doc('c', '2026-12-30T10:00:00.000Z'),
      doc('b', '2026-12-30T09:00:00.000Z'),
      doc('a', '2026-12-30T08:00:00.000Z'),
    ];
    const first = imageKeysetPage(docs, { limit: 2 });
    const second = imageKeysetPage(docs, { cursor: first.nextCursor as string, limit: 2 });
    expect(second.items.map((item) => item.id)).toEqual(['a']);
    expect(second.nextCursor).toBeNull();
  });

  test('documents sharing an updatedAt page by the id tie-break', () => {
    const at = '2026-12-30T10:00:00.000Z';
    const docs = [doc('a', at), doc('c', at), doc('b', at)];
    const first = imageKeysetPage(docs, { limit: 2 });
    expect(first.items.map((item) => item.id)).toEqual(['c', 'b']);
    const second = imageKeysetPage(docs, { cursor: first.nextCursor as string, limit: 2 });
    expect(second.items.map((item) => item.id)).toEqual(['a']);
    expect(second.nextCursor).toBeNull();
  });

  test('an exact page-size result ends with a null cursor', () => {
    const page = imageKeysetPage([doc('a', '2026-12-30T10:00:00.000Z')], { limit: 1 });
    expect(page.items.map((item) => item.id)).toEqual(['a']);
    expect(page.nextCursor).toBeNull();
  });

  test('an empty result is an empty page with a null cursor', () => {
    expect(imageKeysetPage([], { limit: 50 })).toEqual({ items: [], nextCursor: null });
  });

  test('malformed cursors refuse with a named error', () => {
    expect(() => imageKeysetPage([], { cursor: 'not-a-cursor', limit: 50 })).toThrow(
      'Invalid pagination cursor',
    );
  });
});

describe('fetchAllKeysetPages for image.list (§22)', () => {
  test('concatenates every page in order', async () => {
    const docs = [
      doc('c', '2026-12-30T10:00:00.000Z'),
      doc('b', '2026-12-30T09:00:00.000Z'),
      doc('a', '2026-12-30T08:00:00.000Z'),
    ];
    const items = await fetchAllKeysetPages(async (cursor) =>
      imageKeysetPage(docs, { cursor: cursor ?? undefined, limit: 2 }),
    );
    expect(items.map((item) => item.id)).toEqual(['c', 'b', 'a']);
  });

  test('a repeated cursor refuses instead of looping', async () => {
    await expect(
      fetchAllKeysetPages(async () => ({
        items: [doc('a', '2026-12-30T10:00:00.000Z')],
        nextCursor: 'same',
      })),
    ).rejects.toThrow('Keyset pagination made no progress');
  });
});
