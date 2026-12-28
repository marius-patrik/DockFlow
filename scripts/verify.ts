/**
 * Dockflow verification system:
 * `bun run verify [--quick] [--no-headless] [--require-headless]`
 *
 * Runs, in order: docs presence/freshness, parity checkbox counts,
 * format check, lint, typecheck, unit tests (tests/unit, bun test),
 * build, smoke tests (scripts/*-smoke.ts), and headless screenshot/DOM
 * + flow checks (scripts/e2e-flow.ts) when Chrome + the dev server are
 * available. Prints a pass/fail/skip summary; exit 1 if anything failed.
 * --quick skips build + headless. --require-headless (CI) turns a
 * missing Chrome/dev server into a failure instead of a skip, so a
 * green CI run always includes the unit + e2e tests. Nothing here
 * writes to the repo except build output (dist/) and a temp
 * screenshot. See docs/plans/test-floor.md.
 */
import { createHash } from 'node:crypto';
import { existsSync, globSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { parseYaml } from '../src/lib/parse-yaml';
import { resolveChromeBin } from './chrome-bin';
import { collectParityCounts, totalParityCounts } from './parity-count';
import { PERF_BUDGET } from './perf-budget';

const root = path.resolve(import.meta.dir, '..');
const quick = process.argv.includes('--quick');
const requireHeadless = process.argv.includes('--require-headless');
const noHeadless = quick || process.argv.includes('--no-headless');
type Status = 'pass' | 'fail' | 'skip' | 'warn';
const results: { name: string; status: Status; detail: string }[] = [];

function record(name: string, status: Status, detail = '') {
  results.push({ name, status, detail });
  const mark = { pass: '✓', fail: '✗', skip: '–', warn: '!' }[status];
  console.log(`${mark} ${name}${detail ? ` — ${detail}` : ''}`);
}

async function run(
  name: string,
  cmd: string[],
  opts: { timeoutMs?: number; cwd?: string } = {},
): Promise<boolean> {
  const started = Date.now();
  try {
    const proc = Bun.spawn(cmd, {
      cwd: opts.cwd ?? root,
      stdout: 'pipe',
      stderr: 'pipe',
    });
    const timer = setTimeout(() => proc.kill(), opts.timeoutMs ?? 600_000);
    const [out, err, code] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    clearTimeout(timer);
    const secs = ((Date.now() - started) / 1000).toFixed(1);
    if (code === 0) {
      record(name, 'pass', `${secs}s`);
      return true;
    }
    record(name, 'fail', `exit ${code}, ${secs}s`);
    const lines = `${out}\n${err}`.trim().split('\n');
    // Failure lines first (smoke FAILs / tsc errors sit far above the
    // tail), then the tail for context.
    const failures = lines.filter((l) => /^(FAIL|.*\(fail\))|error TS\d+/.test(l)).slice(0, 40);
    const shown = [...failures, ...lines.slice(-15)];
    console.log(shown.map((l) => `    ${l}`).join('\n'));
    return false;
  } catch (e) {
    record(name, 'fail', String(e));
    return false;
  }
}

async function git(args: string[]): Promise<string> {
  const proc = Bun.spawn(['git', ...args], { cwd: root, stdout: 'pipe', stderr: 'pipe' });
  const [out] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
  return out.trim();
}

// --- Docs presence + freshness -------------------------------------------
// Notes live in .agents/notes/; root `docs` is a symlink to it (Patrik 2026-12-27).
// Filesystem checks may use docs/, but git pathspecs need the real path.
const docFiles = ['AGENTS.md', 'docs/PRD.md', 'docs/adr/README.md'];
for (const f of docFiles) {
  record(`docs present: ${f}`, existsSync(path.join(root, f)) ? 'pass' : 'fail');
}
const adrCount = globSync('docs/adr/[0-9]*.md', { cwd: root }).length;
record('ADRs present', adrCount > 0 ? 'pass' : 'fail', `${adrCount} ADRs`);

// Freshness: commits since docs (PRD/ADR/AGENTS) were last touched.
// Uncommitted doc changes count as fresh. Warn >10, fail >25.
{
  const dirty = await git([
    'status',
    '--porcelain',
    '--',
    'AGENTS.md',
    '.agents/notes/PRD.md',
    '.agents/notes/adr',
  ]);
  if (dirty) {
    record('docs freshness', 'pass', 'uncommitted doc changes present');
  } else {
    const lastDocs = await git([
      'log',
      '-1',
      '--format=%H',
      '--',
      'AGENTS.md',
      '.agents/notes/PRD.md',
      '.agents/notes/adr',
    ]);
    if (!lastDocs) {
      record('docs freshness', 'warn', 'docs never committed');
    } else {
      const since = Number(await git(['rev-list', '--count', `${lastDocs}..HEAD`]));
      record(
        'docs freshness',
        since > 25 ? 'fail' : since > 10 ? 'warn' : 'pass',
        `${since} commits since docs last touched`,
      );
    }
  }
}

// --- Parity counts (informational; parity itself is not a gate yet) -----
// Every docs/parity/*.md discovered by listing, plus the styling/UX
// checklists (scripts/parity-count.ts, §Y).
{
  const counts = collectParityCounts(root);
  if (counts.length === 0) record('parity counts', 'fail', 'no parity files found');
  for (const c of counts) {
    record(`parity: ${c.file.replace(/^docs\//, '')}`, 'pass', `${c.done}/${c.total} checked`);
  }
  const total = totalParityCounts(counts);
  record('parity: total', 'pass', `${total.done}/${total.total} checked (${total.open} open)`);
}

// --- Code checks ----------------------------------------------------------
const biome = path.join(root, 'node_modules/.bin/biome');
await run('format check', [biome, 'format', '.']);
await run('lint', [biome, 'check', '.']);
await run('typecheck', ['bun', 'run', 'typecheck']);

// --- Unit tests (pure libs; fast, always run incl. --quick) --------------
await run('unit tests (bun test)', ['bun', 'test', 'tests/unit'], { timeoutMs: 300_000 });

// --- Frozen acceptance tests (docs/plans/autonomy.md): spec-derived,
// hash-pinned in tests/acceptance/manifest.yaml; editing them or the
// manifest is risk tier 3. Hash mismatch fails before they even run. ---
{
  const manifestPath = path.join(root, 'tests/acceptance/manifest.yaml');
  if (!existsSync(manifestPath)) {
    record('frozen acceptance hashes', 'fail', 'manifest.yaml missing');
  } else {
    const manifest = parseYaml<Record<string, string>>(readFileSync(manifestPath, 'utf8'));
    const onDisk = globSync('tests/acceptance/*.test.ts', { cwd: root }).sort();
    const drift = onDisk.filter(
      (f) =>
        manifest[f] !==
        createHash('sha256')
          .update(readFileSync(path.join(root, f)))
          .digest('hex'),
    );
    const unlisted = Object.keys(manifest).filter((f) => !onDisk.includes(f));
    record(
      'frozen acceptance hashes',
      drift.length === 0 && unlisted.length === 0 ? 'pass' : 'fail',
      drift.length || unlisted.length
        ? `drifted: ${[...drift, ...unlisted].join(', ')} (tier 3 to change)`
        : `${onDisk.length} file(s) pinned`,
    );
  }
  await run('acceptance tests (bun test)', ['bun', 'test', 'tests/acceptance'], {
    timeoutMs: 300_000,
  });
}

// --- Quality ratchets + docs drift (docs/plans/autonomy.md) --------------
await run('quality ratchets', ['bun', 'scripts/ratchets.ts']);
// Coverage floor (autonomy phase 2 item 7): weighted unit-test coverage
// of the files tests import may only rise; baseline coverage-baseline.yaml.
await run('coverage ratchet', ['bun', 'scripts/coverage-ratchet.ts'], {
  timeoutMs: 300_000,
});
await run('theme registry/CSS drift', ['bun', 'scripts/theme-drift.ts']);
await run('WCAG contrast audit', ['bun', 'scripts/contrast-audit.ts']);
await run('docs drift', ['bun', 'scripts/docs-drift.ts']);
// Import boundaries (autonomy item 4): client/server/db/lib zones;
// runtime server/db/node imports stay out of client + shared lib.
await run('import boundaries', ['bun', 'scripts/import-boundaries.ts']);
// Secret scan (autonomy item 11): tracked files carry no credentials;
// --history mode is the pre-push sweep (scripts/secret-scan.ts).
await run('secret scan', ['bun', 'scripts/secret-scan.ts']);
// Flaky quarantine (autonomy item 13): skips only via the registry,
// owner + reason + expiry <= 30 days; expired/stale/unregistered fail.
await run('flaky quarantine', ['bun', 'scripts/flaky-quarantine.ts']);
// Merge-artefact gate (autonomy item 17): no conflict markers, fused
// whats-new entries, or duplicate/invalid JSON from parallel merges.
await run('merge artefacts', ['bun', 'scripts/merge-artefacts.ts']);
// Styling DRY ratchet: hardcoded typography/spacing/icon values that
// bypass the shared tokens may only shrink; baseline never raises
// (docs/plans/styling-ratchet-gate.md).
await run('styling ratchet', ['bun', 'scripts/styling-ratchet.ts']);

// --- Dead code (knip vs knip-baseline.json) -------------------------------
// Logic lives in scripts/dead-code.ts so the CI "Dead code" job and this
// gate run the identical check (Patrik 2026-12-27).
await run('dead code (knip)', ['bun', 'scripts/dead-code.ts']);

if (quick) record('build', 'skip', '--quick');
else await run('build', ['bun', 'run', 'build']);

// --- Bundle budgets (perf: lag first, load second; scripts/perf-budget.ts
// is the single budget source AGENTS.md/PRD point at) --------------------
if (quick) {
  record('bundle budgets', 'skip', '--quick');
} else {
  // Initial = chunks referenced by dist/index.html, not every file in
  // dist/static (async panel chunks live in static/js/async/).
  const indexHtml = existsSync(path.join(root, 'dist/index.html'))
    ? readFileSync(path.join(root, 'dist/index.html'), 'utf8')
    : '';
  const initialFiles = [...indexHtml.matchAll(/(?:src|href)="\/(static\/[^"]+\.(?:js|css))"/g)].map(
    (match) => match[1],
  );
  const measure = (ext: string) => {
    const files = initialFiles.filter((f) => f.endsWith(ext));
    const raw = files.reduce((sum, f) => sum + statSync(path.join(root, 'dist', f)).size, 0);
    const gzip = files.reduce(
      (sum, f) => sum + gzipSync(readFileSync(path.join(root, 'dist', f))).length,
      0,
    );
    return { raw, gzip, count: files.length };
  };
  const js = measure('.js');
  const css = measure('.css');
  const budgetCheck = (name: string, actual: number, budget: number, count: number) =>
    record(
      name,
      count > 0 && actual <= budget ? 'pass' : 'fail',
      `${Math.round(actual / 1024)} kB / ${Math.round(budget / 1024)} kB (${count} initial files)`,
    );
  budgetCheck('bundle budget: initial JS', js.raw, PERF_BUDGET.initialJsBytes, js.count);
  budgetCheck('bundle budget: initial JS gzip', js.gzip, PERF_BUDGET.initialJsGzipBytes, js.count);
  budgetCheck('bundle budget: initial CSS', css.raw, PERF_BUDGET.initialCssBytes, css.count);
  budgetCheck(
    'bundle budget: initial CSS gzip',
    css.gzip,
    PERF_BUDGET.initialCssGzipBytes,
    css.count,
  );
  // Heavy editors stay in async chunks: code signatures in initial JS,
  // not package-name substrings (theme vars contain 'mermaid' etc.).
  const initialText = initialFiles
    .filter((f) => f.endsWith('.js'))
    .map((f) => readFileSync(path.join(root, 'dist', f), 'utf8'))
    .join('');
  const leaks = PERF_BUDGET.heavyEditorSignatures.filter((marker) => initialText.includes(marker));
  record(
    'bundle budget: no heavy-editor leak in initial JS',
    leaks.length === 0 ? 'pass' : 'fail',
    leaks.length ? `found ${leaks.join(', ')}` : 'clean',
  );
}

