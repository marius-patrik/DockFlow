import { describe, expect, test } from 'bun:test';
import { fetchAllKeysetPages } from '../../../packages/client/src/lib/fetch-all-keyset-pages';
import { decodeKeychainItemCursor } from '../../../packages/server/src/keychain/decode-keychain-item-cursor';
import { encodeKeychainItemCursor } from '../../../packages/server/src/keychain/encode-keychain-item-cursor';
import { keychainItemsKeysetPage } from '../../../packages/server/src/keychain/keychain-items-keyset-page';

/**
 * database.md §22: the keychain items list pages by (title, id)
 * keyset cursor; the panel pages through the whole vault instead
 * of stopping at the first page.
 */
const row = (id: string, title: string) => ({ id, title });

describe('keychain items keyset page (§22)', () => {
  test('a full probe page returns limit items and a cursor at the last returned row', () => {
    const page = keychainItemsKeysetPage(
      [row('a', 'Alpha'), row('b', 'Beta'), row('c', 'Gamma')],
      2,
    );
    expect(page.items.map((item) => item.id)).toEqual(['a', 'b']);
    expect(decodeKeychainItemCursor(page.nextCursor as string)).toEqual({
      title: 'Beta',
      id: 'b',
    });
  });

  test('items sharing a title page by the id tie-break', () => {
    const page = keychainItemsKeysetPage([row('a', 'Same'), row('b', 'Same'), row('c', 'Same')], 2);
    expect(page.items.map((item) => item.id)).toEqual(['a', 'b']);
    expect(decodeKeychainItemCursor(page.nextCursor as string)).toEqual({
      title: 'Same',
      id: 'b',
    });
  });

  test('an exact page-size result ends with a null cursor', () => {
    const page = keychainItemsKeysetPage([row('a', 'Alpha')], 1);
    expect(page.items.map((item) => item.id)).toEqual(['a']);
    expect(page.nextCursor).toBeNull();
  });

  test('an empty result is an empty page with a null cursor', () => {
    expect(keychainItemsKeysetPage([], 200)).toEqual({ items: [], nextCursor: null });
  });

  test('paging through every page returns each item exactly once, in order', async () => {
    const all = [
      row('a', 'Alpha'),
      row('b', 'Beta'),
      row('c', 'Beta'),
      row('d', 'Delta'),
      row('e', 'Echo'),
    ];
    const fetched = await fetchAllKeysetPages(async (cursor) => {
      const after = cursor ? decodeKeychainItemCursor(cursor) : null;
      const remaining = after
        ? all.filter(
            (item) =>
              item.title > after.title || (item.title === after.title && item.id > after.id),
          )
        : all;
      return keychainItemsKeysetPage(remaining.slice(0, 3), 2);
    });
    expect(fetched.map((item) => item.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  test('cursor codec round-trips titles with unicode and punctuation', () => {
    const cursor = { title: 'Příliš žluťoučký — kůň!', id: 'item-1' };
    expect(decodeKeychainItemCursor(encodeKeychainItemCursor(cursor))).toEqual(cursor);
  });

  test('malformed cursors refuse with a named error', () => {
    expect(() => decodeKeychainItemCursor('not-a-cursor')).toThrow('Invalid pagination cursor');
    expect(() =>
      decodeKeychainItemCursor(Buffer.from('{"title":1,"id":"a"}').toString('base64url')),
    ).toThrow('Invalid pagination cursor');
    expect(() =>
      decodeKeychainItemCursor(Buffer.from('{"title":"A","id":""}').toString('base64url')),
    ).toThrow('Invalid pagination cursor');
  });
});
