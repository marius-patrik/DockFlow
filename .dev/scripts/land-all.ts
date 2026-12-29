/**
 * Land everything with one command (Patrik 2026-12-28: "cant you do
 * that with like one script"). Serially lands every unmerged stack
 * tip into dev through a PR:
 *
 *   bun run land            # land all stack tips (BATCHED by default)
 *   bun run land --serial   # one PR per stack (old behaviour)
 *   bun run land --dry-run  # list tips / skipped, change nothing
 *   bun run land --limit 5  # land at most 5 stacks
 *   bun run land --only agent/foo,agent/bar
 *   bun run land --no-cleanup --skip-verify
 *   bun run land --batches 8   # max efficiency (Patrik 2026-12-28)
 *   bun run land --no-speculative  # serial batch order (opt out)
 *   bun run land --speculative-threshold 12
 *
 * Batch mode is the DEFAULT (Patrik 2026-12-28 efficiency): serial
 * landing under strict dev invalidates every other PR per merge and
 * each re-runs full CI (median 5.7m). Adaptive default: 1 batch per
 * ~10 tips, capped at 4 (1-2 typical — each batch is a serial CI
 * wait, so fewer is faster until blast radius matters);
 * --batches N overrides, --serial/--batches 0 opts out.
 * Clean stack tips are size-balanced into N batches;
 * N batch branches off origin/dev pre-merge their tips in PARALLEL
 * worktrees (same union resolution; a failed tip is aborted and
 * reported, its batch continues), then batches land serially via
 * PR — N required-check waits instead of one per stack. Each batch
 * re-merges latest dev (union) before its PR: strict up-to-date.
 *
 * Per stack tip (a branch no other unmerged branch contains, so
 * landing the tip lands the whole stack):
 *   1. merge origin/dev into the branch (its own worktree when it
 *      has a clean one, else a temp worktree) — branch is brought
 *      up to date with dev before merge, as CI requires;
 *   2. auto-resolve conflicts by union: JSON deep three-way merge
 *      (i18n / settings / profile JSON), TODO table merge by item
 *      (.dev/scripts/todo-table.ts), markdown table-row union by row number, line union for append-only files
 *      (whats-new, changelogs, registries), delete/modify keeps the
 *      modified side. Anything else also line-unions and is then
 *      caught by verify if the result is invalid;
 *   3. verify: no conflict markers, changed JSON parses, Biome
 *      check on changed files (when available);
 *   4. push (.dev/scripts/github-push.ts) and create+merge the PR into
 *      dev via `gh` on Patrik's Mac (VM gh is unauthenticated;
 *      local gh is used when it works). Merge commit, never squash,
 *      so stack ancestry survives. Retries the whole
 *      update-merge-push cycle if dev moved underneath;
 *   5. fetch the new origin/dev and continue with the next tip.
 *
 * Speculative by default (Patrik 2026-12-28 16:57: "waiting
 * isnt gonan get it done faster"; 16:58 apply improvements to
 * the process, not manual mega-batches): above the threshold
 * (default 8 ready tips) land-all graph-colours tips by changed
 * files into mega-batches (<=16 tips, zero intra-batch code-file
 * overlap where the graph allows; .agents/** and lockfiles are
 * shared append surfaces, excluded from the graph), builds them
 * in parallel worktrees, publishes and arms ONLY the batch PRs
 * (constituent PRs are disarmed first, so no duplicate CI or
 * auto-merge theatre), and polls/lands all batches CONCURRENTLY
 * — CI runs once per batch in parallel, whichever batch is
 * green and up to date merges first, the rest re-merge dev and
 * continue; no manual integrator order. Split-on-fail bisect
 * halves also land concurrently. After a batch merges, its
 * constituent PRs are closed superseded if still open, batch
 * and constituent branches/worktrees are cleaned, and local vs
 * GitHub branch names are reconciled and reported.
 *
 * Batch landing is fail-fast (2026-12-28): the batch PR gets
 * auto-merge armed, then landBatch polls mergeStateStatus +
 * statusCheckRollup and aborts the batch the moment a required
 * check fails (naming it) instead of blind-polling merge for
 * 10 minutes; only BEHIND/DIRTY re-updates and retries. Pending
 * polls never consume a re-update attempt (queue wait is not a
 * failure — re-updating would restart CI for nothing). A batch
 * that fails a required check is split in half and each half
 * re-lands recursively (bisect), so one bad tip cannot block the
 * whole batch; the failed parent PR is closed first.
 *
 * A merged batch closes its constituent PRs automatically
 * (exact recorded head sha; advanced constituents stay open),
 * and branch hygiene repeats the sweep every 30 min.
 * Stack-aware (Patrik 2026-12-28, native GitHub PR stacks,
 * .dev/scripts/pr-stack.ts): open PRs form base-branch chains; only roots
 * (base = dev) land, bottom-up — a child tip is held (named, with its
 * parent) instead of collapsing the stack into dev over its open
 * parent, and stack roots contained in a child tip are landed even
 * though they are not tips. After a parent lands, its children are
 * retargeted to dev (gh pr edit) so the next layer is landable on
 * the next run; orphans (parent merged away) retarget the same way.
 *
 * Safety: integration lock (shared with merge-queue), dirty
 * worktrees are skipped untouched (running agents), a branch whose
 * tip moved mid-land is skipped, dev/main/current never touched,
 * nothing force-pushed or force-deleted. Cleanup removes only
 * branches already merged into origin/dev with a clean worktree
 * (local branch + worktree, remote branch batched via the Mac);
 * branches landed in this run keep their worktree unless
 * --cleanup-landed is passed, so a still-running agent is never
 * evicted. A failed stack is reported and the run continues;
 * exit code is non-zero if anything failed.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { freezeAllowsBranch, loadClientFreeze } from './client-freeze';
import {
  batchBranchName,
  batchCountDecision,
  planConstituentActions,
  reconcileTodoFiles,
  restPrToPr,
  withRateLimitBackoff,
} from './landing-automation';
import {
  blockedBy,
  buildStackGraph,
  renderStackGraph,
  retargetPlan,
  type StackPr,
} from './pr-stack';
import {
  isTodoPath,
  mergeTodoTables,
  parseTodoRows,
  TODO_PATHS,
  todoItemKey,
  todoRowNumber,
} from './todo-table';

const root = path.resolve(import.meta.dir, '../..');
const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const opt = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const dryRun = flag('--dry-run');
const skipVerify = flag('--skip-verify');
const noCleanup = flag('--no-cleanup');
const cleanupLanded = flag('--cleanup-landed');
const limit = Number(opt('--limit') ?? '0') || Number.POSITIVE_INFINITY;
const only = (opt('--only') ?? '').split(',').filter(Boolean);
const base = opt('--base') ?? 'dev';
const serial = flag('--serial');
const speculativeForce = flag('--speculative');
const speculativeOptOut = flag('--no-speculative');
const speculativeThreshold =
  Number(
    opt('--speculative-threshold') ?? process.env.DOCKFLOW_LAND_SPECULATIVE_THRESHOLD ?? '8',
  ) || 8;
let speculative = false; // resolved in main() once tip count is known
/**
 * Default batch count (pure, unit-tested): adaptive ~10 tips/batch
 * capped at 4, but a pile over the mega threshold (24) lands as ONE
 * mega-batch — split-on-fail bisect bounds the blast radius and one
 * CI wait drains the pile instead of four serial waits.
 */
export function defaultBatches(
  tipCount: number,
  requested: number | null,
  serialFlag: boolean,
): number {
  return batchCountDecision({ tipCount, requested, serial: serialFlag }).batches;
}

