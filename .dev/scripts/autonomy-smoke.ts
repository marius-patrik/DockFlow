/**
 * Smoke: autonomy gates (.agents/requirements/autonomy.md) — risk tiers, CI
 * classification/fingerprint/no-weaken, heavy-gate serialisation,
 * slot claim/release. Auto-wired into verify via the smoke glob.
 */
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { adoptedFlags } from './adopted-flags';
import { buildBundle } from './build-bundle';
import { checkFile } from './check-file';
import { classifyFailure } from './classify-failure';
import { classifyWorktree } from './classify-worktree';
import { computeMetrics } from './compute-metrics';
import { countDiagnostics } from './count-diagnostics';
import { credentialFilenameRule } from './credential-filename-rule';
import { decideRecovery } from './decide-recovery';
import { decodePng } from './decode-png';
import { diffPng } from './diff-png';
import { encodePng } from './encode-png';
import { evaluateQuarantine } from './evaluate-quarantine';
import { parseNumstat } from './evidence-bundle-parse-numstat';
import { findSkips } from './find-skips';
import { findTestWeakening } from './find-test-weakening';
import { fingerprint } from './fingerprint';
import { forecastBranch } from './forecast-branch';
import { parseNumstat as parseHotspotNumstat } from './hotspot-rank-parse-numstat';
import { isRankable } from './is-rankable';
import { scanText as scanArtefacts } from './merge-artefacts-scan-text';
import { pairwiseOverlap } from './pairwise-overlap';
import { parseGitLog } from './parse-git-log';
import { parseWorktreePorcelain } from './parse-worktree-porcelain';
import { classifyRisk } from './risk-tier';
import { scanText } from './scan-text';
import { scoreHotspots } from './score-hotspots';
import { validateDeadLetter } from './validate-dead-letter';
import { visualReport } from './visual-report';
import { evaluateGuard } from './worktree-guard';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

// Risk tiers
check('docs-only is tier 0', classifyRisk(['.agents/requirements/x.md']).tier === 0);
check(
  'ordinary code is tier 1',
  classifyRisk(['packages/client/src/panels/FilesPanel.tsx']).tier === 1,
);
check('schema is tier 2', classifyRisk(['packages/server/src/db/schema.ts']).tier === 2);
check('deps are tier 2', classifyRisk(['package.json']).tier === 2);
check('verify gate is tier 3', classifyRisk(['.dev/scripts/verify.ts']).tier === 3);
check('frozen tests are tier 3', classifyRisk(['.dev/tests/acceptance/a.test.ts']).tier === 3);
check('AGENTS.md is tier 3', classifyRisk(['.agents/AGENTS.md']).tier === 3);
check(
  'wide change is tier 2',
  classifyRisk(Array.from({ length: 30 }, (_, i) => `packages/client/src/lib/f${i}.ts`)).tier === 2,
);

// CI classification + fingerprint
const oom = classifyFailure('process oom-killed after 2026-12-27T15:00:00Z pid 123');
check('oom classified infra, confident', oom.klass === 'infra' && oom.confidence >= 0.7);
const a = fingerprint('Error: boom at 2026-12-27T15:00:00Z port :3001 took 123ms');
const b = fingerprint('Error: boom at 2026-12-28T09:00:00Z port :5173 took 999ms');
check('fingerprint stable across volatile bits', a === b, a);
check('unknown stays unconfident', classifyFailure('something odd').confidence < 0.7);
check(
  'no-weaken catches skip + retry',
  findTestWeakening('+ test.skip("x", () => {})\n+ retry: 3').length === 2,
);
check('no-weaken passes honest diff', findTestWeakening('+ expect(x).toBe(2)').length === 0);

