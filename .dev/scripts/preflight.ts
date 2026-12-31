/**
 * Local gate before push (2026-12-28 efficiency): catch the
 * failures CI would reject — format, lint, import order, conflict
 * markers, invalid JSON/YAML, test weakening (added skip/retry/
 * tautology in test/smoke files) — on changed files only, in seconds,
 * instead of a full CI run (median 5.7m measured) plus a bot
 * format/rebase cycle that invalidates every other open PR.
 *
 *   bun run preflight            # vs origin/dev
 *   bun run preflight -- --base origin/main --fix
 *   bun run preflight -- --staged  # staged files only (pre-commit hook)
 *
 * Automatic: .githooks/pre-commit runs --staged on every commit
 * (opt out per commit with DOCKFLOW_NO_PREFLIGHT=1), so the gate
 * no longer depends on remembering to run it before push. Hooks
 * cannot enforce on the Muse VM (install-hooks.ts header); there
 * CI + land-batch local gate remain the enforcement.
 *
 * --fix applies Biome formatting/import fixes and leaves them in the
 * working tree to commit. Exit 1 on any failure. Full gate remains
 * `bun run verify`; CI remains the merge gate.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { findTestWeakening } from './ci-classify';
import { smokeRegistry } from './smoke-registry';

const root = path.resolve(import.meta.dir, '../..');
const argv = process.argv.slice(2);
const baseIdx = argv.indexOf('--base');
const base: string = (baseIdx >= 0 ? argv[baseIdx + 1] : undefined) ?? 'origin/dev';
const fix = argv.includes('--fix');
const stagedOnly = argv.includes('--staged');
const pushGate = argv.includes('--push');

/** Slices claim outside PLAN; only the integrator batch updates it. */
export function planEditAllowed(changed: string[], integrator: boolean): boolean {
  return integrator || !changed.some((f) => f === '.agents/PLAN.md' || f === 'PLAN.md');
}

/** Files Biome can check (pure, unit-tested). */
export function checkableFiles(files: string[]): string[] {
  return files.filter((f) => /\.(ts|tsx|js|jsx|json|css)$/.test(f));
}

/** Biome binary: this worktree's install, else the main checkout's
 * (linked worktrees share it via the git common dir), else PATH. */
export function resolveBiome(
  rootDir: string,
  commonDir: string | undefined,
  exists: (p: string) => boolean = existsSync,
): string {
  const candidates = [
    path.join(rootDir, 'node_modules', '.bin', 'biome'),
    ...(commonDir
      ? [path.join(path.resolve(rootDir, commonDir), '..', 'node_modules', '.bin', 'biome')]
      : []),
  ];
  return candidates.find((c) => exists(c)) ?? 'biome';
}

/** Push-path enforcement decision (pure, unit-tested): preflight
 * gates a push of exactly the checked-out branch (the sanctioned
 * github-push path; VM hooks are wiped by the git wrapper, so this
 * is the VM enforcement). Batch/--all pushes of other branches are
 * gated by land-all's own verify; explicit skip is loud, never
 * silent. */
export function shouldPreflight(input: {
  branches: string[];
  current: string;
  skip: boolean;
}): boolean {
  if (input.skip) return false;
  return input.branches.length === 1 && input.branches[0] === input.current && input.current !== '';
}

async function run(cmd: string[]): Promise<{ code: number; out: string }> {
  let proc: Bun.Subprocess<'ignore', 'pipe', 'pipe'>;
  try {
    proc = Bun.spawn(cmd, { cwd: root, stdout: 'pipe', stderr: 'pipe' });
  } catch (error) {
    return {
      code: 127,
      out: `${cmd[0]}: ${error instanceof Error ? error.message : String(error)} (install deps: bun install)`,
    };
  }
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return { code, out: `${out}\n${err}` };
}

