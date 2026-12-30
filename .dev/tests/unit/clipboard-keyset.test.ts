import { describe, expect, test } from 'bun:test';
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
});
