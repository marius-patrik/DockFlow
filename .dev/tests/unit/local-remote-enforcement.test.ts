import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { accessSync, constants, copyFileSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '../../..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');

// 2026-12-28: local branches always match remote, every commit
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

  test('install-hooks skips cleanly outside a git checkout (container install)', () => {
    // The Dockerfile install layer copies only install-hooks.ts in
    // before `bun install`, with no .git/.githooks: prepare must
    // succeed as a no-op there instead of failing the image build.
    const dir = mkdtempSync(path.join(tmpdir(), 'dockflow-install-hooks-'));
    mkdirSync(path.join(dir, '.dev/scripts'), { recursive: true });
    copyFileSync(
      path.join(root, '.dev/scripts/install-hooks.ts'),
      path.join(dir, '.dev/scripts/install-hooks.ts'),
    );
    const run = spawnSync('bun', ['.dev/scripts/install-hooks.ts'], {
      cwd: dir,
      encoding: 'utf8',
    });
    expect(run.status).toBe(0);
    expect(run.stdout).toContain('install-hooks: skipping');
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