// Heavy gate: 3 jobs, 1 slot => serialised (>= ~1.2s for 3x0.4s sleeps)
{
  const dir = mkdtempSync(path.join(tmpdir(), 'heavy-gate-smoke-'));
  const env = { ...process.env, DOCKFLOW_HEAVY_SLOTS: '1', DOCKFLOW_HEAVY_GATE_DIR: dir };
  const started = Date.now();
  const jobs = [0, 1, 2].map(() =>
    Bun.spawn(['bun', '.dev/scripts/heavy-gate.ts', '--', 'bun', '-e', 'await Bun.sleep(400)'], {
      env,
      stdout: 'pipe',
      stderr: 'pipe',
    }),
  );
  const codes = await Promise.all(jobs.map((j) => j.exited));
  const elapsed = Date.now() - started;
  check('heavy-gate serialises', codes.every((c) => c === 0) && elapsed >= 1100, `${elapsed}ms`);
  rmSync(dir, { recursive: true, force: true });
}

// Slot allocator: claim two distinct, release one, reclaim lowest
{
  const dir = mkdtempSync(path.join(tmpdir(), 'agent-slot-smoke-'));
  const env = { ...process.env, DOCKFLOW_SLOT_STATE: path.join(dir, 'slots.json') };
  const run = async (args: string[]) => {
    const proc = Bun.spawn(['bun', '.dev/scripts/agent-slot.ts', ...args], {
      env,
      stdout: 'pipe',
      stderr: 'pipe',
    });
    const out = await new Response(proc.stdout).text();
    await proc.exited;
    return out;
  };
  const s1 = JSON.parse(await run(['claim', 'alpha', '--no-worktree']));
  const s2 = JSON.parse(await run(['claim', 'beta', '--no-worktree']));
  check('slots distinct with port blocks', s1.slot !== s2.slot && s1.devPort !== s2.devPort);
  await run(['release', String(s1.slot)]);
  const s3 = JSON.parse(await run(['claim', 'gamma', '--no-worktree']));
  check('released slot reclaimed', s3.slot === s1.slot);
  rmSync(dir, { recursive: true, force: true });
}

// Slot allocator stale worktree: a released slot whose tree/branch
// survives must never be handed to the next agent at the same path.
{
  const dir = mkdtempSync(path.join(tmpdir(), 'agent-slot-stale-'));
  const repo = path.join(dir, 'repo');
  mkdirSync(repo);
  const git = (args: string[]) =>
    Bun.spawnSync(['git', ...args], { cwd: repo, stdout: 'pipe', stderr: 'pipe' });
  git(['init', '-q', '-b', 'main']);
  git(['config', 'user.email', 'smoke@example.com']);
  git(['config', 'user.name', 'smoke']);
  writeFileSync(path.join(repo, 'a.txt'), 'a\n');
  git(['add', '.']);
  git(['commit', '-qm', 'init']);
  const env = {
    ...process.env,
    DOCKFLOW_SLOT_STATE: path.join(dir, 'slots.json'),
    DOCKFLOW_SLOT_REPO: repo,
  };
  const run = async (args: string[], extra: Record<string, string> = {}) => {
    const proc = Bun.spawn(['bun', '.dev/scripts/agent-slot.ts', ...args], {
      env: { ...env, ...extra },
      stdout: 'pipe',
      stderr: 'pipe',
    });
    const out = await new Response(proc.stdout).text();
    const err = await new Response(proc.stderr).text();
    return { code: await proc.exited, out, err };
  };
  const first = JSON.parse((await run(['claim', 'alpha'])).out);
  check('claim creates worktree on its branch', existsSync(first.worktree));
  await run(['release', String(first.slot), '--keep-worktree']);
  const second = JSON.parse((await run(['claim', 'beta'])).out);
  check(
    'stale slot skipped, not reused',
    second.slot !== first.slot && second.worktree !== first.worktree,
    `first=${first.slot} second=${second.slot}`,
  );
  const head = Bun.spawnSync(['git', '-C', second.worktree, 'branch', '--show-current'], {
    stdout: 'pipe',
  })
    .stdout.toString()
    .trim();
  check('claimed worktree is on claimed branch', head === second.branch, head);
  await run(['release', String(second.slot)]);
  check('release removes clean worktree by default', !existsSync(second.worktree));
  // With every slot stale, claim fails and records nothing.
  const blocked = await run(['claim', 'gamma'], { DOCKFLOW_MAX_SLOTS: '1' });
  check(
    'all-stale claim fails naming the stale slot',
    blocked.code !== 0 && /stale/.test(blocked.err),
  );
  const listed = await run(['list']);
  check('failed claim recorded no slot', listed.out.includes('no slots claimed'));
  rmSync(dir, { recursive: true, force: true });
}