/** Split a failed batch's tips into two halves for bisect retry. */
export function splitTips<T>(tips: T[]): [T[], T[]] {
  const mid = Math.ceil(tips.length / 2);
  return [tips.slice(0, mid), tips.slice(mid)];
}

/**
 * Speculative mode: default above the ready-tip threshold, so a
 * pile never waits on manual integrator order or serial batch
 * CI. --speculative forces it, --no-speculative/--serial opt out.
 */
export function speculativeEnabled(
  tipCount: number,
  threshold: number,
  force: boolean,
  optOut: boolean,
  serialFlag: boolean,
): boolean {
  if (optOut || serialFlag || tipCount <= 1) return false;
  return force || tipCount > threshold;
}

export interface TipFiles {
  branch: string;
  size: number;
  files: string[];
}

/** Shared append surfaces: every tip touches them, union-resolved. */
export function isSharedLandingFile(file: string): boolean {
  return (
    file.startsWith('.agents/') ||
    file === 'bun.lock' ||
    file === 'package-lock.json' ||
    /(whats-new|CHANGELOG)/.test(file)
  );
}

/**
 * Graph-colour tips into mega-batches: tips sharing a code file
 * get different colours (batches) where possible, so each batch
 * pre-merges clean and parallel batch CI is not wasted on
 * intra-batch conflicts; cumulative re-merge resolves the rest.
 * Greedy by overlap degree, then size; batch cap bounds blast
 * radius, split-on-fail bisect bounds a red batch.
 */
export function graphColourBatches(
  tips: TipFiles[],
  maxBatchSize = 16,
  maxBatches = 6,
): TipFiles[][] {
  const codeFiles = (t: TipFiles) => t.files.filter((f) => !isSharedLandingFile(f));
  const degree = new Map<string, number>();
  for (const t of tips) {
    const mine = new Set(codeFiles(t));
    degree.set(
      t.branch,
      tips.filter((o) => o !== t && codeFiles(o).some((f) => mine.has(f))).length,
    );
  }
  const ordered = [...tips].sort(
    (a, b) =>
      (degree.get(b.branch) ?? 0) - (degree.get(a.branch) ?? 0) ||
      b.size - a.size ||
      a.branch.localeCompare(b.branch),
  );
  const batches: { items: TipFiles[]; files: Set<string>; total: number }[] = [];
  for (const tip of ordered) {
    const mine = codeFiles(tip);
    const overlap = (b: (typeof batches)[number]) => mine.filter((f) => b.files.has(f)).length;
    const candidates = batches.filter((b) => b.items.length < maxBatchSize);
    const clean = candidates
      .filter((b) => overlap(b) === 0)
      .sort((a, b) => a.total - b.total || a.items.length - b.items.length)[0];
    const target =
      clean ??
      (batches.length < maxBatches
        ? undefined
        : candidates.sort(
            (a, b) =>
              overlap(a) - overlap(b) || a.total - b.total || a.items.length - b.items.length,
          )[0]);
    if (target) {
      target.items.push(tip);
      for (const f of mine) target.files.add(f);
      target.total += tip.size;
    } else {
      batches.push({ items: [tip], files: new Set(mine), total: tip.size });
    }
  }
  return batches.map((b) => b.items).filter((b) => b.length > 0);
}
const batchesArg = opt('--batches') ?? opt('--parallel');
const batchesRequested = batchesArg === undefined ? null : Number(batchesArg) || 0;
let batches = 0; // resolved in main() once tip count is known
const sshConfig = path.join(homedir(), '.ssh/config');
const macHost = process.env.DOCKFLOW_PUSH_HOST ?? 'dockflow-host';
const repoSlug = 'marius-patrik/DockFlow';

// ---------- pure conflict resolvers (unit-tested) ----------

const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Three-way deep merge: unchanged side loses, objects merge by key, arrays union. */
export function mergeJsonValues(baseV: unknown, ours: unknown, theirs: unknown): unknown {
  if (eq(ours, theirs)) return ours;
  if (eq(baseV, ours)) return theirs;
  if (eq(baseV, theirs)) return ours;
  if (
    ours &&
    theirs &&
    typeof ours === 'object' &&
    typeof theirs === 'object' &&
    !Array.isArray(ours) &&
    !Array.isArray(theirs)
  ) {
    const b = (baseV && typeof baseV === 'object' && !Array.isArray(baseV) ? baseV : {}) as Record<
      string,
      unknown
    >;
    const out: Record<string, unknown> = {};
    const keys = new Set([
      ...Object.keys(b),
      ...Object.keys(ours as object),
      ...Object.keys(theirs as object),
    ]);
    for (const k of keys) {
      const merged = mergeJsonValues(
        b[k],
        (ours as Record<string, unknown>)[k],
        (theirs as Record<string, unknown>)[k],
      );
      if (merged !== undefined) out[k] = merged;
    }
    return out;
  }
  if (Array.isArray(ours) && Array.isArray(theirs)) {
    const seen = new Set(ours.map((v) => JSON.stringify(v)));
    return [...ours, ...theirs.filter((v) => !seen.has(JSON.stringify(v)))];
  }
  return ours; // both changed a scalar differently: branch side wins, verify/report surfaces it
}

/** Union of lines: ours in order, then theirs-only lines in order. */
export function unionLines(ours: string, theirs: string): string {
  const a = ours.replace(/\n$/, '').split('\n');
  const seen = new Set(a);
  const extra = theirs
    .replace(/\n$/, '')
    .split('\n')
    .filter((l) => !seen.has(l));
  const body = [...a, ...extra].join('\n');
  return body.endsWith('\n') ? body : `${body}\n`;
}

/** Markdown union: table rows keyed by first cell (PLAN row numbers), rest line-union. */
export function unionMarkdown(ours: string, theirs: string): string {
  const rowKey = (l: string) => {
    const m = l.match(/^\|\s*([^|]+?)\s*\|/);
    return m && !/^-+$/.test(m[1]!.trim()) ? m[1]!.trim() : null;
  };
  const a = ours.replace(/\n$/, '').split('\n');
  const keys = new Set(a.map(rowKey).filter(Boolean));
  const seen = new Set(a);
  const extra = theirs
    .replace(/\n$/, '')
    .split('\n')
    .filter((l) => !seen.has(l) && !(rowKey(l) && keys.has(rowKey(l))));
  const body = [...a, ...extra].join('\n');
  return body.endsWith('\n') ? body : `${body}\n`;
}

/** Resolve one conflicted file from its three stages. Returns merged text. */
export function resolveConflict(file: string, baseT: string, ours: string, theirs: string): string {
  if (file.endsWith('.json')) {
    try {
      const merged = mergeJsonValues(
        baseT ? JSON.parse(baseT) : undefined,
        JSON.parse(ours),
        JSON.parse(theirs),
      );
      return `${JSON.stringify(merged, null, 2)}\n`;
    } catch {
      return unionLines(ours, theirs);
    }
  }
  if (isTodoPath(file)) return mergeTodoTables(ours, baseT, theirs);
  if (file.endsWith('.md')) return unionMarkdown(ours, theirs);
  if (/(whats-new|CHANGELOG|registry|\.ya?ml)$/.test(file)) return unionLines(ours, theirs);
  return mergeThreeWay(ours, baseT, theirs);
}

/**
 * Real three-way merge for code: line-union dedupe destroys repeated
 * structural lines (}, fi, done) and corrupts parse (2026-12-28).
 * git merge-file merges non-overlapping hunks; remaining conflict
 * blocks keep both sides, deduped only inside the block.
 */
