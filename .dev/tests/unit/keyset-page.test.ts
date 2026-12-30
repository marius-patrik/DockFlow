import { describe, expect, test } from 'bun:test';
import { decodeKeysetCursor } from '../../../packages/server/src/decode-keyset-cursor';
import { decodeTupleCursor } from '../../../packages/server/src/decode-tuple-cursor';
import { encodeTupleCursor } from '../../../packages/server/src/encode-tuple-cursor';
import { keysetPage } from '../../../packages/server/src/keyset-page';
import {
  requireKeysetCursor,
  requireTupleCursor,
} from '../../../packages/server/src/require-keyset-cursor';

/**
 * database.md §22: the shared keyset page slicer + tuple cursor
 * behind the remaining list APIs (trash, shares, profiles, blob
 * versions, capability grants, CAD versions, node trash).
 */
describe('keysetPage (§22)', () => {
  const row = (id: string, at: string) => ({ id, createdAt: new Date(at) });

  test('probe row withheld, cursor at last returned row', () => {
    const page = keysetPage(
      [
        row('a', '2026-12-30T08:00:00.000Z'),
        row('b', '2026-12-30T09:00:00.000Z'),
        row('c', '2026-12-30T10:00:00.000Z'),
      ],
      2,
      (r) => ({ createdAt: r.createdAt.toISOString(), id: r.id }),
    );
    expect(page.items.map((r) => r.id)).toEqual(['a', 'b']);
    expect(decodeKeysetCursor(page.nextCursor as string)).toEqual({
      createdAt: '2026-12-30T09:00:00.000Z',
      id: 'b',
    });
  });

  test('exact page and empty page end with null cursor', () => {
    expect(
      keysetPage([row('a', '2026-12-30T08:00:00.000Z')], 1, (r) => ({
        createdAt: r.createdAt.toISOString(),
        id: r.id,
      })).nextCursor,
    ).toBeNull();
    expect(keysetPage([], 50, (r: { id: string }) => ({ createdAt: '', id: r.id }))).toEqual({
      items: [],
      nextCursor: null,
    });
  });

  test('tuple cursor round-trips non-timestamp keys', () => {
    const page = keysetPage(
      [
        { host: 'a', path: '/x' },
        { host: 'a', path: '/y' },
        { host: 'b', path: '/z' },
      ],
      2,
      (r) => ({ key: r.host, id: r.path }),
      encodeTupleCursor,
    );
    expect(decodeTupleCursor(page.nextCursor as string)).toEqual({ key: 'a', id: '/y' });
  });
});

describe('cursor guards (§22)', () => {
  test('absent cursor is null; malformed refuses BAD_REQUEST by name', () => {
    expect(requireKeysetCursor(undefined)).toBeNull();
    expect(requireTupleCursor(undefined)).toBeNull();
    expect(() => requireKeysetCursor('not-a-cursor')).toThrow('Invalid pagination cursor');
    expect(() => requireTupleCursor('not-a-cursor')).toThrow('Invalid pagination cursor');
    expect(() => decodeTupleCursor(encodeTupleCursor({ key: 'a', id: '' }))).toThrow(
      'Invalid pagination cursor',
    );
  });
});
