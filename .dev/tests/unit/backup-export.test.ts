import { describe, expect, test } from 'bun:test';
import { buildBackupExport } from '@/lib/backup/build-backup-export';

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
