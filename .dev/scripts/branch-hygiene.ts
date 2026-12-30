/**
 * Automatic branch cleanup / sync. Landing is the land-queue
 * daemon merging pushed slice branches into dev serially and
 * pushing dev directly (.agents/AGENTS.md § Landing); hygiene
 * never creates, arms or closes PRs — PRs exist only for
 * dev->main promotion, external contributions and risky changes
 * needing review, and their head/base branches are protected
 * from deletion here.
 *
 * Runs itself: .github/workflows/branch-hygiene.yml every 30 min
 * (remote side) + .dev/ops/systemd/dockflow-branch-hygiene.timer every
 * 30 min on the VM (local worktrees/branches + sync). Manual:
 *   bun run branches:hygiene            # dry-run report
 *   bun run branches:hygiene --apply    # local + remote
 *   bun run branches:hygiene --apply --remote-only   # CI mode
 *   bun run branches:hygiene --apply --local-only
 * Flags: --min-age-minutes N (default 30), --no-fetch
 *
 * Each run, in order:
 *   1. fetch --prune; inventory local/remote branches, open PRs,
 *      worktrees (dirty = active agent, never touched);
 *   2. classify, then sync local <-> remote (push local-only/
 *      ahead, create local for remote-only, fast-forward clean
 *      locals behind; never force, diverged left alone) —
 *      deletable branches are excluded from sync so a merged
 *      local-only branch is never pushed back to GitHub;
 *   3. delete branches whose commits all survive elsewhere:
 *      merged-PR head at the merged oid (any base), merged into
 *      dev/main, ancestor of a descendant tip, or duplicate tip —
 *      local (clean worktree removed first) and remote, batched.
 *      Protected (dev/main), open-PR head/base, dirty and current
 *      branches are never deleted; merely-merged/ancestor
 *      deletion waits --min-age-minutes so a fresh branch at the
 *      dev tip or a just-finished slice is not evicted mid-handoff;
 *   4. report the remaining unmerged tips (awaiting the land
 *      queue) and the WIP pile, stale tips included.
 * Exit code is non-zero if any action failed (others still run).
 */
import { existsSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { type BranchInfo, PROTECTED_BRANCHES } from './branch-hygiene-classify';
import { classifyBranches } from './classify-branches';
import { restPrToPr } from './rest-pr-to-pr';
import { staleTips } from './stale-tips';
import { syncExclusions } from './sync-exclusions';
import { wipDecision } from './wip-decision';
import { withRateLimitBackoff } from './with-rate-limit-backoff';

const root = path.resolve(import.meta.dir, '../..');
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const remoteOnly = args.includes('--remote-only');
const localOnly = args.includes('--local-only');
const opt = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const minAgeMinutes = Number(opt('--min-age-minutes') ?? '30') || 30;
const repoSlug = process.env.DOCKFLOW_GITHUB_REPO ?? 'marius-patrik/DockFlow';
const errors: string[] = [];
const warnings: string[] = [];

async function run(
  cmd: string[],
  opts: { cwd?: string } = {},
): Promise<{ code: number; out: string }> {
  let proc: Bun.Subprocess<'ignore', 'pipe', 'pipe'>;
  try {
    proc = Bun.spawn(cmd, {
      cwd: opts.cwd ?? root,
      stdout: 'pipe',
      stderr: 'pipe',
      stdin: 'ignore',
    });
  } catch (e) {
    // cwd vanished mid-run (parallel cleanup removed the worktree).
    return { code: 127, out: String(e) };
  }
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout as ReadableStream).text(),
    new Response(proc.stderr as ReadableStream).text(),
    proc.exited,
  ]);
  return { code, out: out + err };
}

async function gitLines(gitArgs: string[]): Promise<string[]> {
  const r = await run(['git', ...gitArgs]);
  if (r.code !== 0) throw new Error(`git ${gitArgs.join(' ')}: ${r.out.trim()}`);
  return r.out
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}

async function pool<T>(items: T[], concurrency: number, fn: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (next < items.length) await fn(items[next++] as T);
    }),
  );
}

const chunk = <T>(items: T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
};

interface Pr {
  headRefName: string;
  baseRefName: string;
}

