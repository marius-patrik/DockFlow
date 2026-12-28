import { describe, expect, test } from 'bun:test';
import { buildBackupExport } from '@/lib/backup/build-backup-export';
import { restoreBackupEntries } from '@/lib/backup/restore-backup-entries';
import { verifyBackupRestore } from '@/lib/backup/verify-backup-restore';

describe('verifyBackupRestore', () => {
  test('a real export verifies and round-trips entries exactly', () => {
    const backup = buildBackupExport(
      [
        ['dockflow-settings', '{"theme":"dark"}'],
        ['dockflow-layout', 'plain'],
      ],
      new Date('2026-12-28T12:00:00Z'),
    );
    const verified = verifyBackupRestore(JSON.stringify(backup));
    expect(verified.ok).toBe(true);
    if (!verified.ok) return;
    expect(verified.exportedAt).toBe('2026-12-28T12:00:00.000Z');
    expect(verified.entries).toEqual([
      ['dockflow-settings', '{"theme":"dark"}'],
      ['dockflow-layout', 'plain'],
    ]);
    const written = new Map<string, string>();
    const count = restoreBackupEntries(
      { setItem: (key, value) => written.set(key, value) },
      verified.entries,
    );
    expect(count).toBe(2);
    expect(written.get('dockflow-settings')).toBe('{"theme":"dark"}');
  });

  test('crafted secret and foreign keys are refused and counted', () => {
    const verified = verifyBackupRestore(
      JSON.stringify({
        app: 'dockflow',
        kind: 'local-backup',
        version: '0.1.1',
        exportedAt: '2026-12-28T12:00:00.000Z',
        entries: {
          'dockflow-settings': { theme: 'light' },
          'dockflow-auth-token': 'stolen',
          'other-app': 'x',
        },
        excludedSecretKeys: 0,
      }),
    );
    expect(verified.ok).toBe(true);
    if (!verified.ok) return;
    expect(verified.entries).toEqual([['dockflow-settings', '{"theme":"light"}']]);
    expect(verified.skippedSecretKeys).toBe(1);
    expect(verified.skippedForeignKeys).toBe(1);
  });

  test('invalid files name the exact reason', () => {
    expect(verifyBackupRestore('not json')).toEqual({ ok: false, reason: 'not-json' });
    expect(verifyBackupRestore('{"app":"other","kind":"local-backup","entries":{}}')).toEqual({
      ok: false,
      reason: 'not-dockflow-backup',
    });
    expect(
      verifyBackupRestore(JSON.stringify({ app: 'dockflow', kind: 'local-backup', entries: {} })),
    ).toEqual({ ok: false, reason: 'no-entries' });
  });
});
