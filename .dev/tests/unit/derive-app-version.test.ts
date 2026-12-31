import { afterEach, describe, expect, test } from 'bun:test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { commitCountFromVersion } from '../../../packages/client/src/lib/help/commit-count-from-version';
import { deriveAppVersion } from '../../../packages/server/src/derive-app-version';
import { readCommitCount } from '../../../packages/server/src/read-commit-count';

const repoRoot = path.resolve(import.meta.dir, '../../..');
const savedOverride = process.env.DOCKFLOW_COMMIT_COUNT;

afterEach(() => {
  if (savedOverride === undefined) delete process.env.DOCKFLOW_COMMIT_COUNT;
  else process.env.DOCKFLOW_COMMIT_COUNT = savedOverride;
});

describe('shared commit-count derivation', () => {
  test('DOCKFLOW_COMMIT_COUNT override derives without a checkout', () => {
    process.env.DOCKFLOW_COMMIT_COUNT = '6347';
    // A missing directory: no checkout can be read from it, wherever
    // the system temp dir happens to live.
    const nowhere = path.join(mkdtempSync(path.join(tmpdir(), 'dockflow-')), 'no-checkout');
    expect(deriveAppVersion({ baseVersion: '3.6340.0', cwd: nowhere })).toBe('3.6340.4');
  });

  test('no checkout and no override falls back to the stamped version', () => {
    delete process.env.DOCKFLOW_COMMIT_COUNT;
    const nowhere = path.join(mkdtempSync(path.join(tmpdir(), 'dockflow-')), 'no-checkout');
    expect(readCommitCount(nowhere)).toBeNull();
    expect(deriveAppVersion({ baseVersion: '0.1.6241', cwd: nowhere })).toBe('0.1.6241');
    expect(deriveAppVersion({ baseVersion: '0.1.6241', cwd: nowhere, fallback: '0.1.6000' })).toBe(
      '0.1.6000',
    );
  });

  test('derived version parts sum to this checkout commit count', () => {
    delete process.env.DOCKFLOW_COMMIT_COUNT;
    const count = readCommitCount(repoRoot);
    expect(count).toBeGreaterThan(0);
    const derived = deriveAppVersion({ baseVersion: '0.1.0', cwd: repoRoot });
    expect(commitCountFromVersion(derived)).toBe(count);
  });
});