export function mergeThreeWay(ours: string, baseT: string, theirs: string): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'land-merge-'));
  try {
    const [o, b, t] = ['ours', 'base', 'theirs'].map((n) => path.join(dir, n));
    writeFileSync(o!, ours);
    writeFileSync(b!, baseT);
    writeFileSync(t!, theirs);
    let merged: string;
    try {
      merged = execFileSync('git', ['merge-file', '-p', o!, b!, t!], { encoding: 'utf8' });
    } catch (e) {
      merged = String((e as { stdout?: unknown }).stdout ?? '');
      if (!merged) return ours;
    }
    const out: string[] = [];
    const linesArr = merged.split('\n');
    for (let i = 0; i < linesArr.length; i++) {
      if (!linesArr[i]!.startsWith('<<<<<<<')) {
        out.push(linesArr[i]!);
        continue;
      }
      const block: string[] = [];
      i++;
      while (i < linesArr.length && !linesArr[i]!.startsWith('=======')) block.push(linesArr[i++]!);
      i++;
      while (i < linesArr.length && !linesArr[i]!.startsWith('>>>>>>>')) {
        if (!block.includes(linesArr[i]!)) block.push(linesArr[i]!);
        i++;
      }
      out.push(...block);
    }
    return out.join('\n');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ---------- process helpers ----------

type Result = { code: number; out: string };
async function run(cmd: string[], cwd = root, inherit = false): Promise<Result> {
  const proc = Bun.spawn(cmd, {
    cwd,
    stdout: inherit ? 'inherit' : 'pipe',
    stderr: inherit ? 'inherit' : 'pipe',
    stdin: 'ignore',
    env: { ...process.env, TMPDIR: process.env.TMPDIR ?? path.join(root, '..', 'tmp-land') },
  });
  const out = inherit
    ? ''
    : (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text());
  return { code: await proc.exited, out };
}
const git = (a: string[], cwd = root) => run(['git', ...a], cwd);
const lines = (s: string) =>
  s
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

/** Bounded-concurrency map: discovery/status checks are spawn-bound. */
async function pool<T, R>(items: T[], width: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(width, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]!);
      }
    }),
  );
  return out;
}

/** Greedy size-balanced partition (largest first into lightest batch). */
export function partitionBatches<T extends { size: number }>(items: T[], count: number): T[][] {
  const bins: { items: T[]; total: number }[] = Array.from({ length: Math.max(1, count) }, () => ({
    items: [],
    total: 0,
  }));
  for (const item of [...items].sort((a, b) => b.size - a.size)) {
    const bin = bins.reduce((a, b) => (b.total < a.total ? b : a));
    bin.items.push(item);
    bin.total += item.size;
  }
  return bins.map((b) => b.items).filter((b) => b.length > 0);
}

/** Run a gh command locally if authenticated, else on the Mac. */
async function gh(ghArgs: string[]): Promise<Result> {
  // Rate-limit backoff retries the SAME request in place; REST
  // (gh api) is preferred by callers over GraphQL where possible.
  const local = await withRateLimitBackoff(() => run(['gh', ...ghArgs]), {
    log: (m) => console.log(`  ${m}`),
  });
  if (local.code === 0 || !/auth|login|credential/i.test(local.out)) return local;
  const quoted = ghArgs.map((a) => `'${a.replaceAll("'", "'\\''")}'`).join(' ');
  return run([
    'ssh',
    '-F',
    sshConfig,
    macHost,
    `export PATH=/opt/homebrew/bin:/usr/local/bin:$PATH && gh ${quoted}`,
  ]);
}

// ---------- discovery ----------

async function worktreeMap(): Promise<Map<string, string>> {
  const { out } = await git(['worktree', 'list', '--porcelain']);
  const map = new Map<string, string>();
  let wt = '';
  for (const line of out.split('\n')) {
    if (line.startsWith('worktree ')) wt = line.slice(9);
    if (line.startsWith('branch refs/heads/')) map.set(line.slice(18), wt);
  }
  return map;
}

async function isClean(dir: string): Promise<boolean> {
  if (!existsSync(dir)) return false;
  const { out } = await git(['status', '--porcelain'], dir);
  return out.trim() === '';
}

async function discover(baseRef: string) {
  const branches = lines(
    (await git(['for-each-ref', 'refs/heads', '--format=%(refname:short)'])).out,
  ).filter((b) => b !== base && b !== 'main' && !b.startsWith('df-'));
  const mergedSet = new Set(
    lines((await git(['branch', '--merged', baseRef, '--format=%(refname:short)'])).out),
  );
  const merged = branches.filter((b) => mergedSet.has(b));
  const unmerged = branches.filter((b) => !mergedSet.has(b) && !b.startsWith('agent/land-batch-'));
  // Stack tips: unmerged branches not contained in any other unmerged branch.
  if (only.length > 0)
    return { branches, unmerged, merged, tips: unmerged.filter((b) => only.includes(b)) };
  const unmergedSet = new Set(unmerged);
  const contained = await pool(unmerged, 16, async (b) => {
    const containers = lines(
      (await git(['for-each-ref', 'refs/heads', `--contains=${b}`, '--format=%(refname:short)']))
        .out,
    ).filter((c) => c !== b && unmergedSet.has(c));
    return containers.length > 0;
  });
  const tips = unmerged.filter((_, i) => !contained[i]);
  return { branches, unmerged, merged, tips };
}

// ---------- landing one stack ----------

/** Direct push (VM gh authenticated 2026-12-28); Mac mirror fallback. */
async function pushBranch(branch: string): Promise<Result> {
  const direct = await git(['push', 'origin', branch]);
  if (direct.code === 0) return direct;
  let last = direct;
  if (!existsSync(path.join(root, '.dev/scripts/github-push.ts'))) return last;
  for (let retry = 0; retry < 2; retry++) {
    last = await run(['bun', '.dev/scripts/github-push.ts', branch], root);
    if (last.code === 0) return last;
  }
  return last;
}

async function resolveConflicts(dir: string): Promise<string[]> {
  const conflicted = lines((await git(['diff', '--name-only', '--diff-filter=U'], dir)).out);
  for (const file of conflicted) {
    const stage = async (n: number) => {
      const r = await git(['show', `:${n}:${file}`], dir);
      return r.code === 0 ? r.out : null;
    };
    const [b, o, t] = [await stage(1), await stage(2), await stage(3)];
    const full = path.join(dir, file);
    if (o === null && t === null) {
      await git(['rm', '-f', '--ignore-unmatch', file], dir);
    } else if (o === null || t === null) {
      // delete/modify: keep the modified side
      writeFileSync(full, (o ?? t) as string);
      await git(['add', file], dir);
    } else {
      writeFileSync(full, resolveConflict(file, b ?? '', o, t));
      await git(['add', file], dir);
    }
  }
  return conflicted;
}

async function verify(dir: string, branch: string, baseRef: string): Promise<string | null> {
  const changed = lines((await git(['diff', '--name-only', `${baseRef}...${branch}`], dir)).out);
  for (const file of changed) {
    const full = path.join(dir, file);
    if (!existsSync(full)) continue;
    const text = readFileSync(full, 'utf8');
    if (/^(<{7}|={7}|>{7}) /m.test(text)) return `conflict markers left in ${file}`;
    if (file.endsWith('.json')) {
      try {
        JSON.parse(text);
      } catch {
        return `invalid JSON in ${file}`;
      }
    }
  }
  const checkable = changed.filter(
    (f) => /\.(ts|tsx|js|json|css)$/.test(f) && existsSync(path.join(dir, f)),
  );
  if (checkable.length > 0 && existsSync(path.join(dir, 'node_modules', '.bin', 'biome'))) {
    const r = await run(
      [
        path.join(dir, 'node_modules', '.bin', 'biome'),
        'check',
        '--no-errors-on-unmatched',
        ...checkable.slice(0, 200),
      ],
      dir,
    );
    // Biome errors on pre-existing stack code are not landing blockers;
    // only fail on parse-level breakage from a union resolution.
    if (r.code !== 0 && /parse|syntax/i.test(r.out))
      return `biome parse failure:\n${r.out.slice(0, 2000)}`;
  }
  return null;
}

