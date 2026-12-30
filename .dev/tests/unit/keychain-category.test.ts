import { describe, expect, test } from 'bun:test';
import type { VaultItemRecord } from '@dockflow/plugin-keychain/functions/keychain-types';
import { countKeychainCategory } from '../../../packages/client/src/components/keychain/count-keychain-category';

function record(partial: Partial<VaultItemRecord>): VaultItemRecord {
  return {
    id: 'id',
    type: 'login',
    title: 'Title',
    username: '',
    urls: [],
    folder: '',
    tags: [],
    favourite: false,
    encryptedPayload: '',
    trashedAt: null,
    createdAt: '',
    updatedAt: '',
    ...partial,
  } as VaultItemRecord;
}

describe('countKeychainCategory', () => {
  const records = [
    record({ id: 'a', favourite: true, folder: 'Work' }),
    record({ id: 'b', type: 'card' }),
    record({ id: 'c', favourite: true, trashedAt: '2026-12-27' }),
  ];

  test('counts all/favourites/type/folder excluding trash', () => {
    expect(countKeychainCategory(records, 'all')).toBe(2);
    expect(countKeychainCategory(records, 'favourites')).toBe(1);
    expect(countKeychainCategory(records, 'login')).toBe(1);
    expect(countKeychainCategory(records, 'card')).toBe(1);
    expect(countKeychainCategory(records, 'folder:Work')).toBe(1);
  });

  test('counts trash only', () => {
    expect(countKeychainCategory(records, 'trash')).toBe(1);
  });
});
