// biome-ignore-all lint/style/useNamingConvention: env var names are the fixture
import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { archiveCommand } from '../../scripts/archive-command';
import { executePitrRestore } from '../../scripts/execute-pitr-restore';
import { parseBackupLabel } from '../../scripts/parse-backup-label';
import { parseDbUrl } from '../../scripts/parse-db-url';
import { parseRecoveryTarget } from '../../scripts/parse-recovery-target';
import { planBaseBackup } from '../../scripts/plan-base-backup';
import { planPitrPrune } from '../../scripts/plan-pitr-prune';
import { planPitrRestore } from '../../scripts/plan-pitr-restore';
import { renderPitrServerSettings } from '../../scripts/render-pitr-server-settings';
import { resolvePitrConfig } from '../../scripts/resolve-pitr-config';

const config = resolvePitrConfig({ DOCKFLOW_PITR_DIR: '/var/backups/dockflow-pitr' });

describe('PITR config (TODO row 41)', () => {
  test('defaults derive WAL dir and retention from the base dir', () => {
    expect(config.walDir).toBe('/var/backups/dockflow-pitr/wal');
    expect(config.retentionDays).toBe(14);
    expect(config.archiveTimeoutSec).toBe(60);
  });

  test('every knob is configurable and validated', () => {
    const custom = resolvePitrConfig({
      DOCKFLOW_PITR_DIR: '/srv/pitr',
      DOCKFLOW_PITR_WAL_DIR: '/mnt/wal',
      DOCKFLOW_PITR_RETENTION_DAYS: '30',
      DOCKFLOW_PITR_ARCHIVE_TIMEOUT_SEC: '15',
      DOCKFLOW_PITR_MAX_WAL_SENDERS: '8',
      DOCKFLOW_PITR_WAL_KEEP_SIZE: '2GB',
    });
    expect(custom).toEqual({
      baseDir: '/srv/pitr',
      walDir: '/mnt/wal',
      retentionDays: 30,
      archiveTimeoutSec: 15,
      maxWalSenders: 8,
      walKeepSize: '2GB',
    });
    expect(() => resolvePitrConfig({})).toThrow('DOCKFLOW_PITR_DIR is required');
    expect(() => resolvePitrConfig({ DOCKFLOW_PITR_DIR: 'relative/pitr' })).toThrow('absolute');
    expect(() =>
      resolvePitrConfig({ DOCKFLOW_PITR_DIR: '/srv/pitr', DOCKFLOW_PITR_RETENTION_DAYS: '0' }),
    ).toThrow('DOCKFLOW_PITR_RETENTION_DAYS');
  });

  test('server settings enable WAL archiving into the archive', () => {
    const settings = renderPitrServerSettings(config);
    expect(settings).toContain("wal_level = 'replica'");
    expect(settings).toContain("archive_mode = 'on'");
    expect(settings).toContain(
      "archive_command = 'test ! -f ''/var/backups/dockflow-pitr/wal/%f''",
    );
    expect(settings).toContain('archive_timeout = 60s');
    expect(archiveCommand("/srv/wa'l")).toContain("'/srv/wa'\\''l/%f'");
  });
});