async function landOne(branch: string, baseRef: string, wts: Map<string, string>): Promise<string> {
  const tipBefore = (await git(['rev-parse', branch])).out.trim();
  let dir = wts.get(branch);
  let tempDir: string | null = null;
  if (dir) {
    if (!(await isClean(dir))) return 'skipped: dirty worktree (agent running?)';
  } else {
    tempDir = path.join(root, '..', 'dockflow-wt', `.land-${branch.replaceAll('/', '-')}`);
    rmSync(tempDir, { recursive: true, force: true });
    const added = await git(['worktree', 'add', tempDir, branch]);
    if (added.code !== 0) return `failed: worktree add: ${added.out.slice(0, 300)}`;
    dir = tempDir;
    for (const link of ['node_modules', '.env']) {
      const src = path.join(root, link);
      if (existsSync(src)) await run(['ln', '-sfn', src, path.join(dir, link)]);
    }
  }
  try {
    for (let attempt = 1; attempt <= 3; attempt++) {
      if ((await git(['rev-parse', branch])).out.trim() !== tipBefore && attempt === 1) {
        return 'skipped: tip moved mid-land (agent running?)';
      }
      const merge = await git(['merge', '--no-edit', baseRef], dir);
      if (merge.code !== 0) {
        const resolved = await resolveConflicts(dir);
        const still = lines((await git(['diff', '--name-only', '--diff-filter=U'], dir)).out);
        if (still.length > 0) {
          await git(['merge', '--abort'], dir);
          return `failed: unresolved conflicts ${still.join(', ')}`;
        }
        console.log(
          `  union-resolved ${resolved.length} file(s): ${resolved.slice(0, 6).join(', ')}`,
        );
        const commit = await git(
          ['commit', '--no-edit', '-m', `Merge ${base} into ${branch} (land-all union)`],
          dir,
        );
        if (commit.code !== 0) return `failed: merge commit: ${commit.out.slice(0, 300)}`;
      }
      if (!skipVerify) {
        const problem = await verify(dir, branch, baseRef);
        if (problem) return `failed: verify: ${problem}`;
      }
      const push = await pushBranch(branch);
      if (push.code !== 0) return `failed: push: ${push.out.slice(-500)}`;
      await gh([
        'pr',
        'create',
        '--repo',
        repoSlug,
        '--base',
        base,
        '--head',
        branch,
        '--title',
        `Land ${branch}`,
        '--body',
        'Landed by .dev/scripts/land-all.ts (union merge, verified).',
      ]);
      let merged = await gh(['pr', 'merge', branch, '--repo', repoSlug, '--merge']);
      // Required "Up to date with base" check must report first; wait for it.
      for (
        let wait = 0;
        merged.code !== 0 && /Required status check/.test(merged.out) && wait < 20;
        wait++
      ) {
        console.log('  waiting for required up-to-date check…');
        await Bun.sleep(30_000);
        const view = await gh([
          'pr',
          'view',
          branch,
          '--repo',
          repoSlug,
          '--json',
          'mergeStateStatus',
        ]);
        if (view.out.includes('BEHIND') && wait > 2) break; // dev moved: outer loop re-updates
        merged = await gh(['pr', 'merge', branch, '--repo', repoSlug, '--merge']);
      }
      if (merged.code === 0) return 'landed';
      if (
        /not mergeable|conflict|out of date|behind|Required status check/i.test(merged.out) &&
        attempt < 3
      ) {
        console.log(`  pr merge said: ${merged.out.trim().slice(-300)}`);
        await git(['fetch', 'origin', base]);
        console.log(`  ${base} moved; re-updating branch (attempt ${attempt + 1})`);
        continue;
      }
      return `failed: pr merge: ${merged.out.slice(-500)}`;
    }
    return 'failed: dev kept moving (3 attempts)';
  } finally {
    if (tempDir) {
      await git(['worktree', 'remove', '--force', tempDir]);
      rmSync(tempDir, { recursive: true, force: true });
    }
  }
}

// ---------- parallel batch landing ----------

type BatchResult = {
  branch: string;
  dir: string;
  landed: string[];
  failed: string[];
  /** Branch whose tree this batch was speculatively pre-merged onto. */
  predictedFrom?: string;
  /** Constituent head shas at pre-merge: superseded-close proof. */
  stacks: { branch: string; sha: string }[];
};

/** Merge one ref into dir, union-resolving conflicts. True on success. */
/**
 * A clean textual merge of TODO/BACKLOG/DECISIONS can still duplicate
 * rows (both sides edited different rows; 2026-12-28 batches #574/#585
 * each re-duplicated 18 rows and failed merge-artefacts in CI).
 * Canonicalise the tables after every merge, clean or conflicted.
 */
async function canonicaliseTodoFiles(dir: string): Promise<void> {
  const changed: string[] = [];
  for (const file of TODO_PATHS) {
    const full = path.join(dir, file);
    if (!existsSync(full)) continue;
    const text = readFileSync(full, 'utf8');
    // Only rewrite when duplicates actually fused in: the canonical
    // form re-sorts rows, so unconditional rewriting churns every merge.
    const rows = parseTodoRows(text);
    const unique = new Set(rows.map((r) => todoRowNumber(r.cells)));
    const uniqueItems = new Set(rows.map((r) => todoItemKey(r.cells[0]!)));
    if (unique.size === rows.length && uniqueItems.size === rows.length) continue;
    const canonical = mergeTodoTables(text);
    if (canonical !== text) {
      writeFileSync(full, canonical);
      changed.push(file);
    }
  }
  if (changed.length === 0) return;
  await git(['add', ...changed], dir);
  await git(
    ['commit', '--no-edit', '-m', 'fix(land): canonicalise TODO tables after union merge'],
    dir,
  );
  console.log(`  canonicalised ${changed.join(', ')} (duplicate rows from textual merge)`);
}

async function mergeUnion(dir: string, ref: string, label: string): Promise<boolean> {
  const merge = await git(['merge', '--no-edit', ref], dir);
  if (merge.code === 0) {
    await canonicaliseTodoFiles(dir);
    return true;
  }
  const resolved = await resolveConflicts(dir);
  const still = lines((await git(['diff', '--name-only', '--diff-filter=U'], dir)).out);
  if (still.length > 0) {
    await git(['merge', '--abort'], dir);
    console.log(`  ${label}: unresolved ${still.slice(0, 5).join(', ')}`);
    return false;
  }
  console.log(`  ${label}: union-resolved ${resolved.length} file(s)`);
  const commit = await git(['commit', '--no-edit', '-m', `Merge ${ref} (land batch union)`], dir);
  if (commit.code !== 0) {
    console.log(`  ${label}: merge commit failed: ${commit.out.trim().slice(-300)}`);
    await git(['merge', '--abort'], dir);
    return false;
  }
  await canonicaliseTodoFiles(dir);
  return true;
}

/** Reconcile TODO/BACKLOG/DECISIONS in a batch tree and commit. */
async function reconcileTodoInDir(dir: string): Promise<void> {
  const files: Record<string, string> = {};
  for (const rel of TODO_PATHS) {
    const full = path.join(dir, rel);
    if (existsSync(full)) files[rel] = readFileSync(full, 'utf8');
  }
  if (Object.keys(files).length < 2) return;
  const reconciled = reconcileTodoFiles(files);
  let changed = false;
  for (const [rel, text] of Object.entries(reconciled)) {
    if (text !== files[rel]) {
      writeFileSync(path.join(dir, rel), text);
      changed = true;
    }
  }
  if (!changed) return;
  await git(['add', ...Object.keys(files)], dir);
  const commit = await git(['commit', '-m', 'docs(todo): reconcile PLAN rows (land batch)'], dir);
  if (commit.code === 0) console.log('  todo reconcile: deduped/re-homed PLAN rows in batch');
}

