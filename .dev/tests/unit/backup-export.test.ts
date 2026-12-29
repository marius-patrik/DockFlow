import { describe, expect, test } from 'bun:test';
import { setCurrentAccount } from '@/lib/account-epoch';
import { buildBackupExport } from '@/lib/backup/build-backup-export';
import { isCurrentAccountBackupKey } from '@/lib/backup/is-current-account-backup-key';

describe('buildBackupExport', () => {
  test('exports Dockflow entries with JSON parsed and manifest stamped', () => {
    const backup = buildBackupExport(
      [
        ['dockflow-settings', '{"theme":"dark"}'],
        ['dockflow-layout', 'plain'],
        ['other-app', '{"x":1}'],
      ],
      new Date('2026-12-28T12:00:00Z'),
    );
    expect(backup.kind).toBe('local-backup');
    expect(backup.exportedAt).toBe('2026-12-28T12:00:00.000Z');
    expect(backup.entries).toEqual({
      'dockflow-settings': { theme: 'dark' },
      'dockflow-layout': 'plain',
    });
    expect(backup.excludedSecretKeys).toBe(0);
  });

  test('secret-looking keys are excluded and counted in the manifest', () => {
    const backup = buildBackupExport([
      ['dockflow-settings', '{}'],
      ['dockflow-auth-token', 'abc'],
      ['dockflow-keychain-vault', 'def'],
      ['dockflow-api-key', 'ghi'],
    ]);
    expect(Object.keys(backup.entries)).toEqual(['dockflow-settings']);
    expect(backup.excludedSecretKeys).toBe(3);
  });
});

describe('isCurrentAccountBackupKey (row 39)', () => {
  test('export carries the current account entries and the device registry', () => {
    setCurrentAccount('alice');
    try {
      expect(isCurrentAccountBackupKey('dockflow-settings:alice')).toBe(true);
      expect(isCurrentAccountBackupKey('dockflow-kicad-clipboard-alice')).toBe(true);
      expect(isCurrentAccountBackupKey('dockflow.remote-servers.v1')).toBe(true);
      expect(isCurrentAccountBackupKey('dockflow-settings:bob')).toBe(false);
      expect(isCurrentAccountBackupKey('dockflow-settings:anonymous')).toBe(false);
      expect(isCurrentAccountBackupKey('dockflow-settings')).toBe(false);
    } finally {
      setCurrentAccount(null);
    }
  });
});