describe('PITR base backup + restore planning', () => {
  test('base backup argv is plain-format, archive-fed, password-free', () => {
    const plan = planBaseBackup({
      config,
      source: parseDbUrl('postgres://dockflow:secret@127.0.0.1:5432/dockflow', 'source'),
      now: new Date('2026-12-29T12:00:00Z'),
    });
    expect(plan.targetDir).toBe('/var/backups/dockflow-pitr/base-20261229T120000Z');
    expect(plan.argv).toContain('pg_basebackup');
    expect(plan.argv.join(' ')).toContain('-X none');
    expect(plan.argv.filter((a) => a.includes('secret'))).toEqual([]);
  });

  test('backup_label parsing finds the start WAL segment', () => {
    const parsed = parseBackupLabel(
      'START WAL LOCATION: 0/3000028 (file 000000010000000000000003)\nLABEL: dockflow-x\n',
    );
    expect(parsed).toEqual({ startWalFile: '000000010000000000000003', label: 'dockflow-x' });
  });

  test('recovery targets parse and validate', () => {
    expect(parseRecoveryTarget('immediate')).toEqual({ kind: 'immediate' });
    expect(parseRecoveryTarget('time:2026-12-29T12:00:00Z')).toEqual({
      kind: 'time',
      value: '2026-12-29T12:00:00.000Z',
    });
    expect(parseRecoveryTarget('lsn:0/1a2b3c4')).toEqual({ kind: 'lsn', value: '0/1A2B3C4' });
    expect(() => parseRecoveryTarget('time:not-a-date')).toThrow('not a valid timestamp');
    expect(() => parseRecoveryTarget('yesterday')).toThrow('recovery target must be');
  });

  test('restore materialises recovery settings and signal', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'pitr-test-'));
    try {
      const local = resolvePitrConfig({ DOCKFLOW_PITR_DIR: path.join(root, 'pitr') });
      const base = path.join(local.baseDir, 'base-20261229T120000Z');
      mkdirSync(path.join(base, 'pg_wal'), { recursive: true });
      mkdirSync(local.walDir, { recursive: true });
      writeFileSync(path.join(base, 'backup_label'), 'LABEL: x\n');
      writeFileSync(path.join(base, 'PG_VERSION'), '17\n');
      writeFileSync(path.join(base, 'pg_wal', '000000010000000000000003'), 'stale');
      const plan = planPitrRestore({
        config: local,
        baseBackupDir: base,
        targetDir: path.join(root, 'restored'),
        target: parseRecoveryTarget('time:2026-12-29T12:30:00Z'),
        port: 5544,
      });
      executePitrRestore(plan);
      const autoConf = Object.fromEntries(
        readFileSync(path.join(root, 'restored', 'postgresql.auto.conf'), 'utf8')
          .split('\n')
          .filter((line) => line.includes(' = '))
          .map((line) => {
            const eq = line.indexOf(' = ');
            return [line.slice(0, eq), line.slice(eq + 3)] as const;
          }),
      );
      expect(autoConf).toEqual({
        restore_command: `'cp ''${local.walDir}/%f'' %p'`,
        recovery_target_time: "'2026-12-29 12:30:00.000+00'",
        recovery_target_action: "'promote'",
        port: '5544',
      });
      expect(readFileSync(path.join(root, 'restored', 'recovery.signal'), 'utf8')).toBe('');
      expect(() =>
        planPitrRestore({
          config: local,
          baseBackupDir: base,
          targetDir: path.join(local.walDir, 'inside-archive'),
          target: { kind: 'immediate' },
        }),
      ).toThrow('outside the backup/archive trees');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test('prune keeps the newest base and its WAL, removes older', () => {
    const plan = planPitrPrune({
      config,
      now: new Date('2026-12-29T00:00:00Z'),
      baseEntries: [
        { name: 'base-20261201T000000Z', startWalFile: '000000010000000000000001' },
        { name: 'base-20261220T000000Z', startWalFile: '000000010000000000000005' },
        { name: 'base-20261228T000000Z', startWalFile: '000000010000000000000009' },
      ],
      walFiles: [
        '000000010000000000000001',
        '000000010000000000000004',
        '000000010000000000000005',
        '00000001000000000000000A',
      ],
    });
    expect(plan.removeBaseBackups).toEqual(['/var/backups/dockflow-pitr/base-20261201T000000Z']);
    expect(plan.keepBaseBackups).toHaveLength(2);
    expect(plan.removeWalFiles).toEqual([
      '/var/backups/dockflow-pitr/wal/000000010000000000000001',
      '/var/backups/dockflow-pitr/wal/000000010000000000000004',
    ]);
  });
});