async function openPrs(): Promise<Pr[]> {
  // REST preferred over GraphQL (gh pr list): cheaper rate budget,
  // paginated explicitly. Rate-limit backoff retries in place.
  const prs: Pr[] = [];
  for (let page = 1; page <= 5; page++) {
    const r = await withRateLimitBackoff(
      () => run(['gh', 'api', `repos/${repoSlug}/pulls?state=open&per_page=100&page=${page}`]),
      { log: (m) => console.log(m) },
    );
    if (r.code !== 0)
      throw new Error(`cannot list open PRs (refusing to act blind): ${r.out.trim()}`);
    const batch = (JSON.parse(r.out) as Record<string, unknown>[]).map(restPrToPr);
    prs.push(...batch);
    if (batch.length < 100) break;
  }
  return prs;
}

/**
 * Heads of merged PRs (any base: stack children merge into their
 * parent branch, so they are never ancestors of dev and the
 * merged-into-dev check alone leaves them on GitHub). Keyed by
 * branch name with the merged head oid; callers only delete when
 * the branch tip still equals that oid, so a reused branch name
 * with new commits is never touched. A failed list degrades to
 * the age-gated ancestor path, never to blind deletion.
 */
async function mergedPrHeads(): Promise<Map<string, string>> {
  const r = await run([
    'gh',
    'pr',
    'list',
    '--repo',
    repoSlug,
    '--state',
    'merged',
    '--limit',
    '200',
    '--json',
    'headRefName,headRefOid',
  ]);
  if (r.code !== 0) {
    warnings.push(`cannot list merged PRs (age-gated cleanup only): ${r.out.trim().slice(0, 200)}`);
    return new Map();
  }
  const heads = new Map<string, string>();
  for (const p of JSON.parse(r.out) as { headRefName: string; headRefOid: string }[]) {
    if (!heads.has(p.headRefName)) heads.set(p.headRefName, p.headRefOid);
  }
  return heads;
}

interface Ref {
  sha: string;
  committerUnix: number;
}