// Worktree-by-default guard (phase 2)
check(
  'guard blocks direct main commit',
  !evaluateGuard({ branch: 'main', allowMainCommit: false }).ok,
);
check(
  'guard blocks direct dev commit',
  !evaluateGuard({ branch: 'dev', allowMainCommit: false }).ok,
);
check(
  'guard allows slot branch',
  evaluateGuard({ branch: 'agent/slot-1-x', allowMainCommit: false }).ok,
);
check(
  'guard allows explicit integration escape',
  evaluateGuard({ branch: 'main', allowMainCommit: true }).ok,
);
check('guard passes outside git', evaluateGuard({ branch: null, allowMainCommit: false }).ok);

// Strict-plus zero-gate helpers
check(
  'strict-plus counts diagnostics',
  countDiagnostics('a.ts(1,2): error TS1234: x\nb.ts(3,4): error TS5: y') === 2,
);
check(
  'strict-plus detects adopted flag',
  adoptedFlags('{"verbatimModuleSyntax": true}').has('verbatimModuleSyntax'),
);
check(
  'strict-plus ignores absent flag',
  !adoptedFlags('{"strict": true}').has('noUncheckedIndexedAccess'),
);

// Visual regression (phase 2 item 8): codec round-trip + drift verdict
{
  const frame = { width: 2, height: 2, data: new Uint8Array(16).fill(255) };
  const decoded = decodePng(encodePng(frame));
  check(
    'visual PNG round-trips',
    [...decoded.data].every((v) => v === 255),
  );
  const drifted = { width: 2, height: 2, data: new Uint8Array(16).fill(0) };
  check(
    'visual drift is measured exactly',
    diffPng(frame, drifted).changedPixels > 0 &&
      visualReport(diffPng(frame, drifted)).includes('pixels changed'),
  );
  check('visual identical measures zero drift', diffPng(frame, frame).changedPixels === 0);
}

// Import boundaries (autonomy item 4): zones + type-only contract
check(
  'boundaries: client runtime server import fails',
  checkFile('packages/client/src/panels/X.tsx', "import { db } from '@dockflow/server/db';")
    .length === 1,
);
check(
  'boundaries: client type-only AppRouter import passes',
  checkFile(
    'packages/client/src/lib/trpc.ts',
    "import type { AppRouter } from '@dockflow/server/trpc';",
  ).length === 0,
);
check(
  'boundaries: client node import fails',
  checkFile('packages/client/src/components/X.tsx', "import { readFileSync } from 'node:fs';")
    .length === 1,
);
check(
  'boundaries: relative escape to server fails',
  checkFile('packages/client/src/panels/X.tsx', "import { x } from '../../../server/src/auth';")
    .length === 1,
);
check(
  'boundaries: server client import fails',
  checkFile('packages/server/src/x.ts', "import { useAppStore } from '@/store/app-store';")
    .length === 1,
);
check(
  'boundaries: server node + db imports pass',
  checkFile(
    'packages/server/src/x.ts',
    "import { readFileSync } from 'node:fs';\nimport { user } from './db/schema';",
  ).length === 0,
);
check(
  'boundaries: shared lib node import fails',
  checkFile('packages/client/src/lib/x.ts', "import { deflateSync } from 'node:zlib';").length ===
    1,
);
check(
  'boundaries: dynamic server import fails',
  checkFile('packages/client/src/hooks/x.ts', "const m = await import('@dockflow/server/auth');")
    .length === 1,
);

