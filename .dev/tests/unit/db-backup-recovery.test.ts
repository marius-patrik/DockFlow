// biome-ignore-all lint/style/useNamingConvention: env var names are the fixture
import { describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  reconcileBlobRecovery,
  renderS3LifecycleConfig,
  renderS3ReplicationConfig,
  renderS3VersioningConfig,
} from '../../../packages/server/src/blob-recovery';
import { evaluateDbAlerts } from '../../../packages/server/src/database/evaluate-db-alerts';

import {
  buildDrillStatus,
  evaluateArchiveHealth,
  evaluateDrillStatus,
  parseDrillStatus,
  RESTORE_ACCEPTANCE_QUERIES,
  readDrillStatus,
  renderRecoveryPromise,
  resolveRecoveryPolicy,
  writeDrillStatus,
} from '../../scripts/recovery-core';
import { resolvePitrConfig } from '../../scripts/resolve-pitr-config';

const config = resolvePitrConfig({ DOCKFLOW_PITR_DIR: '/var/backups/dockflow-pitr' });

describe('recovery promise (row 37)', () => {
  test('RPO and PITR window derive from the PITR configuration', () => {
    const policy = resolveRecoveryPolicy({}, config);
    expect(policy.rpoSeconds).toBe(60);
    expect(policy.pitrWindowDays).toBe(14);
    const promise = renderRecoveryPromise(policy);
    expect(promise).toContain('RPO: 60s');
    expect(promise).toContain('last 14 day(s)');
    expect(promise).toContain('pg_dump is logical/per-tenant export only');
  });

  test('unconfigured off-site and encryption render as named gaps', () => {
    const promise = renderRecoveryPromise(resolveRecoveryPolicy({}, config));
    expect(promise).toContain('NOT CONFIGURED');
    expect(promise).toContain('DOCKFLOW_PITR_OFFSITE_DIR');
    expect(promise).toContain('DOCKFLOW_PITR_ENCRYPTION');
  });

  test('configured off-site copy and encryption close the gaps', () => {
    const policy = resolveRecoveryPolicy(
      { DOCKFLOW_PITR_OFFSITE_DIR: '/mnt/offsite/dockflow', DOCKFLOW_PITR_ENCRYPTION: 'age' },
      config,
    );
    const promise = renderRecoveryPromise(policy);
    expect(promise).toContain('/mnt/offsite/dockflow');
    expect(promise.split('\n').filter(Boolean).at(-1)).toBe('- Encryption at rest: age');
  });

  test('zero archive timeout cannot promise a bounded RPO', () => {
    const unbounded = resolvePitrConfig({
      DOCKFLOW_PITR_DIR: '/var/backups/dockflow-pitr',
      DOCKFLOW_PITR_ARCHIVE_TIMEOUT_SEC: '0',
    });
    expect(() => resolveRecoveryPolicy({}, unbounded)).toThrow('bounded RPO');
  });

  test('off-site beside the original and unknown encryption refuse', () => {
    expect(() =>
      resolveRecoveryPolicy({ DOCKFLOW_PITR_OFFSITE_DIR: '/var/backups/dockflow-pitr' }, config),
    ).toThrow('not off-site');
    expect(() => resolveRecoveryPolicy({ DOCKFLOW_PITR_ENCRYPTION: 'rot13' }, config)).toThrow(
      'DOCKFLOW_PITR_ENCRYPTION',
    );
  });
});

describe('archive monitoring (row 38)', () => {
  test('healthy archiver alerts nothing', () => {
    expect(
      evaluateArchiveHealth(
        {
          archivedCount: 10,
          failedCount: 0,
          lastSuccessAgeSeconds: 30,
          lastFailureAgeSeconds: null,
        },
        60,
      ),
    ).toEqual([]);
  });

  test('failures and stale success both alert', () => {
    const alerts = evaluateArchiveHealth(
      { archivedCount: 10, failedCount: 3, lastSuccessAgeSeconds: 7200, lastFailureAgeSeconds: 60 },
      60,
    );
    expect(alerts).toHaveLength(2);
    expect(alerts[0]).toContain('3 failure(s)');
    expect(alerts[1]).toContain('failing silently');
  });

  test('db alerts surface stale WAL archiving', () => {
    const alerts = evaluateDbAlerts({
      connections: 1,
      maxConnections: 100,
      poolWaiting: 0,
      longTransactions: 0,
      lockWaits: 0,
      outboxOldestPendingSeconds: null,
      deadTupleRatio: 0,
      cacheHitRatio: 0.99,
      pgStatStatements: true,
      walArchiveLastSuccessAgeSeconds: 7200,
    });
    expect(alerts.some((alert) => alert.includes('WAL archiving last succeeded'))).toBe(true);
  });
});