async function refs(prefix: string): Promise<Map<string, Ref>> {
  const lines = await gitLines([
    'for-each-ref',
    prefix,
    '--format=%(refname:short)%09%(objectname)%09%(committerdate:unix)',
  ]);
  const out = new Map<string, Ref>();
  for (const line of lines) {
    const [name, sha, unix] = line.split('\t');
    if (!name || name === 'origin/HEAD') continue;
    out.set(name.replace(/^origin\//, ''), { sha: sha ?? '', committerUnix: Number(unix) || 0 });
  }
  return out;
}

interface Worktree {
  path: string;
  branch: string | null;
  dirty: boolean;
  locked: boolean;
}

async function worktrees(): Promise<Worktree[]> {
  const lines = await gitLines(['worktree', 'list', '--porcelain']);
  const out: Worktree[] = [];
  let current: { path: string; branch: string | null; locked: boolean } | null = null;
  for (const line of lines) {
    if (line.startsWith('worktree ')) {
      if (current) out.push({ ...current, dirty: false });
      current = { path: line.slice(9), branch: null, locked: false };
    } else if (current && line.startsWith('locked')) {
      current.locked = true;
    } else if (current && line.startsWith('branch ')) {
      current.branch = line.slice(7).replace(/^refs\/heads\//, '');
    }
  }
  if (current) out.push({ ...current, dirty: false });
  await pool(out, 16, async (wt) => {
    if (!existsSync(wt.path)) return;
    const r = await run(['git', 'status', '--porcelain'], { cwd: wt.path });
    wt.dirty = r.code !== 0 || r.out.trim().length > 0;
  });
  return out;
}

async function isAncestor(a: string, b: string): Promise<boolean> {
  return (await run(['git', 'merge-base', '--is-ancestor', a, b])).code === 0;
}

/** Batched git ref operation with per-ref retry + error capture. */
async function batchedRefs(
  names: string[],
  makeArgs: (group: string[]) => string[],
  label: string,
) {
  for (const group of chunk(names, 40)) {
    const r = await run(makeArgs(group));
    if (r.code === 0) continue;
    for (const b of group) {
      const one = await run(makeArgs([b]));
      // 'not found' = a batched delete already removed it: success.
      if (one.code !== 0 && !one.out.includes('not found')) {
        // Push races (remote moved mid-run) self-heal next run.
        const sink = label === 'push' ? warnings : errors;
        sink.push(`${label} ${b}: ${one.out.trim().slice(0, 200)}`);
      }
    }
  }
}

/** Local/remote pairs where neither tip contains the other. */
async function divergedBranches(
  local: Map<string, Ref>,
  remote: Map<string, Ref>,
): Promise<Set<string>> {
  const diverged = new Set<string>();
  for (const [name, ref] of local) {
    const r = remote.get(name);
    if (!r || r.sha === ref.sha) continue;
    if (!(await isAncestor(r.sha, ref.sha)) && !(await isAncestor(ref.sha, r.sha))) {
      diverged.add(name);
    }
  }
  return diverged;
}

/** Push local-only/ahead, create/ff clean locals. Returns diverged names. */
async function sync(
  local: Map<string, Ref>,
  remote: Map<string, Ref>,
  dirty: Set<string>,
  exclude: Set<string> = new Set(),
): Promise<string[]> {
  const diverged: string[] = [];
  const push: string[] = [];
  for (const [name, ref] of local) {
    if (PROTECTED_BRANCHES.has(name) || exclude.has(name)) continue;
    const r = remote.get(name);
    if (!r) push.push(name);
    else if (r.sha !== ref.sha) {
      if (await isAncestor(r.sha, ref.sha)) push.push(name);
      else if (!(await isAncestor(ref.sha, r.sha))) diverged.push(name);
    }
  }
  const create: string[] = [];
  const fastForward: string[] = [];
  for (const [name, ref] of remote) {
    if (exclude.has(name)) continue;
    const l = local.get(name);
    if (!l) create.push(name);
    else if (l.sha !== ref.sha && !dirty.has(name) && (await isAncestor(l.sha, ref.sha))) {
      fastForward.push(name);
    }
  }
  console.log(
    `sync: push ${push.length}, create local ${create.length}, ` +
      `fast-forward ${fastForward.length}, diverged ${diverged.length}` +
      (diverged.length ? ` (${diverged.join(', ')})` : ''),
  );
  if (!apply) return diverged;
  await batchedRefs(
    push,
    (g) => ['git', 'push', 'origin', ...g.map((b) => `refs/heads/${b}:refs/heads/${b}`)],
    'push',
  );
  for (const name of create) {
    const r = await run(['git', 'branch', '--track', name, `origin/${name}`]);
    if (r.code !== 0) warnings.push(`create local ${name}: ${r.out.trim().slice(0, 200)}`);
  }
  // Fast-forward via update-ref: safe only because ancestry + clean
  // were checked; a checked-out branch is skipped (its owner pulls).
  const checkedOut = new Set((await worktrees()).map((w) => w.branch).filter(Boolean));
  for (const name of fastForward) {
    if (checkedOut.has(name) || PROTECTED_BRANCHES.has(name)) continue;
    const r = await run(['git', 'update-ref', `refs/heads/${name}`, `origin/${name}`]);
    if (r.code !== 0) warnings.push(`fast-forward ${name}: ${r.out.trim().slice(0, 200)}`);
  }
  return diverged;
}

async function inventory(diverged: Set<string>) {
  const [local, remote] = await Promise.all([refs('refs/heads'), refs('refs/remotes/origin')]);
  const names = new Set([...local.keys(), ...remote.keys()]);
  const mergedNames = new Set(
    (
      await Promise.all([
        gitLines(['branch', '-r', '--merged', 'origin/dev', '--format=%(refname:short)']).catch(
          () => [] as string[],
        ),
        gitLines(['branch', '-r', '--merged', 'origin/main', '--format=%(refname:short)']).catch(
          () => [] as string[],
        ),
        gitLines(['branch', '--merged', 'origin/dev', '--format=%(refname:short)']).catch(
          () => [] as string[],
        ),
      ])
    )
      .flat()
      .map((s) => s.replace(/^origin\//, '')),
  );
  const branches: BranchInfo[] = [...names].map((name) => {
    const ref = remote.get(name) ?? (local.get(name) as Ref);
    return {
      name,
      sha: ref.sha,
      committerUnix: ref.committerUnix,
      merged: mergedNames.has(name),
      containedBy: [],
      diverged: diverged.has(name),
    };
  });
  // Containment: which other branches contain each tip. O(n) git
  // calls, pooled; n is small precisely because this runs often.
  await pool(branches, 16, async (b) => {
    if (b.merged) return;
    const containing = await gitLines([
      'for-each-ref',
      'refs/heads',
      'refs/remotes/origin',
      `--contains=${b.sha}`,
      '--format=%(refname:short)',
    ]).catch(() => [] as string[]);
    b.containedBy = [
      ...new Set(containing.map((s) => s.replace(/^origin\//, '')).filter((s) => s !== b.name)),
    ];
  });
  return { local, remote, branches };
}

/**
 * Remote-delete push args, lease-guarded per branch: the delete
 * only lands if the remote branch still points at the exact sha
 * classification saw. This is what makes --no-fetch (CI, refs from
 * checkout) safe — a branch that moved or was recreated since the
 * snapshot is refused by the lease, never deleted blind.
 */
export function deleteRemoteArgs(names: string[], remote: Map<string, { sha: string }>): string[] {
  return [
    'git',
    'push',
    'origin',
    ...names.flatMap((b) => {
      const sha = remote.get(b)?.sha;
      return [...(sha ? [`--force-with-lease=refs/heads/${b}:${sha}`] : []), `:refs/heads/${b}`];
    }),
  ];
}

async function deleteBranches(
  names: string[],
  local: Map<string, Ref>,
  remote: Map<string, Ref>,
  wts: Worktree[],
) {
  if (names.length === 0) return;
  console.log(`delete ${apply ? '' : '(dry-run) '}${names.length}: ${names.join(', ')}`);
  if (!apply) return;
  const remoteNames = names.filter((n) => remote.has(n));
  if (!localOnly) {
    await batchedRefs(remoteNames, (g) => deleteRemoteArgs(g, remote), 'delete remote');
  }
  if (!remoteOnly) {
    const wtByBranch = new Map(wts.filter((w) => w.branch).map((w) => [w.branch as string, w]));
    const keptForWorktree = new Set<string>();
    await pool(names, 16, async (name) => {
      const wt = wtByBranch.get(name);
      if (!wt || wt.path === root) return;
      // Recheck: an agent may have started new work in this
      // worktree since inventory. Dirty/locked = kept, silently.
      if (!existsSync(wt.path)) return;
      const status = await run(['git', 'status', '--porcelain'], { cwd: wt.path });
      if (wt.dirty || wt.locked || status.code !== 0 || status.out.trim().length > 0) {
        keptForWorktree.add(name);
        return;
      }
      const r = await run(['git', 'worktree', 'remove', wt.path]);
      if (r.code !== 0) {
        keptForWorktree.add(name);
        if (!r.out.includes('modified or untracked') && !r.out.includes('Directory not empty'))
          errors.push(`remove worktree ${wt.path}: ${r.out.trim().slice(0, 200)}`);
      }
    });
    await run(['git', 'worktree', 'prune']);
    await batchedRefs(
      names.filter((n) => local.has(n) && !keptForWorktree.has(n)),
      (g) => ['git', 'branch', '-D', ...g],
      'delete local',
    );
  }
}

function reportWip(tips: string[], branches: BranchInfo[], dirty: Set<string>) {
  const wip = wipDecision({ tips: tips.length, dirty: dirty.size, limit: 0, slug: 'report' });
  const stale = staleTips(branches, tips, Math.floor(Date.now() / 1000));
  console.log(
    `wip: ${wip.wip} (tips ${tips.length} + dirty ${dirty.size}) pile informational; ` +
      `admission/refill by load+CI (dispatch --check), production parallel to landing` +
      `${dirty.size ? ` dirty: ${[...dirty].join(', ')}` : ''}` +
      `${stale.length ? ` stale>24h: ${stale.join(', ')}` : ''}`,
  );
}

async function main() {
  // One local run at a time; CI has its own concurrency group.
  const gitCommonDir = (await gitLines(['rev-parse', '--git-common-dir']))[0] ?? '.git';
  const lockPath = path.join(path.resolve(root, gitCommonDir), 'branch-hygiene.lock');
  if (!remoteOnly && existsSync(lockPath)) {
    const ageMs = Date.now() - statSync(lockPath).mtimeMs;
    if (ageMs < 25 * 60_000) {
      console.log(
        `another branch-hygiene run is active (lock ${Math.round(ageMs / 1000)}s old); skipping`,
      );
      return;
    }
  }
  if (!remoteOnly) writeFileSync(lockPath, String(process.pid));
  try {
    if (!args.includes('--no-fetch')) {
      const fetchArgs = [
        'git',
        'fetch',
        '--prune',
        'origin',
        '+refs/heads/*:refs/remotes/origin/*',
      ];
      let fetch = await run(fetchArgs);
      if (fetch.code !== 0) {
        // Ref-lock race with a parallel fetch: retry once.
        await Bun.sleep(5000);
        fetch = await run(fetchArgs);
      }
      if (fetch.code !== 0) throw new Error(`fetch failed: ${fetch.out.trim()}`);
    }
    const prs = await openPrs();
    const wts = remoteOnly ? [] : await worktrees();
    const dirty = new Set(
      wts.filter((w) => (w.dirty || w.locked) && w.branch).map((w) => w.branch as string),
    );
    const current = (await gitLines(['branch', '--show-current']).catch(() => []))[0] ?? '';
    console.log(
      `branch-hygiene: mode=${apply ? 'APPLY' : 'dry-run'}${remoteOnly ? ' remote-only' : ''}` +
        `${localOnly ? ' local-only' : ''} open PRs=${prs.length} dirty=${dirty.size} min-age=${minAgeMinutes}m`,
    );

    let diverged = new Set<string>();
    if (!remoteOnly) {
      const [local, remote] = await Promise.all([refs('refs/heads'), refs('refs/remotes/origin')]);
      diverged = await divergedBranches(local, remote);
    }

    let { local, remote, branches } = await inventory(diverged);
    const mergedHeads = await mergedPrHeads();
    const result = classifyBranches({
      branches,
      openPrHeads: new Set(prs.map((p) => p.headRefName)),
      openPrBases: new Set(prs.map((p) => p.baseRefName)),
      dirty,
      current,
      nowUnix: Math.floor(Date.now() / 1000),
      minAgeMinutes,
      mergedPrHeads: new Set(
        branches.filter((b) => mergedHeads.get(b.name) === b.sha).map((b) => b.name),
      ),
    });
    console.log(
      `branches: local=${local.size} remote=${remote.size} merged-deletable=${result.deletableMerged.length} ` +
        `ancestor-deletable=${result.deletableAncestor.length} tips=${result.tips.length} kept=${result.kept.length}`,
    );
    reportWip(result.tips, branches, dirty);
    if (!remoteOnly) {
      await sync(local, remote, dirty, syncExclusions(result));
      if (apply) {
        // Refresh refs so the delete step sees what sync pushed.
        await run(['git', 'fetch', '--prune', 'origin', '+refs/heads/*:refs/remotes/origin/*']);
        [local, remote] = await Promise.all([refs('refs/heads'), refs('refs/remotes/origin')]);
      }
    }
    await deleteBranches(
      [...result.deletableMerged, ...result.deletableAncestor],
      local,
      remote,
      wts,
    );
    console.log(
      `tips awaiting land queue: ${result.tips.length}` +
        (result.tips.length ? ` (${result.tips.join(', ')})` : ''),
    );
    if (apply) {
      const [l2, r2] = await Promise.all([refs('refs/heads'), refs('refs/remotes/origin')]);
      console.log(`after: local=${l2.size} remote=${r2.size}`);
    }
  } finally {
    if (!remoteOnly) rmSync(lockPath, { force: true });
  }
  if (warnings.length)
    console.log(`branch-hygiene: ${warnings.length} warning(s):\n- ${warnings.join('\n- ')}`);
  if (errors.length) {
    console.error(`branch-hygiene: ${errors.length} error(s):\n- ${errors.join('\n- ')}`);
    process.exit(1);
  }
}

if (import.meta.main) await main();
