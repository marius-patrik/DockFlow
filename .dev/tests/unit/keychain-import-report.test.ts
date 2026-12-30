import { describe, expect, test } from 'bun:test';
import type {
  DecryptedItem,
  VaultItemRecord,
} from '@dockflow/plugin-keychain/functions/keychain-types';
import {
  analyseImport,
  type ImportedItem,
} from '@dockflow/plugin-keychain/functions/keychain-vault';

function login(title: string, username: string, password: string): ImportedItem {
  return {
    type: 'login',
    title,
    username,
    urls: [`https://${title.toLowerCase()}.example.com/login`],
    folder: '',
    tags: [],
    favourite: false,
    payload: { password, notes: '', totp: null },
  };
}

function vaultItem(item: ImportedItem, trashedAt: string | null = null): DecryptedItem {
  return {
    record: {
      id: `id-${item.title}`,
      type: item.type,
      title: item.title,
      username: item.username,
      urls: item.urls,
      trashedAt,
    } as VaultItemRecord,
    payload: item.payload,
  };
}

describe('analyseImport (import report with conflicts)', () => {
  test('classifies new, exact duplicate and changed-password conflict', () => {
    const existing = [vaultItem(login('GitHub', 'user', 'old-pass'))];
    const report = analyseImport(
      [
        login('GitHub', 'user', 'old-pass'),
        login('GitHub', 'user', 'new-pass'),
        login('GitLab', 'user', 'gl-pass'),
      ],
      existing,
    );
    expect(report.entries.map((entry) => entry.status)).toEqual(['duplicate', 'conflict', 'new']);
    expect(report.fresh).toBe(1);
    expect(report.duplicates).toBe(1);
    expect(report.conflicts).toBe(1);
    expect(report.entries[1]?.collidesWith).toBe('GitHub');
  });

  test('duplicates inside the same file collide with the first copy', () => {
    const report = analyseImport(
      [login('Bank', 'user', 'a'), login('Bank', 'user', 'a'), login('Bank', 'user', 'b')],
      [],
    );
    expect(report.entries.map((entry) => entry.status)).toEqual(['new', 'duplicate', 'conflict']);
  });

  test('trashed vault items and different usernames stay importable', () => {
    const existing = [vaultItem(login('GitHub', 'user', 'old-pass'), '2026-12-01T00:00:00Z')];
    const report = analyseImport(
      [login('GitHub', 'user', 'old-pass'), login('GitHub', 'work', 'old-pass')],
      existing,
    );
    expect(report.fresh).toBe(2);
  });
});