describe('restore drills (row 38)', () => {
  test('status round-trips through the file and staleness alerts', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'dockflow-drill-'));
    try {
      const file = path.join(dir, 'status.json');
      expect(readDrillStatus(file)).toBeNull();
      expect(evaluateDrillStatus(null, { drillCadenceDays: 30 })).toHaveLength(1);
      const status = buildDrillStatus({
        drill: 'pitr',
        ok: true,
        detail: 'drill ok',
        now: new Date('2026-12-01T00:00:00Z'),
      });
      writeDrillStatus(file, status);
      expect(readDrillStatus(file)).toEqual(status);
      expect(
        evaluateDrillStatus(status, { drillCadenceDays: 30 }, new Date('2026-12-15T00:00:00Z')),
      ).toEqual([]);
      const stale = evaluateDrillStatus(
        status,
        { drillCadenceDays: 30 },
        new Date('2027-02-01T00:00:00Z'),
      );
      expect(stale[0]).toContain('2026-12-01');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('failed drill alerts and malformed status refuses', () => {
    const failed = buildDrillStatus({ drill: 'backup', ok: false, detail: 'hash mismatch' });
    expect(evaluateDrillStatus(failed, { drillCadenceDays: 30 })[0]).toContain('FAILED');
    expect(() => parseDrillStatus('{"kind":"other"}')).toThrow('v1 record');
  });

  test('acceptance queries are read-only selects over core tables', () => {
    expect(RESTORE_ACCEPTANCE_QUERIES).toHaveLength(7);
    for (const query of RESTORE_ACCEPTANCE_QUERIES) {
      expect(query.sql.trim().toLowerCase().startsWith('select')).toBe(true);
    }
  });
});

describe('object storage recovery (row 39)', () => {
  const sha = (char: string) => char.repeat(64);
  const now = new Date('2026-12-30T00:00:00Z');

  test('versioning, lifecycle and replication render recovery-safe config', () => {
    expect(renderS3VersioningConfig()).toEqual({ Status: 'Enabled' });
    const lifecycle = renderS3LifecycleConfig({ keyPrefix: 'dockflow/' });
    expect(lifecycle.Rules[0]?.NoncurrentVersionExpiration.NoncurrentDays).toBeGreaterThanOrEqual(
      7,
    );
    expect(() => renderS3LifecycleConfig({ noncurrentVersionDays: 1 })).toThrow('GC grace');
    const replication = renderS3ReplicationConfig({
      roleArn: 'arn:aws:iam::123456789012:role/dockflow-replication',
      destinationBucketArn: 'arn:aws:s3:::dockflow-blobs-replica',
    });
    expect(replication.Rules[0]?.DeleteMarkerReplication.Status).toBe('Disabled');
    expect(() =>
      renderS3ReplicationConfig({ roleArn: 'nope', destinationBucketArn: 'arn:aws:s3:::x-bucket' }),
    ).toThrow('IAM role ARN');
  });

  test('reconciliation separates missing, within-grace and past-grace', () => {
    const result = reconcileBlobRecovery({
      referencedShas: new Set([sha('a'), sha('b')]),
      storeObjects: [
        { sha256: sha('a'), lastModified: now },
        { sha256: sha('c'), lastModified: new Date('2026-12-29T00:00:00Z') },
        { sha256: sha('d'), lastModified: new Date('2026-12-01T00:00:00Z') },
      ],
      now,
    });
    expect(result.missingReferenced).toEqual([sha('b')]);
    expect(result.orphanWithinGrace).toEqual([sha('c')]);
    expect(result.orphanPastGrace).toEqual([sha('d')]);
    expect(result.consistent).toBe(false);
  });

  test('catalogue fully present in store is consistent', () => {
    const result = reconcileBlobRecovery({
      referencedShas: new Set([sha('a')]),
      storeObjects: [{ sha256: sha('a'), lastModified: now }],
      now,
    });
    expect(result.consistent).toBe(true);
    expect(result.missingReferenced).toEqual([]);
  });
});