async function main() {
  const started = Date.now();
  const diff = stagedOnly
    ? { code: 0, out: '' }
    : await run(['git', 'diff', '--name-only', `${base}...HEAD`]);
  const staged = await run(
    stagedOnly
      ? ['git', 'diff', '--cached', '--name-only', '--diff-filter=ACMR']
      : ['git', 'diff', '--name-only', 'HEAD'],
  );
  const untracked = stagedOnly
    ? { code: 0, out: '' }
    : await run(['git', 'ls-files', '--others', '--exclude-standard']);
  const changed = [
    ...new Set(
      `${diff.out}\n${staged.out}\n${untracked.out}`
        .split('\n')
        .map((l) => l.trim())
        .filter((f) => f && existsSync(path.join(root, f))),
    ),
  ];
  const failures: string[] = [];
  for (const file of changed) {
    const text = readFileSync(path.join(root, file), 'utf8');
    if (/^(<{7}|={7}|>{7}) /m.test(text)) failures.push(`conflict markers in ${file}`);
    if (file.endsWith('.json')) {
      try {
        JSON.parse(text);
      } catch {
        failures.push(`invalid JSON in ${file}`);
      }
    }
  }
  // Test-weakening gate: added skip/retry/tautology in test or smoke
  // files fails before push. A skip registered in the same change in
  // flaky-quarantine.yaml is the legal path (verify's flaky gate
  // validates the entry); everything else is weakening.
  // Smoke membership derives from the registry (every lane,
  // manual included), never a restated glob.
  const testPaths = ['.dev/tests', ...smokeRegistry(root).map((s) => s.path)];
  const testDiffs = stagedOnly
    ? [await run(['git', 'diff', '--cached', '--', ...testPaths])]
    : [
        await run(['git', 'diff', `${base}...HEAD`, '--', ...testPaths]),
        await run(['git', 'diff', 'HEAD', '--', ...testPaths]),
      ];
  const weakening = findTestWeakening(testDiffs.map((d) => d.out).join('\n'), {
    allowSkip: changed.includes('flaky-quarantine.yaml'),
  });
  for (const finding of weakening) failures.push(`test weakening: ${finding}`);
  if (!planEditAllowed(changed, process.env.DOCKFLOW_INTEGRATOR === '1'))
    failures.push(
      'PLAN edit in slice: claim via bun run efficiency claim; integrator updates PLAN once per batch (DOCKFLOW_INTEGRATOR=1 for integrator)',
    );
  if (pushGate && !stagedOnly) {
    const forecast = await run(['git', 'merge-tree', '--write-tree', base, 'HEAD']);
    if (forecast.code !== 0)
      failures.push(
        `conflict forecast vs ${base}: rebase/fix before push\n${forecast.out.slice(-1500)}`,
      );
    const targeted = changed.filter((f) => /^\.dev\/tests\/unit\/.+\.test\.ts$/.test(f));
    if (targeted.length > 0) {
      const tests = await run(['bun', 'test', ...targeted.map((f) => `./${f}`)]);
      if (tests.code !== 0) failures.push(`targeted tests:\n${tests.out.slice(-3000)}`);
    }
  }
  const checkable = checkableFiles(changed);
  if (checkable.length > 0) {
    const common = await run(['git', 'rev-parse', '--git-common-dir']);
    const biome = resolveBiome(root, common.code === 0 ? common.out.trim() : undefined);
    const r = await run([
      biome,
      'check',
      '--no-errors-on-unmatched',
      ...(fix ? ['--write'] : []),
      ...checkable,
    ]);
    if (r.code !== 0) failures.push(`biome check:\n${r.out.slice(-3000)}`);
  }
  const secs = ((Date.now() - started) / 1000).toFixed(1);
  if (failures.length > 0) {
    console.error(
      `preflight FAIL (${changed.length} changed file(s), ${secs}s)\n${failures.join('\n')}`,
    );
    console.error(
      'Fix locally (bun run preflight -- --fix), commit, then push. Do not let CI find this.',
    );
    process.exit(1);
  }
  console.log(
    `preflight PASS (${changed.length} changed file(s) ${stagedOnly ? 'staged' : `vs ${base}`}, ${secs}s)`,
  );
}

if (import.meta.main) await main();