// --- Smoke tests ----------------------------------------------------------
const smokes = globSync('scripts/*-smoke.ts', { cwd: root }).sort();
if (smokes.length === 0) record('smoke tests', 'warn', 'none found');
for (const s of smokes) {
  await run(`smoke: ${path.basename(s)}`, ['bun', 'run', s], { timeoutMs: 300_000 });
}

// --- Headless screenshot/DOM check ---------------------------------------
if (noHeadless) {
  record(
    'headless',
    requireHeadless ? 'fail' : 'skip',
    requireHeadless
      ? '--require-headless conflicts with --quick/--no-headless'
      : quick
        ? '--quick'
        : '--no-headless',
  );
} else {
  const chrome = resolveChromeBin();
  const url = process.env.DOCKFLOW_URL ?? 'http://127.0.0.1:5173/';
  let serverUp = false;
  try {
    serverUp = (await fetch(url, { signal: AbortSignal.timeout(3000) })).ok;
  } catch {
    serverUp = false;
  }
  if (!chrome)
    record(
      'headless',
      requireHeadless ? 'fail' : 'skip',
      'chrome-headless-shell not found (DOCKFLOW_CHROME_BIN / DOCKFLOW_PWTEST)',
    );
  else if (!serverUp)
    record('headless', requireHeadless ? 'fail' : 'skip', `dev server not reachable at ${url}`);
  else {
    const exe = chrome;
    const shot = path.join(tmpdir(), 'dockflow-verify.png');
    const okShot = await run('headless screenshot', [
      exe,
      '--headless',
      '--no-sandbox',
      '--disable-gpu',
      '--window-size=1600,1000',
      '--virtual-time-budget=15000',
      `--screenshot=${shot}`,
      url,
    ]);
    if (okShot) {
      const size = existsSync(shot) ? statSync(shot).size : 0;
      record('headless screenshot non-empty', size > 5000 ? 'pass' : 'fail', `${size} bytes`);
    }
    // DOM contains the app shell (signed-out state is fine).
    const proc = Bun.spawn(
      [
        exe,
        '--headless',
        '--no-sandbox',
        '--disable-gpu',
        '--virtual-time-budget=15000',
        '--dump-dom',
        url,
      ],
      { stdout: 'pipe', stderr: 'pipe' },
    );
    const [dom] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
    record(
      'headless DOM renders shell',
      dom.includes('Dockflow') && dom.length > 2000 ? 'pass' : 'fail',
      `${dom.length} chars`,
    );
    // Flow tests: sign in, open panels, settings change, terminal echo.
    await run('headless flow tests (e2e)', ['bun', 'run', 'scripts/e2e-flow.ts'], {
      timeoutMs: 600_000,
    });
    // Interaction latency medians vs PERF_BUDGET.latencyMs (reports
    // every run; fails only past the 4x regression gate).
    await run('headless latency check', ['bun', 'run', 'scripts/latency-check.ts'], {
      timeoutMs: 300_000,
    });
  }
}

