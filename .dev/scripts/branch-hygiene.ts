/**
 * Automatic branch cleanup / landing / sync (Patrik 2026-12-28:
 * "we dont want to do this again so make it so this will be
 * automatic from now on" — after 341 branches piled up).
 *
 * Runs itself: .github/workflows/branch-hygiene.yml every 30 min
 * (remote side) + .dev/ops/systemd/dockflow-branch-hygiene.timer every
 * 30 min on the VM (local worktrees/branches + sync). Manual:
 *   bun run branches:hygiene            # dry-run report
 *   bun run branches:hygiene --apply    # local + remote
 *   bun run branches:hygiene --apply --remote-only   # CI mode
 *   bun run branches:hygiene --apply --local-only
 * Flags: --min-age-minutes N (default 30), --no-fetch,
 *        --no-prs (skip draft-PR creation + auto-merge enabling)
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
 *      merged-PR head at the merged oid (any base, stack parents
 *      included), merged into dev/main, ancestor of a descendant
 *      tip, or duplicate tip — local (clean worktree removed
 *      first) and remote, batched. Protected (dev/main), open-PR
 *      head/base, dirty and current branches are never deleted;
 *      merely-merged/ancestor deletion waits --min-age-minutes so
 *      a fresh branch at the dev tip or a just-finished slice is
 *      not evicted mid-handoff;
 *   4. every remaining unmerged tip older than the age gate with
 *      no open PR gets a DRAFT PR into dev (or onto its stacked
 *      parent PR) — orphan branches cannot be forgotten, and
 *      draft means unfinished work never lands itself;
 *   5. superseded constituent PRs of merged batches close
 *      automatically (recorded head sha / ancestor / patch-
 *      equivalent proof, planSupersededClose) and their clean
 *      branch/worktree is deleted in the same run;
 *   6. PR stacks (.dev/scripts/pr-stack.ts): orphan stack children whose
 *      parent merged away are retargeted to dev, becoming roots;
 *   7. auto-merge arming is capped (landing efficiency): every
 *      eligible land-all batch PR, the bottom PR of every stack
 *      (independent streams drain bottom-up; children never armed),
 *      plus at most the oldest ready PR into dev (merge commit,
 *      never squash; hold/no-auto-merge opts out) — arming the
 *      whole pile under strict protection only churns, land-all
 *      batches drain the rest.
 *      During the client-working freeze (.agents/freeze.json
 *      active) only batch + fix/process/client PRs arm;
 *      feature/held PRs are disarmed if re-armed
 *      (.dev/scripts/client-freeze.ts).
 *
 * Ready signal = PR marked ready-for-review. That is the one
 * human/agent action left; everything else is automatic.
 * Exit code is non-zero if any action failed (others still run).
 */
import { existsSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  type BranchInfo,
  classifyBranches,
  isBatchPr,
  PROTECTED_BRANCHES,
  parseBatchStacks,
  planAutoMerge,
  planSupersededClose,
  staleTips,
  syncExclusions,
  wipDecision,
} from './branch-hygiene-classify';
import { loadClientFreeze } from './client-freeze';
import { restPrToPr, withRateLimitBackoff } from './landing-automation';
import { buildStackGraph, retargetPlan } from './pr-stack';

const root = path.resolve(import.meta.dir, '../..');
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const remoteOnly = args.includes('--remote-only');
const localOnly = args.includes('--local-only');
const noPrs = args.includes('--no-prs');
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

const ghRun = (ghArgs: string[]) =>
  withRateLimitBackoff(() => run(['gh', ...ghArgs]), { log: (m) => console.log(m) });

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
  number: number;
  headRefName: string;
  headRefOid: string;
  baseRefName: string;
  isDraft: boolean;
  labels: { name: string }[];
  autoMergeRequest: unknown;
  mergeStateStatus?: string | undefined;
  title?: string;
  isExternal?: boolean;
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

/** A draft PR that already exists (created since the open-PR list
 * was fetched) is the desired end state, not a failure. */
export function draftPrAlreadyExists(out: string): boolean {
  return out.includes('a pull request for branch') && out.includes('already exists');
}

/**
 * Close open PRs whose content already landed via a merged batch.
 * Evidence is mechanical (planSupersededClose); a constituent that
 * advanced after its batch merged stays open. Returns the PRs
 * still open; closed heads are deleted (clean worktree only) so
 * sync/classify cannot resurrect them as orphan tips.
 */
