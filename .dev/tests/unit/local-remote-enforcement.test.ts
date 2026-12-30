import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { accessSync, constants, copyFileSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseYaml } from '@/lib/parse-yaml';
import { tsStructure } from '../../scripts/ts-structure';

const root = path.resolve(import.meta.dir, '../../..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');

// 2026-12-28: local branches always match remote, every commit
// straight to GitHub, enforced — not by convention.
describe('local=remote enforcement', () => {
  test('post-commit hook pushes the branch and is executable', () => {
    accessSync(path.join(root, '.githooks/post-commit'), constants.X_OK);
    // Parsed shell: case arms (pattern -> command) and push commands.
    const lines = read('.githooks/post-commit').split('\n');
    const arms = Object.fromEntries(
      lines.flatMap((line) => {
        const arm = line.match(/^\s{2}([\w|]+)\)\s+(.+?)\s*;;$/);
        return arm ? [[arm[1], arm[2]] as const] : [];
      }),
    );
    expect(arms).toEqual({ 'dev|main': 'exit 0' });
    const pushes = lines.filter((line) => line.trimStart().startsWith('git push'));
    expect(pushes).toHaveLength(1);
    expect(lines.filter((line) => line.includes('git push -q origin'))).toHaveLength(2);
  });

  test('install-hooks replaces the /dev/null hooksPath that disabled hooks', () => {
    expect(tsStructure(read('.dev/scripts/install-hooks.ts')).stringLiterals).toContain(
      '/dev/null',
    );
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
    const sync = tsStructure(read('.dev/scripts/github-sync-branches.ts'));
    expect(sync.callArgs).toContain('process.exit(1)');
    expect(sync.stringLiterals).toContain('--ci-stale-check');
    const workflow = parseYaml<{
      jobs: Record<string, { steps: { run?: string }[] }>;
    }>(read('.github/workflows/branch-sync-check.yml'));
    const runs = Object.values(workflow.jobs).flatMap((job) =>
      job.steps.map((step) => step.run).filter(Boolean),
    );
    expect(runs).toContain('bun .dev/scripts/github-sync-branches.ts --ci-stale-check');
  });
});