// Secret scan (autonomy item 11): fake tokens assembled at runtime so
// this file passes its own gate; findings never carry the value.
{
  const token = ['gh', 'p_', 'A1b2C3d4'.repeat(5)].join('');
  const findings = scanText('packages/client/src/x.ts', `const t = '${token}';`);
  check(
    'secret-scan flags provider token, redacted',
    findings.some((f) => f.rule === 'github-token') && !JSON.stringify(findings).includes(token),
  );
  check(
    'secret-scan passes placeholders + env refs',
    scanText('a.ts', "apiKey: 'your-api-key-here-1234'").length === 0 &&
      scanText('a.ts', 'password: process.env.PASSWORD').length === 0,
  );
  check(
    'secret-scan flags tracked env, allows example',
    credentialFilenameRule('.env') === 'tracked-env-file' &&
      credentialFilenameRule('.env.example') === null,
  );
}

// Worktree/branch lifetime audit
{
  const entries = parseWorktreePorcelain(
    'worktree /repo\nHEAD abc\nbranch refs/heads/main\n\nworktree /wt/a\nHEAD def\ndetached\n',
  );
  check('worktree-audit parses porcelain', entries.length === 2 && entries[1]!.detached);
  const base = {
    branch: 'agent/x',
    detached: false,
    prunable: false,
    pathExists: true,
    staleDays: 2,
  };
  check(
    'worktree-audit merged clean safe, dirty review, old stale',
    classifyWorktree({ ...base, merged: true, dirty: false, ageDays: 0 }) === 'safe-remove' &&
      classifyWorktree({ ...base, merged: true, dirty: true, ageDays: 0 }) === 'merged-dirty' &&
      classifyWorktree({ ...base, merged: false, dirty: null, ageDays: 9 }) === 'stale',
  );
}
// Hotspot rank (autonomy Debt): churn x complexity x coverage gap
{
  const churn = parseHotspotNumstat(
    'commit\n5\t1\tpackages/client/src/a.ts\ncommit\n2\t2\tpackages/client/src/a.ts',
  );
  check(
    'hotspot churn parses',
    churn.get('packages/client/src/a.ts')?.commits === 2 &&
      churn.get('packages/client/src/a.ts')?.changedLines === 10,
  );
  check(
    'hotspot excludes vendor',
    !isRankable('packages/client/src/components/hairline/x.ts') &&
      isRankable('packages/client/src/lib/x.ts'),
  );
  const ranked = scoreHotspots([
    {
      path: 'packages/client/src/calm.ts',
      lines: 100,
      branches: 10,
      churn: { commits: 1, changedLines: 5 },
      testReferenced: false,
    },
    {
      path: 'packages/client/src/hot.ts',
      lines: 100,
      branches: 10,
      churn: { commits: 20, changedLines: 2000 },
      testReferenced: false,
    },
  ]);
  check('hotspot ranks churny untested first', ranked[0]?.path === 'packages/client/src/hot.ts');
}
// Flaky quarantine (autonomy item 13): unregistered/expired skips fail.
{
  const skips = findSkips('.dev/tests/unit/x.test.ts', `test.${'skip'}('flaky', () => {});`);
  check('quarantine: unregistered skip fails', !evaluateQuarantine([], skips, '2026-12-27').ok);
  const entry = {
    file: '.dev/tests/unit/x.test.ts',
    test: 'flaky',
    owner: 'maintainer',
    reason: 'smoke',
    added: '2026-12-01',
    expires: '2026-12-20',
  };
  check('quarantine: expired entry fails', !evaluateQuarantine([entry], skips, '2026-12-27').ok);
  check(
    'quarantine: in-date entry passes',
    evaluateQuarantine([{ ...entry, expires: '2026-12-30' }], skips, '2026-12-27').ok,
  );
}
// Evidence bundle (autonomy item 13)
{
  const bundle = buildBundle({
    branch: 'agent/x',
    base: 'main',
    commits: ['abc feat: x'],
    files: parseNumstat('5\t1\tsrc/lib/x.ts\n4\t0\ttests/unit/x.test.ts\n1\t1\tTODO.md\n'),
    diff: '+export const x = 1;\n',
  });
  check('evidence bundle clean slice merge-ready', bundle.mergeReady && bundle.tier === 1);
  const blocked = buildBundle({
    branch: 'agent/y',
    base: 'main',
    commits: ['abc feat: y'],
    files: [{ path: 'packages/client/src/components/Y.tsx', added: 2, deleted: 0 }],
    diff: "+if (profile === 'vscode') return null;\n",
  });
  check('evidence bundle blocks profile special-case', !blocked.mergeReady);
}

