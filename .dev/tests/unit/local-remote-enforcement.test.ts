import { describe, expect, test } from 'bun:test';
import { accessSync, constants, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '../../..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');

// Patrik 2026-12-28: local branches always match remote, every commit
// straight to GitHub, enforced — not by convention.
describe('local=remote enforcement', () => {
  test('post-commit hook pushes the branch and is executable', () => {
    accessSync(path.join(root, '.githooks/post-commit'), constants.X_OK);
    const hook = read('.githooks/post-commit');
    expect(hook).toContain('git push');
    expect(hook).toContain('dev|main');
  });

  test('install-hooks replaces the /dev/null hooksPath that disabled hooks', () => {
    expect(read('.dev/scripts/install-hooks.ts')).toContain("'/dev/null'");
  });

  test('prepare installs hooks on every clone/install', () => {
    const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
    expect(pkg.scripts.prepare).toContain('install-hooks');
  });

  test('sync script fails on mismatch and has a CI stale check', () => {
    const sync = read('.dev/scripts/github-sync-branches.ts');
    expect(sync).toContain('process.exit(1)');
    expect(sync).toContain('--ci-stale-check');
    expect(read('.github/workflows/branch-sync-check.yml')).toContain('--ci-stale-check');
  });
});