// --- Summary --------------------------------------------------------------
const fails = results.filter((r) => r.status === 'fail');
const warns = results.filter((r) => r.status === 'warn');
const passes = results.filter((r) => r.status === 'pass');
const skips = results.filter((r) => r.status === 'skip');
console.log(
  `\nverify: ${passes.length} pass, ${fails.length} fail, ${warns.length} warn, ${skips.length} skip`,
);
if (fails.length) console.log(`failed: ${fails.map((f) => f.name).join(', ')}`);
process.exit(fails.length ? 1 : 0);
// hash-pinned in tests/acceptance/manifest.json; editing them or the
  const manifestPath = path.join(root, 'tests/acceptance/manifest.json');
    record('frozen acceptance hashes', 'fail', 'manifest.json missing');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, string>;
// of the files tests import may only rise; baseline coverage-baseline.json.
// Settings dead keys: every settings.yaml key must be consumed in src/
// outside definition/defaults/i18n, or allowlisted with a reason in
// settings-dead-keys.yaml (only shrinks; stale entries fail).
await run('settings dead keys', ['bun', 'scripts/settings-dead-keys.ts']);
 * Dockflow verification system: `bun run verify [--quick] [--no-headless]`
 * --quick skips build + headless. Nothing here writes to the repo except
 * build output (dist/) and a temp screenshot. See docs/plans/test-floor.md.
  const dirty = await git(['status', '--porcelain', '--', 'AGENTS.md', 'docs/PRD.md', 'docs/adr']);
      'docs/PRD.md',
      'docs/adr',
