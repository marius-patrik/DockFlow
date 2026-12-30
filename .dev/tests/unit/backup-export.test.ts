import { describe, expect, test } from 'bun:test';
import { setCurrentAccount } from '@dockflow/lib/account-epoch';
import { buildBackupExport } from '@/lib/backup/build-backup-export';
import { isCurrentAccountBackupKey } from '@/lib/backup/is-current-account-backup-key';
import { setCurrentAccount } from '@/lib/set-current-account';

describe('buildBackupExport', () => {
  test('exports Dockflow entries with JSON parsed and manifest stamped', () => {
    setCurrentAccount('alice');
    try {
      const backup = buildBackupExport(
        [
          ['dockflow-settings:alice', '{"theme":"dark"}'],
          ['dockflow-layout:alice', 'plain'],
          ['other-app', '{"x":1}'],
        ],
        new Date('2026-12-28T12:00:00Z'),
      );
      expect(backup.kind).toBe('local-backup');
      expect(backup.exportedAt).toBe('2026-12-28T12:00:00.000Z');
      expect(backup.entries).toEqual({
        'dockflow-settings:alice': { theme: 'dark' },
        'dockflow-layout:alice': 'plain',
      });
      expect(backup.excludedSecretKeys).toBe(0);
    } finally {
      setCurrentAccount(null);
    }
  });

  test('secret-looking keys are excluded and counted in the manifest', () => {
    setCurrentAccount('alice');
    try {
      const backup = buildBackupExport([
        ['dockflow-settings:alice', '{}'],
        ['dockflow-auth-token', 'abc'],
        ['dockflow-keychain-vault', 'def'],
        ['dockflow-api-key', 'ghi'],
      ]);
      expect(Object.keys(backup.entries)).toEqual(['dockflow-settings:alice']);
      expect(backup.excludedSecretKeys).toBe(3);
    } finally {
      setCurrentAccount(null);
    }
  });

  test('stale unscoped and other-account keys never enter the export', () => {
    setCurrentAccount('alice');
    try {
      const backup = buildBackupExport([
        ['dockflow-settings:alice', '{"theme":"dark"}'],
        ['dockflow-settings', '{"theme":"stale-legacy"}'],
        ['dockflow-settings:bob', '{"theme":"light"}'],
        ['dockflow-settings:anonymous', '{"theme":"anon"}'],
        ['dockflow.remote-servers.v1', '{"servers":[]}'],
      ]);
      expect(backup.entries).toEqual({
        'dockflow-settings:alice': { theme: 'dark' },
        'dockflow.remote-servers.v1': { servers: [] },
      });
    } finally {
      setCurrentAccount(null);
    }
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
