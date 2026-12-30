import { describe, expect, test } from 'bun:test';
import { fetchAllKeysetPages } from '../../../packages/client/src/lib/fetch-all-keyset-pages';
import { decodePdfAnnotationCursor } from '../../../packages/server/src/decode-pdf-annotation-cursor';
import { encodePdfAnnotationCursor } from '../../../packages/server/src/encode-pdf-annotation-cursor';
import { pdfAnnotationsKeysetPage } from '../../../packages/server/src/pdf-annotations-keyset-page';

/**
 * database.md §22: `pdf.annotations.list` pages by the
 * `(page, created_at, id)` ascending keyset tuple in reading
 * order; the Document host pages through the whole file.
 */
const row = (id: number, page: number, createdAt: string) => ({
  id,
  page,
  createdAt: new Date(createdAt),
});

describe('pdf annotations keyset page (§22)', () => {
  test('cursor carries the last returned tuple when more rows remain', () => {
    const page = pdfAnnotationsKeysetPage(
      [
        row(1, 0, '2026-12-30T08:00:00.000Z'),
        row(2, 0, '2026-12-30T09:00:00.000Z'),
        row(3, 1, '2026-12-30T08:30:00.000Z'),
      ],
      2,
    );
    expect(page.items.map((item) => item.id)).toEqual([1, 2]);
    expect(decodePdfAnnotationCursor(page.nextCursor as string)).toEqual({
      page: 0,
      createdAt: '2026-12-30T09:00:00.000Z',
      id: 2,
    });
  });

  test('an exact page-size result ends with a null cursor', () => {
    const page = pdfAnnotationsKeysetPage([row(1, 0, '2026-12-30T08:00:00.000Z')], 1);
    expect(page.items.map((item) => item.id)).toEqual([1]);
    expect(page.nextCursor).toBeNull();
  });

  test('an empty result is an empty page with a null cursor', () => {
    expect(pdfAnnotationsKeysetPage([], 200)).toEqual({ items: [], nextCursor: null });
  });

  test('cursor round-trips page, timestamp and id', () => {
    const cursor = { page: 12, createdAt: '2026-12-30T10:00:00.000Z', id: 42 };
    expect(decodePdfAnnotationCursor(encodePdfAnnotationCursor(cursor))).toEqual(cursor);
  });

  test('malformed cursors refuse with a named error', () => {
    expect(() => decodePdfAnnotationCursor('not-a-cursor')).toThrow('Invalid pagination cursor');
    expect(() =>
      decodePdfAnnotationCursor(
        Buffer.from(
          JSON.stringify({ page: -1, createdAt: '2026-12-30T10:00:00.000Z', id: 1 }),
        ).toString('base64url'),
      ),
    ).toThrow('Invalid pagination cursor');
    expect(() =>
      decodePdfAnnotationCursor(
        Buffer.from(JSON.stringify({ page: 0, createdAt: 'not-a-date', id: 1 })).toString(
          'base64url',
        ),
      ),
    ).toThrow('Invalid pagination cursor');
    expect(() =>
      decodePdfAnnotationCursor(
        Buffer.from(
          JSON.stringify({ page: 0, createdAt: '2026-12-30T10:00:00.000Z', id: 0 }),
        ).toString('base64url'),
      ),
    ).toThrow('Invalid pagination cursor');
  });
});

describe('fetchAllKeysetPages for pdf.annotations.list (§22)', () => {
  test('concatenates every page in reading order', async () => {
    const rows = [
      row(1, 0, '2026-12-30T08:00:00.000Z'),
      row(2, 0, '2026-12-30T09:00:00.000Z'),
      row(3, 1, '2026-12-30T08:30:00.000Z'),
    ];
    const items = await fetchAllKeysetPages(async (cursor) => {
      const after = cursor ? decodePdfAnnotationCursor(cursor) : null;
      const remaining = after
        ? rows.filter(
            (item) =>
              item.page > after.page ||
              (item.page === after.page &&
                (item.createdAt.toISOString() > after.createdAt ||
                  (item.createdAt.toISOString() === after.createdAt && item.id > after.id))),
          )
        : rows;
      return pdfAnnotationsKeysetPage(remaining, 2);
    });
    expect(items.map((item) => item.id)).toEqual([1, 2, 3]);
  });

  test('a repeated cursor refuses instead of looping', async () => {
    await expect(
      fetchAllKeysetPages(async () => ({
        items: [row(1, 0, '2026-12-30T08:00:00.000Z')],
        nextCursor: 'same',
      })),
    ).rejects.toThrow('Keyset pagination made no progress');
  });
});