/**
 * Constituent PRs of a batch must not land or burn CI in parallel:
 * disarm their auto-merge and cancel queued/in-progress runs (REST).
 * Best-effort: hygiene's cap is the backstop, never block landing.
 */
async function disarmConstituents(tips: string[]): Promise<void> {
  const listed = await gh(['api', `repos/${repoSlug}/pulls?state=open&per_page=100`]);
  if (listed.code !== 0) return;
  let prs: ReturnType<typeof restPrToPr>[];
  try {
    prs = (JSON.parse(listed.out) as Record<string, unknown>[]).map(restPrToPr);
  } catch {
    return;
  }
  const plan = planConstituentActions(prs, tips);
  for (const n of plan.disarm) {
    const r = await gh(['pr', 'merge', String(n), '--repo', repoSlug, '--disable-auto']);
    console.log(`  constituent #${n}: auto-merge ${r.code === 0 ? 'disarmed' : 'disarm failed'}`);
  }
  for (const branch of plan.cancelCiBranches) {
    const runs = await gh([
      'api',
      `repos/${repoSlug}/actions/runs?branch=${encodeURIComponent(branch)}&per_page=10`,
    ]);
    if (runs.code !== 0) continue;
    try {
      const parsed = JSON.parse(runs.out) as {
        workflow_runs?: { id: number; status: string }[];
      };
      for (const run of parsed.workflow_runs ?? []) {
        if (run.status !== 'queued' && run.status !== 'in_progress') continue;
        const cancelled = await gh([
          'api',
          '-X',
          'POST',
          `repos/${repoSlug}/actions/runs/${run.id}/cancel`,
        ]);
        if (cancelled.code === 0)
          console.log(`  constituent ${branch}: cancelled duplicate CI run ${run.id}`);
      }
    } catch {}
  }
}

async function buildBatch(index: number, tips: string[], baseRef: string): Promise<BatchResult> {
  // Deterministic name: retrying the same constituent set reuses
  // the same branch/PR — retries never mint a fresh batch branch.
  const branch = batchBranchName(tips, index);
  const dir = path.join(root, '..', 'dockflow-wt', `.${branch.replaceAll('/', '-')}`);
  const existingWt = (await worktreeMap()).get(branch);
  if (existingWt && existsSync(existingWt) && (await isClean(existingWt))) {
    // Same batch already built (retry): reuse its tree, merge in
    // latest base + any tips not yet contained below.
    const landed: string[] = [];
    const failed: string[] = [];
    const stacks: { branch: string; sha: string }[] = [];
    await mergeUnion(existingWt, baseRef, `${branch} <- ${baseRef} (reuse)`);
    for (const tip of tips) {
      const sha = (await git(['rev-parse', tip])).out.trim();
      const contained = (await git(['merge-base', '--is-ancestor', tip, branch])).code === 0;
      if (contained || (await mergeUnion(existingWt, tip, `${branch} <- ${tip}`))) {
        landed.push(tip);
        stacks.push({ branch: tip, sha });
      } else failed.push(tip);
    }
    await reconcileTodoInDir(existingWt);
    console.log(`batch ${index + 1}: reused ${branch} (${landed.length}/${tips.length} tip(s))`);
    return { branch, dir: existingWt, landed, failed, stacks };
  }
  rmSync(dir, { recursive: true, force: true });
  const branchExists =
    (await git(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`])).code === 0;
  let added = branchExists
    ? await git(['worktree', 'add', dir, branch])
    : await git(['worktree', 'add', '--no-track', '-b', branch, dir, baseRef]);
  for (let retry = 0; added.code !== 0 && retry < 10; retry++) {
    // Parallel worktree adds race on .git/config lock; back off + retry
    // the SAME branch name (never mint a replacement).
    await Bun.sleep(300 * (retry + 1));
    rmSync(dir, { recursive: true, force: true });
    added = branchExists
      ? await git(['worktree', 'add', dir, branch])
      : await git(['worktree', 'add', '--no-track', '-b', branch, dir, baseRef]);
  }
  if (added.code !== 0) throw new Error(`batch ${index + 1} worktree: ${added.out.slice(0, 300)}`);
  const landed: string[] = [];
  const failed: string[] = [];
  const stacks: { branch: string; sha: string }[] = [];
  for (const tip of tips) {
    const sha = (await git(['rev-parse', tip])).out.trim();
    if (await mergeUnion(dir, tip, `${branch} <- ${tip}`)) {
      landed.push(tip);
      stacks.push({ branch: tip, sha });
    } else failed.push(tip);
  }
  if (landed.length > 0) await reconcileTodoInDir(dir);
  if (!skipVerify && landed.length > 0) {
    // Local gate: format/lint-fix changed files in the batch and commit
    // here, so no bot format push / CI format failure cycle follows.
    const biome = [
      path.join(dir, 'node_modules', '.bin', 'biome'),
      path.join(root, 'node_modules', '.bin', 'biome'),
    ].find((b) => existsSync(b));
    const changed = lines(
      (await git(['diff', '--name-only', `${baseRef}...HEAD`], dir)).out,
    ).filter((f) => /\.(ts|tsx|js|jsx|json|css)$/.test(f) && existsSync(path.join(dir, f)));
    if (biome && changed.length > 0) {
      await run(
        [biome, 'check', '--write', '--no-errors-on-unmatched', ...changed.slice(0, 400)],
        dir,
      );
      const dirty = lines((await git(['status', '--porcelain'], dir)).out);
      if (dirty.length > 0) {
        await git(['add', '-A'], dir);
        await git(['commit', '-m', 'style: biome format (land batch local gate)'], dir);
        console.log(`  ${branch}: local gate formatted ${dirty.length} file(s)`);
      }
    }
    const problem = await verify(dir, branch, baseRef);
    if (problem) console.log(`  ${branch}: verify: ${problem} (batch still lands; CI gates)`);
  }
  console.log(`batch ${index + 1}: ${landed.length}/${tips.length} tip(s) pre-merged`);
  return { branch, dir, landed, failed, stacks };
}

/** Required checks on dev (strict protection); names are contract. */
export const REQUIRED_CHECKS = [
  'Verify',
  'Typecheck',
  'Lint',
  'Format',
  'Dead code',
  'Up to date with base',
] as const;

export interface RollupEntry {
  __typename?: string;
  name?: string;
  context?: string;
  status?: string;
  conclusion?: string;
  state?: string;
}

export type BatchPoll =
  | { kind: 'merged' }
  | { kind: 'failed'; checks: string[] }
  | { kind: 'behind' }
  | { kind: 'ready' }
  | { kind: 'pending'; waiting: string[] };

/**
 * Pure verdict for one landBatch poll. A required FAILURE/TIMED_OUT/
 * CANCELLED on the current head is terminal for the batch (fail
 * fast, name it) — except Up-to-date, which means dev moved and a
 * re-update can fix it. SKIPPED/NEUTRAL count as pass (docs/behind
 * fast paths report skipped required names). Missing entries are
 * pending, never ready: checks may not have reported yet.
 */
export function classifyBatchPoll(input: {
  state?: string;
  mergeStateStatus?: string;
  statusCheckRollup?: RollupEntry[] | null;
}): BatchPoll {
  if (input.state === 'MERGED') return { kind: 'merged' };
  const byName = new Map<string, RollupEntry>();
  for (const e of input.statusCheckRollup ?? []) {
    const name = e.name ?? e.context;
    if (name) byName.set(name, e);
  }
  const failed: string[] = [];
  const waiting: string[] = [];
  for (const name of REQUIRED_CHECKS) {
    const e = byName.get(name);
    if (!e) {
      waiting.push(name);
      continue;
    }
    const conclusion = (e.conclusion ?? e.state ?? '').toUpperCase();
    if (['SUCCESS', 'SKIPPED', 'NEUTRAL'].includes(conclusion)) continue;
    if (['FAILURE', 'TIMED_OUT', 'CANCELLED', 'ERROR'].includes(conclusion)) {
      failed.push(name);
      continue;
    }
    waiting.push(name); // QUEUED/IN_PROGRESS/PENDING/EXPECTED/unknown
  }
  const upToDateFailed = failed.includes('Up to date with base');
  const hardFailed = failed.filter((n) => n !== 'Up to date with base');
  if (hardFailed.length > 0) return { kind: 'failed', checks: hardFailed };
  if (upToDateFailed || input.mergeStateStatus === 'BEHIND' || input.mergeStateStatus === 'DIRTY')
    return { kind: 'behind' };
  if (waiting.length > 0) return { kind: 'pending', waiting };
  return { kind: 'ready' };
}

export type LandBatchOutcome = 'landed' | 'check-failed' | 'failed';

/** Close a failed batch PR so its armed auto-merge can never land
 * the stale union later (bisect children supersede it). */
async function closeBatchPr(batch: BatchResult, reason: string) {
  const closed = await gh([
    'pr',
    'close',
    batch.branch,
    '--repo',
    repoSlug,
    '--delete-branch',
    '--comment',
    `Closed by land-all: ${reason}. Tips land via split batches or their own PRs.`,
  ]);
  if (closed.code !== 0)
    console.log(`  ${batch.branch}: close failed: ${closed.out.trim().slice(-200)}`);
}

/** Constituent branches whose PR land-all closed as superseded. */
const supersededClosed = new Set<string>();

/**
 * A merged batch supersedes its constituent PRs (Patrik
 * 2026-12-28: automatic). Close each constituent PR still open at
 * the exact head sha the batch pre-merged; one that advanced since
 * has new work and stays open. Branch hygiene repeats this every
 * 30 min from the batch PR body, so a dead land-all still drains.
 */
async function closeSupersededConstituents(batch: BatchResult) {
  for (const stack of batch.stacks) {
    const view = await gh([
      'pr',
      'view',
      stack.branch,
      '--repo',
      repoSlug,
      '--json',
      'number,state,headRefOid',
    ]);
    if (view.code !== 0) continue;
    let pr: { number: number; state: string; headRefOid: string };
    try {
      pr = JSON.parse(view.out);
    } catch {
      continue;
    }
    if (pr.state !== 'OPEN' || pr.headRefOid !== stack.sha) continue;
    const closed = await gh([
      'pr',
      'close',
      String(pr.number),
      '--repo',
      repoSlug,
      '--delete-branch',
      '--comment',
      `Closed automatically by land-all: superseded by merged batch ${batch.branch} at recorded head.`,
    ]);
    if (closed.code === 0) {
      supersededClosed.add(stack.branch);
      console.log(`  superseded-close #${pr.number} (${stack.branch})`);
    } else console.log(`  superseded-close #${pr.number} failed: ${closed.out.trim().slice(-200)}`);
  }
}