async function closeSuperseded(prs: Pr[], dirty: Set<string>, wts: Worktree[]): Promise<Pr[]> {
  const merged = await run([
    'gh',
    'pr',
    'list',
    '--repo',
    repoSlug,
    '--state',
    'merged',
    '--limit',
    '100',
    '--json',
    'number,headRefName,body',
  ]);
  if (merged.code !== 0) {
    warnings.push(
      `superseded-close: cannot list merged batches: ${merged.out.trim().slice(0, 200)}`,
    );
    return prs;
  }
  const batches = (
    JSON.parse(merged.out) as { number: number; headRefName: string; body: string }[]
  )
    .filter((b) => isBatchPr(b.headRefName))
    .map((b) => ({ number: b.number, stacks: parseBatchStacks(b.body ?? '') }));
  const ancestorOfBase = new Set<number>();
  const patchEquivalent = new Set<number>();
  await pool(prs, 16, async (pr) => {
    const head = `origin/${pr.headRefName}`;
    if ((await run(['git', 'rev-parse', '--verify', '--quiet', head])).code !== 0) return;
    if (await isAncestor(head, 'origin/dev')) ancestorOfBase.add(pr.number);
    const cherry = await run(['git', 'cherry', 'origin/dev', head]);
    if (cherry.code === 0 && !cherry.out.split('\n').some((l) => l.startsWith('+')))
      patchEquivalent.add(pr.number);
  });
  const plan = planSupersededClose({
    openPrs: prs.map((p) => ({ ...p, headSha: p.headRefOid })),
    mergedBatches: batches,
    ancestorOfBase,
    patchEquivalent,
    dirty,
  });
  console.log(
    `superseded-close ${apply ? '' : '(dry-run) '}${plan.length}` +
      (plan.length ? `: ${plan.map((c) => `#${c.number} (${c.reason})`).join(', ')}` : ''),
  );
  if (!apply || plan.length === 0) return prs;
  const closed = new Set<number>();
  for (const c of plan) {
    const r = await run([
      'gh',
      'pr',
      'close',
      String(c.number),
      '--repo',
      repoSlug,
      '--delete-branch',
      '--comment',
      `Closed automatically by branch hygiene: superseded — ${c.reason}.`,
    ]);
    if (r.code === 0) closed.add(c.number);
    else warnings.push(`superseded-close #${c.number}: ${r.out.trim().slice(0, 200)}`);
  }
  const heads = plan.filter((c) => closed.has(c.number)).map((c) => c.headRefName);
  if (heads.length) {
    const [local, remote] = await Promise.all([refs('refs/heads'), refs('refs/remotes/origin')]);
    await deleteBranches(heads, local, remote, wts);
  }
  return prs.filter((p) => !closed.has(p.number));
}

async function ensureDraftPrs(
  tips: string[],
  branches: BranchInfo[],
  prs: Pr[],
  remote: Map<string, Ref>,
) {
  const prHeads = new Set(prs.map((p) => p.headRefName));
  const byName = new Map(branches.map((b) => [b.name, b]));
  const now = Date.now() / 1000;
  const orphans = tips.filter(
    (name) =>
      remote.has(name) &&
      !name.startsWith('df-main/') &&
      !prHeads.has(name) &&
      now - (byName.get(name)?.committerUnix ?? 0) >= minAgeMinutes * 60,
  );
  console.log(
    `orphan tips needing draft PR: ${orphans.length}${orphans.length ? ` (${orphans.join(', ')})` : ''}`,
  );
  if (!apply || orphans.length === 0) return;
  for (const name of orphans) {
    // Stacked parent: deepest open-PR head contained in this tip.
    let base = 'dev';
    let bestAhead = -1;
    for (const pr of prs) {
      if (pr.headRefName === name || !remote.has(pr.headRefName)) continue;
      if (!(await isAncestor(`origin/${pr.headRefName}`, `origin/${name}`))) continue;
      const ahead = Number(
        (
          await gitLines(['rev-list', '--count', `origin/dev..origin/${pr.headRefName}`]).catch(
            () => ['0'],
          )
        )[0],
      );
      if (ahead > bestAhead) {
        bestAhead = ahead;
        base = pr.headRefName;
      }
    }
    const subject =
      (await gitLines(['log', '-1', '--format=%s', `origin/${name}`]).catch(() => []))[0] ?? name;
    const r = await ghRun([
      'pr',
      'create',
      '--repo',
      repoSlug,
      '--draft',
      '--base',
      base,
      '--head',
      name,
      '--title',
      subject.slice(0, 120),
      '--body',
      'Opened automatically by branch hygiene so this tip cannot be forgotten. ' +
        'Mark ready for review to land it (auto-merge then applies); ' +
        'label `hold` to keep it out of auto-merge.',
    ]);
    if (r.code !== 0 && !draftPrAlreadyExists(r.out)) {
      errors.push(`draft PR ${name}: ${r.out.trim().slice(0, 200)}`);
    } else console.log(`draft PR present: ${name} -> ${base}`);
  }
}

/** Stack children whose parent merged away become dev roots. */
async function retargetOrphans(prs: Pr[]) {
  const graph = buildStackGraph(prs);
  const plan = retargetPlan(prs, new Set(graph.orphans.map((o) => o.baseRefName)));
  for (const step of plan)
    console.log(`stack retarget: #${step.number} ${step.headRefName} ${step.from} -> ${step.to}`);
  if (!apply) return;
  for (const step of plan) {
    const r = await run([
      'gh',
      'pr',
      'edit',
      String(step.number),
      '--repo',
      repoSlug,
      '--base',
      step.to,
    ]);
    if (r.code !== 0) errors.push(`stack retarget #${step.number}: ${r.out.trim().slice(0, 200)}`);
    else {
      const pr = prs.find((p) => p.number === step.number);
      if (pr) pr.baseRefName = step.to;
    }
  }
}

async function enableAutoMerge(prs: Pr[]) {
  const freeze = loadClientFreeze(root);
  if (freeze.active)
    console.log(
      `client-working freeze ACTIVE (.agents/freeze.json): arming only batch + fix/process/client PRs; ` +
        `held ${freeze.heldPrNumbers.map((n) => `#${n}`).join(', ') || 'none'} disarmed if re-armed`,
    );
  const { arm, disarm } = planAutoMerge({ prs, freeze });
  console.log(
    `auto-merge: arm ${arm.length}${arm.length ? ` (${arm.map((n) => `#${n}`).join(', ')})` : ''}` +
      ` (batch PRs + oldest landable), disarm excess ${disarm.length}` +
      `${
        disarm.length
          ? ` (${disarm
              .slice(0, 20)
              .map((n) => `#${n}`)
              .join(', ')}${disarm.length > 20 ? ', …' : ''})`
          : ''
      }`,
  );
  if (!apply) return;
  // Pooled: disarming the pre-cap pile (87 armed) serially would
  // take minutes of gh round-trips every hygiene run.
  await pool(disarm, 8, async (n) => {
    const r = await ghRun(['pr', 'merge', String(n), '--repo', repoSlug, '--disable-auto']);
    // A PR that merged/closed mid-run is the goal state, not an error.
    if (r.code !== 0) warnings.push(`disarm auto-merge #${n}: ${r.out.trim().slice(0, 200)}`);
  });
  await pool(arm, 8, async (n) => {
    const r = await ghRun(['pr', 'merge', String(n), '--repo', repoSlug, '--auto', '--merge']);
    if (r.code !== 0) errors.push(`auto-merge #${n}: ${r.out.trim().slice(0, 200)}`);
  });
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
    let prs = await openPrs();
    const wts = remoteOnly ? [] : await worktrees();
    const dirty = new Set(
      wts.filter((w) => (w.dirty || w.locked) && w.branch).map((w) => w.branch as string),
    );
    const current = (await gitLines(['branch', '--show-current']).catch(() => []))[0] ?? '';
    console.log(
      `branch-hygiene: mode=${apply ? 'APPLY' : 'dry-run'}${remoteOnly ? ' remote-only' : ''}` +
        `${localOnly ? ' local-only' : ''} open PRs=${prs.length} dirty=${dirty.size} min-age=${minAgeMinutes}m`,
    );

    if (!noPrs && !localOnly) prs = await closeSuperseded(prs, dirty, wts);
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
        // Refresh refs so delete/draft-PR steps see what sync pushed.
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
    if (!noPrs && !localOnly) {
      await ensureDraftPrs(result.tips, branches, prs, remote);
      await retargetOrphans(prs);
      await enableAutoMerge(prs);
    }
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