// Failure recovery (autonomy item 15): retry the step, not the run.
{
  const transient = decideRecovery({ log: 'HTTP 503 service unavailable', attempt: 1 });
  check(
    'failure-recovery transient retries with backoff',
    transient.retry && transient.backoffSeconds === 5,
  );
  const loop = decideRecovery({ log: 'error TS2304: Cannot find name x', attempt: 1 });
  check('failure-recovery identical retry refused', !loop.retry && loop.deadLetter !== null);
  const dead = decideRecovery({ log: '403 Forbidden', attempt: 1, task: 't', step: 's' });
  check(
    'failure-recovery permanent dead-letters validly',
    !dead.retry && validateDeadLetter(dead.deadLetter).length === 0,
  );
}

// Autonomy metrics
{
  const now = 1_800_000_000;
  const records = parseGitLog(
    `a\x1fp1 p2\x1f${now}\x1fMerge branch 'agent/x'\x1e` +
      `b\x1fp1\x1f${now}\x1ffix: unfuse entries\x1e`,
  );
  const m = computeMetrics(records, { days: 7, now, unmergedBranches: 3 });
  check(
    'autonomy-metrics parses + rates + warns',
    records.length === 2 && m.merges === 1 && m.conflictRepairs === 1 && m.warnings.length > 0,
  );
}

// Merge-conflict forecast
{
  const clean = forecastBranch({
    branch: 'agent/a',
    ahead: 1,
    behind: 5,
    branchFiles: ['packages/client/src/lib/a.ts'],
    baseFilesSinceBase: ['.agents/PLAN.md'],
  });
  const hotOnly = forecastBranch({
    branch: 'agent/b',
    ahead: 1,
    behind: 5,
    branchFiles: ['.agents/PLAN.md'],
    baseFilesSinceBase: ['.agents/PLAN.md'],
  });
  const code = forecastBranch({
    branch: 'agent/c',
    ahead: 1,
    behind: 90,
    branchFiles: ['packages/client/src/lib/a.ts', 'packages/client/src/lib/b.ts'],
    baseFilesSinceBase: ['packages/client/src/lib/a.ts', 'packages/client/src/lib/b.ts'],
  });
  check(
    'merge-forecast clean/low/high classification',
    clean.risk === 'clean' && hotOnly.risk === 'low' && code.risk === 'high',
  );
  const pairs = pairwiseOverlap([
    { branch: 'agent/a', files: ['packages/client/src/lib/x.ts', '.agents/PLAN.md'] },
    { branch: 'agent/b', files: ['packages/client/src/lib/x.ts', '.agents/PLAN.md'] },
  ]);
  check(
    'merge-forecast pairwise overlap excludes hot files',
    pairs.length === 1 && pairs[0]?.files.join() === 'packages/client/src/lib/x.ts',
  );
}

// Merge-artefact gate (autonomy item 17): markers assembled at runtime
// so this file passes its own gate.
{
  const marker = `${'<'.repeat(7)} HEAD`;
  check(
    'merge-artefacts flags conflict marker + duplicate JSON key',
    scanArtefacts('packages/client/src/x.ts', `a\n${marker}\nb`).length === 1 &&
      scanArtefacts('profiles/x/color.json', '{"a":1,"a":2}')[0]?.rule === 'duplicate-json-key',
  );
  check(
    'merge-artefacts passes clean text + nested JSON key reuse',
    scanArtefacts('docs/x.md', 'Title\n============\n').length === 0 &&
      scanArtefacts('x.json', '{"a":{"a":1}}').length === 0,
  );
}

if (failures) {
  console.log(`autonomy-smoke: ${failures} failure(s)`);
  process.exit(1);
}
console.log('autonomy-smoke: all ok');