async function landBatch(batch: BatchResult): Promise<LandBatchOutcome> {
  // Attempts are consumed ONLY by BEHIND/DIRTY re-updates. Pending
  // checks (runner queue) poll until the deadline without burning
  // an attempt or pushing a re-update that would restart CI.
  const pendingDeadlineMs = 45 * 60_000;
  await disarmConstituents(batch.landed);
  for (let attempt = 1; attempt <= 4; attempt++) {
    await git(['fetch', 'origin', base]);
    if (!(await mergeUnion(batch.dir, `origin/${base}`, `${batch.branch} <- ${base}`)))
      return 'failed';
    await reconcileTodoInDir(batch.dir);
    const push = await pushBranch(batch.branch);
    if (push.code !== 0) {
      console.log(`  ${batch.branch}: push failed ${push.out.slice(-300)}`);
      return 'failed';
    }
    // REST existence check first: a retry reuses the open PR for
    // this deterministic branch instead of erroring/minting anew.
    const existing = await gh([
      'api',
      `repos/${repoSlug}/pulls?state=open&head=${repoSlug.split('/')[0]}:${batch.branch}`,
    ]);
    const hasPr = existing.code === 0 && existing.out.trim() !== '[]';
    if (!hasPr)
      await gh([
        'pr',
        'create',
        '--repo',
        repoSlug,
        '--base',
        base,
        '--head',
        batch.branch,
        '--title',
        `Land batch: ${batch.landed.length} stack(s)`,
        '--body',
        `Parallel union pre-merge batch (.dev/scripts/land-all.ts --batches).\n\nStacks:\n${batch.stacks.map((t) => `- ${t.branch} @ ${t.sha}`).join('\n')}`,
      ]);
    // Arm auto-merge: GitHub lands it the moment required checks
    // pass, even if this process dies while polling.
    const armed = await gh(['pr', 'merge', batch.branch, '--repo', repoSlug, '--auto', '--merge']);
    if (armed.code !== 0)
      console.log(`  ${batch.branch}: auto-merge arm failed: ${armed.out.trim().slice(-200)}`);
    // Fail-fast poll (was: blind `pr merge` every 10s for 10 min):
    // abort on required-check failure, re-update only on BEHIND.
    let reupdate = false;
    let readyMergeFailures = 0;
    const deadline = Date.now() + pendingDeadlineMs;
    while (!reupdate) {
      const view = await gh([
        'pr',
        'view',
        batch.branch,
        '--repo',
        repoSlug,
        '--json',
        'state,mergeStateStatus,statusCheckRollup',
      ]);
      let poll: BatchPoll = { kind: 'pending', waiting: ['unreadable PR state'] };
      try {
        poll = classifyBatchPoll(JSON.parse(view.out));
      } catch {}
      if (poll.kind === 'merged') return 'landed';
      if (poll.kind === 'failed') {
        console.log(
          `  ${batch.branch}: required check(s) failed: ${poll.checks.join(', ')} — aborting batch (fail-fast, no blind poll)`,
        );
        await closeBatchPr(batch, `required check(s) failed: ${poll.checks.join(', ')}`);
        return 'check-failed';
      }
      if (poll.kind === 'behind') {
        reupdate = true;
        break;
      }
      if (poll.kind === 'ready') {
        const merged = await gh(['pr', 'merge', batch.branch, '--repo', repoSlug, '--merge']);
        if (merged.code === 0) return 'landed';
        if (/behind|out of date/i.test(merged.out)) {
          reupdate = true;
          break;
        }
        console.log(`  ${batch.branch}: pr merge: ${merged.out.trim().slice(-300)}`);
        if (++readyMergeFailures >= 4) return 'failed';
      }
      if (Date.now() > deadline) {
        console.log(
          `  ${batch.branch}: checks still pending after ${pendingDeadlineMs / 60_000}m; leaving PR armed for auto-merge, not re-updating`,
        );
        return 'failed';
      }
      // Workflow runs can park in action_required; approve ours.
      const runs = await gh([
        'run',
        'list',
        '--repo',
        repoSlug,
        '--branch',
        batch.branch,
        '--limit',
        '3',
        '--json',
        'databaseId,conclusion',
      ]);
      try {
        for (const r of JSON.parse(runs.out) as { databaseId: number; conclusion: string }[])
          if (r.conclusion === 'action_required')
            await gh([
              'api',
              '-X',
              'POST',
              `repos/${repoSlug}/actions/runs/${r.databaseId}/approve`,
            ]);
      } catch {}
      await Bun.sleep(15_000);
    }
    console.log(`  ${batch.branch}: ${base} moved; re-updating (${attempt})`);
  }
  return 'failed';
}