// Baseline holds intentional exports (shadcn/ui primitives etc.). New dead
// files/deps/exports beyond baseline fail; fewer warn (shrink the baseline).
  const knip = path.join(root, 'node_modules/.bin/knip');
  const baselinePath = path.join(root, 'knip-baseline.json');
  if (!existsSync(knip) || !existsSync(baselinePath)) {
    record('dead code (knip)', 'fail', 'knip or knip-baseline.json missing');
    const proc = Bun.spawn([knip, '--no-progress', '--reporter', 'json'], {
      cwd: root,
    const [out] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
    try {
      const baseline = JSON.parse(readFileSync(baselinePath, 'utf8')) as {
        items: string[];
      };
      const known = new Set(baseline.items);
      const current: string[] = [];
      for (const issue of JSON.parse(out).issues ?? []) {
        for (const k of ['files', 'exports', 'types', 'dependencies', 'devDependencies']) {
          for (const e of issue[k] ?? []) current.push(`${k}:${issue.file}:${e.name ?? ''}`);
        }
      }
      const fresh = current.filter((i) => !known.has(i));
      const gone = baseline.items.filter((i) => !current.includes(i));
      if (fresh.length) {
        record('dead code (knip)', 'fail', `${fresh.length} new beyond baseline`);
        for (const f of fresh.slice(0, 25)) console.log(`    ${f}`);
      } else if (gone.length) {
        record(
          'dead code (knip)',
          'warn',
          `${gone.length} baseline items gone — shrink knip-baseline.json`,
        );
      } else {
        record('dead code (knip)', 'pass', `${current.length} baseline items, no new dead code`);
      }
    } catch (e) {
      record('dead code (knip)', 'fail', `knip output unparseable: ${String(e)}`);
  record('headless', 'skip', quick ? '--quick' : '--no-headless');
  const chrome = globSync(
    'chrome-headless-shell/*/chrome-headless-shell-linux64/chrome-headless-shell',
    { cwd: path.join(process.env.HOME ?? '', 'workspace/tools/pwtest') },
  )[0];
    record('headless', 'skip', 'chrome-headless-shell not found in ~/workspace/tools/pwtest');
  else if (!serverUp) record('headless', 'skip', `dev server not reachable at ${url}`);
    const exe = path.join(process.env.HOME ?? '', 'workspace/tools/pwtest', chrome);
// --- Dead code (knip vs knip-baseline.yaml) -------------------------------
  const baselinePath = path.join(root, 'knip-baseline.yaml');
    record('dead code (knip)', 'fail', 'knip or knip-baseline.yaml missing');
      const baseline = parseYaml<{ items: string[] }>(readFileSync(baselinePath, 'utf8'));
          `${gone.length} baseline items gone — shrink knip-baseline.yaml`,