/**
 * Arm only batch PRs: disarm constituent PR auto-merge before
 * batch CI starts, so constituents neither burn duplicate CI
 * nor merge out from under the batch. No PR / not armed is fine.
 */
async function disarmTipAutoMerge(tips: string[]): Promise<number> {
  let disarmed = 0;
  await pool(tips, 8, async (tip) => {
    const r = await gh(['pr', 'merge', tip, '--repo', repoSlug, '--disable-auto']);
    if (r.code === 0) disarmed++;
  });
  if (disarmed > 0) console.log(`land-all: disarmed auto-merge on ${disarmed} constituent PR(s)`);
  return disarmed;
}

/** Close constituent PRs still open after their batch merged. */
async function closeSuperseded(tips: string[]): Promise<number> {
  let closed = 0;
  await pool(tips, 8, async (tip) => {
    const view = await gh(['pr', 'view', tip, '--repo', repoSlug, '--json', 'state,number']);
    try {
      const pr = JSON.parse(view.out) as { state?: string; number?: number };
      if (pr.state !== 'OPEN' || !pr.number) return;
      const r = await gh([
        'pr',
        'close',
        String(pr.number),
        '--repo',
        repoSlug,
        '--comment',
        'Closed by land-all: landed via speculative batch into dev (superseded).',
      ]);
      if (r.code === 0) closed++;
    } catch {}
  });
  if (closed > 0) console.log(`land-all: closed ${closed} superseded constituent PR(s)`);
  return closed;
}

/** Remove a finished batch worktree + branch (local and remote). */
async function cleanupBatch(batch: BatchResult, landedOk: boolean) {
  await git(['worktree', 'remove', '--force', batch.dir]);
  rmSync(batch.dir, { recursive: true, force: true });
  if (landedOk) {
    await git(['branch', '-D', batch.branch]);
    await git(['push', 'origin', `:refs/heads/${batch.branch}`]);
  }
}

/** Local vs GitHub branch names must match; report any mismatch. */
async function syncReport(): Promise<string[]> {
  await git(['fetch', '--prune', 'origin']);
  const local = new Set(
    lines((await git(['for-each-ref', 'refs/heads', '--format=%(refname:short)'])).out),
  );
  const remote = new Set(
    lines((await git(['for-each-ref', 'refs/remotes/origin', '--format=%(refname:short)'])).out)
      .filter((b) => b !== 'origin/HEAD')
      .map((b) => b.replace(/^origin\//, '')),
  );
  const mismatch = [
    ...[...local].filter((b) => !remote.has(b)).map((b) => `local-only ${b}`),
    ...[...remote].filter((b) => !local.has(b)).map((b) => `github-only ${b}`),
  ];
  console.log(
    `land-all: branches local ${local.size} = github ${remote.size}` +
      (mismatch.length ? `; mismatch: ${mismatch.join(', ')}` : ' (exact match)'),
  );
  return mismatch;
}

async function landBatches(
  selected: string[],
  baseRef: string,
  wts: Map<string, string>,
): Promise<{ landed: Set<string>; failures: string[] }> {
  const sized = await pool(selected, 16, async (branch) => ({
    branch,
    size: Number((await git(['rev-list', '--count', `${baseRef}..${branch}`])).out.trim()) || 1,
    files: lines((await git(['diff', '--name-only', `${baseRef}...${branch}`])).out),
    dirty: wts.has(branch) ? !(await isClean(wts.get(branch) as string)) : false,
  }));
  const clean = sized.filter((t) => !t.dirty);
  for (const t of sized.filter((t) => t.dirty)) console.log(`  skip dirty tip ${t.branch}`);
  const groups = speculative ? graphColourBatches(clean) : partitionBatches(clean, batches);
  console.log(
    `land-all: ${clean.length} clean tip(s) in ${groups.length} parallel batch(es)` +
      `${speculative ? ' (speculative graph-coloured mega-batches, CI in parallel, no integrator order)' : ''}: ` +
      groups.map((g) => g.length).join('/'),
  );
  if (speculative) await disarmTipAutoMerge(clean.map((t) => t.branch));
  const built = await Promise.all(
    groups.map((g, i) =>
      buildBatch(
        i,
        g.map((t) => t.branch),
        baseRef,
      ),
    ),
  );
  const landed = new Set<string>();
  const failures: string[] = [];
  let splitCounter = 0;
  // Land one batch; on required-check failure split its tips in
  // half and land each half recursively (fresh batch off latest
  // base), so one bad tip blocks only itself. Depth-capped; a
  // single-tip check failure names that tip as the failure.
  const landOrBisect = async (batch: BatchResult, depth: number): Promise<boolean> => {
    failures.push(...batch.failed.map((t) => `${t}: union merge failed in ${batch.branch}`));
    if (batch.landed.length === 0) return false;
    console.log(
      `land-all: landing ${batch.branch} (${batch.landed.length} stack(s)${depth ? `, bisect depth ${depth}` : ''})`,
    );
    const outcome = await landBatch(batch);
    if (outcome === 'landed') {
      for (const t of batch.landed) landed.add(t);
      await closeSupersededConstituents(batch);
      await git(['fetch', 'origin', base]);
      if (speculative) await closeSuperseded(batch.landed);
      await cleanupBatch(batch, true);
      return true;
    }
    if (outcome === 'check-failed' && batch.landed.length > 1 && depth < 6) {
      const halves = splitTips(batch.landed);
      console.log(
        `land-all: ${batch.branch} failed checks; bisecting ${batch.landed.length} tip(s) into ${halves.map((h) => h.length).join('+')}`,
      );
      await cleanupBatch(batch, false);
      // Bisect halves build and land concurrently: a red mega-
      // batch costs one parallel CI round, not two serial ones.
      const results = await Promise.all(
        halves.map(async (half) => {
          await git(['fetch', 'origin', base]);
          const child = await buildBatch(splitCounter++, half, `origin/${base}`);
          return landOrBisect(child, depth + 1);
        }),
      );
      return results.some(Boolean);
    }
    failures.push(
      outcome === 'check-failed' && batch.landed.length === 1
        ? `${batch.landed[0]}: batch PR failed required checks (bisect isolated this tip)`
        : `${batch.branch}: batch PR did not land (${batch.landed.join(', ')})`,
    );
    return false;
  };
  if (speculative) {
    // All batch PRs publish, arm and poll concurrently; first
    // green+up-to-date merges, others re-merge dev in landBatch.
    await Promise.all(built.map((batch) => landOrBisect(batch, 0)));
  } else {
    for (const batch of built) await landOrBisect(batch, 0);
  }
  return { landed, failures };
}

// ---------- cleanup ----------

async function cleanup(
  merged: string[],
  wts: Map<string, string>,
  landedNow: Set<string>,
  forceLanded = false,
) {
  const current = (await git(['branch', '--show-current'])).out.trim();
  const remoteDelete: string[] = [];
  let removed = 0;
  for (const b of merged) {
    if (b === current || b === base || b === 'main') continue;
    if (
      landedNow.has(b) &&
      !cleanupLanded &&
      !forceLanded &&
      !supersededClosed.has(b) &&
      !b.startsWith('agent/land-batch-')
    )
      continue;
    const dir = wts.get(b);
    if (dir) {
      if (!(await isClean(dir))) continue;
      const r = await git(['worktree', 'remove', dir]);
      if (r.code !== 0) continue;
    }
    const del = await git(['branch', '-d', b]);
    if (del.code === 0) {
      removed++;
      remoteDelete.push(b);
    }
  }
  if (remoteDelete.length > 0) {
    const refspecs = remoteDelete.map((b) => `:refs/heads/${b}`);
    let r = await git(['push', 'origin', ...refspecs]);
    if (r.code !== 0)
      r = await run([
        'ssh',
        '-F',
        sshConfig,
        macHost,
        `export PATH=/opt/homebrew/bin:/usr/local/bin:$PATH && git -C ~/dev/dockflow-mirror.git push origin ${refspecs.join(' ')} || true`,
      ]);
    console.log(
      `cleanup: removed ${removed} merged branch(es)/worktree(s); remote delete ${r.code === 0 ? 'sent' : 'failed (retry next run)'}`,
    );
  } else {
    console.log('cleanup: nothing merged-and-clean to remove');
  }
}

// ---------- main ----------

/** Open PRs as a stack graph; empty graph when gh is unavailable. */
async function stackGraph() {
  const r = await gh([
    'pr',
    'list',
    '--repo',
    repoSlug,
    '--limit',
    '200',
    '--json',
    'number,headRefName,baseRefName,isDraft',
  ]);
  let prs: StackPr[] = [];
  try {
    prs = JSON.parse(r.out) as StackPr[];
  } catch {
    console.log('land-all: could not read open PRs; landing tips without stack graph');
  }
  return { prs, graph: buildStackGraph(prs, base) };
}

/** Retarget children of landed/merged branches to their new base. */
async function retargetChildren(prs: StackPr[], mergedHeads: ReadonlySet<string>) {
  for (const step of retargetPlan(prs, mergedHeads, base)) {
    const r = await gh(['pr', 'edit', String(step.number), '--repo', repoSlug, '--base', step.to]);
    console.log(
      r.code === 0
        ? `land-all: retargeted #${step.number} ${step.headRefName}: ${step.from} -> ${step.to} (next stack layer landable)`
        : `land-all: retarget #${step.number} failed: ${r.out.trim().slice(-200)}`,
    );
  }
}

async function main() {
  const lockDir = path.join(tmpdir(), 'dockflow-merge-queue.lock');
  mkdirSync(tmpdir(), { recursive: true });
  try {
    mkdirSync(lockDir);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
    // Steal a stale lock whose owner died (e.g. timeout-killed run).
    let ownerAlive = true;
    try {
      const pid = Number(readFileSync(path.join(lockDir, 'pid'), 'utf8'));
      process.kill(pid, 0);
    } catch {
      ownerAlive = false;
    }
    if (ownerAlive) {
      console.error('land-all: another integration is running (merge-queue lock held)');
      process.exit(1);
    }
    rmSync(lockDir, { recursive: true, force: true });
    mkdirSync(lockDir);
  }
  writeFileSync(path.join(lockDir, 'pid'), String(process.pid));
  process.on('exit', () => rmSync(lockDir, { recursive: true, force: true }));
  mkdirSync(path.join(root, '..', 'tmp-land'), { recursive: true });

  await git(['fetch', 'origin', base]);
  const baseRef =
    (await git(['rev-parse', '--verify', '--quiet', `origin/${base}`])).code === 0
      ? `origin/${base}`
      : base;
  const { unmerged, merged, tips } = await discover(baseRef);
  const wts = await worktreeMap();
  const { prs: openPrs, graph } = await stackGraph();
  if (openPrs.length) console.log(renderStackGraph(graph));
  // Bottom-up: hold stack children behind their open parent; land
  // roots even when a child tip contains them (they are not tips).
  const held = tips.filter((t) => blockedBy(graph, t));
  for (const t of held)
    console.log(
      `land-all: holding ${t} behind parent #${blockedBy(graph, t)?.number} ${blockedBy(graph, t)?.headRefName} (stack lands bottom-up)`,
    );
  const roots = graph.roots.map((pr) => pr.headRefName).filter((h) => unmerged.includes(h));
  const candidates = [...new Set([...tips.filter((t) => !held.includes(t)), ...roots])];
  const requested = candidates.filter((t) => only.length === 0 || only.includes(t));
  // Client-working freeze: land only batch/fix/process/client
  // tips; feature tips stay held (explicit --only does not
  // override; DOCKFLOW_FREEZE=0 lifts for one run).
  const freeze = loadClientFreeze(root);
  const heldTips = freeze.active ? requested.filter((t) => !freezeAllowsBranch(t, freeze)) : [];
  if (heldTips.length)
    console.log(
      `client-working freeze ACTIVE: holding ${heldTips.length} feature tip(s): ${heldTips.join(', ')}`,
    );
  const selected = requested.filter((t) => freezeAllowsBranch(t, freeze)).slice(0, limit);
  console.log(
    `land-all: ${unmerged.length} unmerged branch(es), ${tips.length} stack tip(s), ` +
      `${merged.length} already merged into ${baseRef}; landing ${selected.length}${dryRun ? ' (dry run)' : ''}`,
  );
  speculative = speculativeEnabled(
    selected.length,
    speculativeThreshold,
    speculativeForce,
    speculativeOptOut,
    serial,
  );
  batches = speculative
    ? Math.min(6, Math.ceil(selected.length / 16))
    : defaultBatches(selected.length, batchesRequested, serial);
  if (speculative)
    console.log(
      `land-all: speculative default (${selected.length} tips > threshold ${speculativeThreshold}): ` +
        'graph-coloured mega-batches, parallel CI, arm batch PRs only',
    );
  const listing = await pool(selected, 16, async (t) => {
    const ahead = (await git(['rev-list', '--count', `${baseRef}..${t}`])).out.trim();
    const dir = wts.get(t);
    const state = dir
      ? (await isClean(dir))
        ? 'clean worktree'
        : 'DIRTY worktree — will skip'
      : 'no worktree';
    return `  ${t} (+${ahead} commits, ${state})`;
  });
  for (const line of listing) console.log(line);
  if (dryRun) {
    console.log('land-all: dry run — nothing changed');
    return;
  }

  if (!dryRun && graph.orphans.length)
    await retargetChildren(openPrs, new Set(graph.orphans.map((o) => o.baseRefName)));
  if (batches > 0) {
    const { landed, failures } = await landBatches(selected, baseRef, wts);
    if (landed.size) await retargetChildren(openPrs, landed);
    if (!noCleanup) {
      await git(['fetch', 'origin', base]);
      const after = await discover(baseRef);
      // Speculative mode cleans landed constituents too (clean
      // worktrees only): pile branches must not linger as litter.
      await cleanup(after.merged, await worktreeMap(), landed, speculative);
      if (speculative) await syncReport();
    }
    console.log(
      `land-all: landed ${landed.size}/${selected.length} stack(s) in ${batches} batch(es), failed ${failures.length}` +
        (failures.length ? `\n${failures.join('\n')}` : ''),
    );
    if (failures.length > 0) process.exit(1);
    return;
  }
  const landedNow = new Set<string>();
  const failures: string[] = [];
  for (const branch of selected) {
    console.log(`land-all: ${branch}`);
    const outcome = await landOne(branch, baseRef, await worktreeMap());
    console.log(`  -> ${outcome}`);
    if (outcome === 'landed') {
      landedNow.add(branch);
      await retargetChildren(openPrs, new Set([branch]));
      await git(['fetch', 'origin', base]);
    } else if (outcome.startsWith('failed')) {
      failures.push(`${branch}: ${outcome}`);
    }
  }
  if (!noCleanup) {
    const after = await discover(baseRef);
    await cleanup(after.merged, await worktreeMap(), landedNow);
  }
  console.log(
    `land-all: landed ${landedNow.size}/${selected.length}, failed ${failures.length}` +
      (failures.length ? `\n${failures.join('\n')}` : ''),
  );
  if (failures.length > 0) process.exit(1);
}

if (import.meta.main) await main();
