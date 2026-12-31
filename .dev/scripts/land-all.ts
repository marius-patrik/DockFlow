/**
 * Land every ready slice with one command, the integrator way
 * (.agents/AGENTS.md § Landing): from a clean `dev` checkout,
 * under the integration lock, merge each unmerged stack tip into
 * `dev` locally and serially (3-way; union only for the named
 * append-only files — see landing-merge.ts), verify the batch
 * once, then push `dev` directly. CI runs on the dev push.
 *
 *   bun run land                 # land all stack tips
 *   bun run land --dry-run       # list tips / held, change nothing
 *   bun run land --limit 5       # land at most 5 stacks
 *   bun run land --only agent/foo,agent/bar
 *   bun run land --no-cleanup --skip-verify --skip-gates
 *   bun run land --cleanup-landed  # also clean this run's branches
 *
 * No PR is created and no auto-merge is armed: PRs serve
 * dev->main promotion, external contributions and risky changes
 * needing review, and external PRs merge only with the
 * maintainer's approval. A tip whose merge conflicts is held
 * (merge aborted, dev untouched, named in the report) while the
 * rest of the batch lands; the integrator resolves it once.
 * Only `agent/*` slice tips are auto-landed or cleaned: external,
 * risky-review and infrastructure branches (screenshots,
 * integrator/dev, df-*) are never batch-landed here — a single
 * explicit branch lands via merge-queue, external/risky via PR.
 * The merged batch runs the checkout's preflight once before the
 * push (--skip-gates opts out loudly). Dirty-worktree tips are
 * skipped untouched (agent running).
 * Cleanup deletes branches already merged into dev with a clean
 * or absent worktree (local + remote); branches landed in this
 * run keep their worktree unless --cleanup-landed, so a
 * still-running agent is never evicted. Exit is non-zero when a
 * tip was held or landing failed.
 */
import { existsSync } from 'node:fs';
import { acquireIntegrationLock } from './acquire-integration-lock';
import { batchPreflightGate } from './batch-preflight-gate';
import { deleteRemoteBranchIfUnchanged } from './delete-remote-branch-if-unchanged';
import { freezeAllowsBranch } from './freeze-allows-branch';
import { git } from './git';
import { landBranches } from './land-branches';
import { landingRemote } from './landing-remote';
import { landingRoot } from './landing-root';
import { loadClientFreeze } from './load-client-freeze';
import { prLandingRefusal } from './pr-landing-refusal';

const root = landingRoot();
const remote = landingRemote();
const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const opt = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const KNOWN_FLAGS = new Set([
  '--dry-run',
  '--skip-verify',
  '--skip-gates',
  '--no-cleanup',
  '--cleanup-landed',
  '--limit',
  '--only',
  '--base',
]);

const lines = (s: string) =>
  s
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

async function worktreeMap(): Promise<Map<string, string>> {
  const { out } = await git(['worktree', 'list', '--porcelain'], root);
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
  return (await git(['status', '--porcelain'], dir)).out.trim() === '';
}

/** Unmerged local branches and their stack tips (a tip lands its whole stack). */
async function discover() {
  const branches = lines(
    (await git(['for-each-ref', 'refs/heads', '--format=%(refname:short)'], root)).out,
  ).filter((b) => b !== 'dev' && b !== 'main' && !b.startsWith('df-'));
  const mergedSet = new Set(
    lines((await git(['branch', '--merged', 'dev', '--format=%(refname:short)'], root)).out),
  );
  const slice = branches.filter(
    (b) => b.startsWith('agent/') && !b.startsWith('agent/land-batch-'),
  );
  const nonSlice = branches.filter((b) => !slice.includes(b) && !mergedSet.has(b));
  const merged = slice.filter((b) => mergedSet.has(b));
  const unmerged = slice.filter((b) => !mergedSet.has(b));
  const unmergedSet = new Set(unmerged);
  const contained = new Set<string>();
  for (const branch of unmerged) {
    const containers = lines(
      (
        await git(
          ['for-each-ref', 'refs/heads', `--contains=${branch}`, '--format=%(refname:short)'],
          root,
        )
      ).out,
    ).filter((c) => c !== branch && unmergedSet.has(c));
    if (containers.length > 0) contained.add(branch);
  }
  return { merged, unmerged, nonSlice, tips: unmerged.filter((b) => !contained.has(b)) };
}

/** Delete merged branches (local + remote) with a clean or absent worktree. */
async function cleanup(merged: string[], landedNow: Set<string>, cleanupLanded: boolean) {
  const wts = await worktreeMap();
  const remoteDelete: { branch: string; sha: string }[] = [];
  let removed = 0;
  for (const branch of merged) {
    if (landedNow.has(branch) && !cleanupLanded) continue;
    const dir = wts.get(branch);
    if (dir) {
      if (!(await isClean(dir))) continue;
      if ((await git(['worktree', 'remove', dir], root)).code !== 0) continue;
    }
    const sha = (await git(['rev-parse', branch], root)).out.trim();
    if ((await git(['branch', '-d', branch], root)).code === 0) {
      removed++;
      remoteDelete.push({ branch, sha });
    }
  }
  if (remoteDelete.length > 0) {
    const kept: string[] = [];
    for (const { branch, sha } of remoteDelete) {
      const outcome = await deleteRemoteBranchIfUnchanged(root, remote, branch, sha);
      if (outcome === 'kept') kept.push(branch);
    }
    console.log(
      `cleanup: removed ${removed} merged branch(es)/worktree(s)` +
        (kept.length
          ? `; kept remote ${kept.join(', ')} (remote tip moved after landing)`
          : '; remote branches deleted'),
    );
  } else {
    console.log('cleanup: nothing merged-and-clean to remove');
  }
}

async function main(): Promise<number> {
  const refusal = prLandingRefusal(args);
  if (refusal) {
    console.error(`land-all: ${refusal}`);
    return 2;
  }
  const unknown = args.filter(
    (a, i) => a.startsWith('--') && !KNOWN_FLAGS.has(a) && !KNOWN_FLAGS.has(args[i - 1] ?? ''),
  );
  if (unknown.length > 0) {
    console.error(
      `land-all: unknown flag(s) ${unknown.join(', ')}; usage: bun run land [--dry-run] [--limit N] ` +
        '[--only a,b] [--skip-verify] [--skip-gates] [--no-cleanup] [--cleanup-landed]',
    );
    return 2;
  }
  const dryRun = flag('--dry-run');
  const limitArg = opt('--limit');
  if (limitArg !== undefined && !/^[1-9]\d*$/.test(limitArg)) {
    console.error(
      `land-all: --limit ${limitArg} refused; --limit takes a positive integer (omit it to land every tip)`,
    );
    return 2;
  }
  const limit = limitArg === undefined ? Number.POSITIVE_INFINITY : Number(limitArg);
  const onlyArg = opt('--only');
  const only = (onlyArg ?? '').split(',').filter(Boolean);
  if (onlyArg !== undefined && only.length === 0) {
    console.error('land-all: --only refused; name at least one agent/* stack tip');
    return 2;
  }

  const release = acquireIntegrationLock();
  if (!release) {
    console.error('land-all: another integration is running — wait, do not merge in parallel');
    return 1;
  }
  try {
    const current = (await git(['branch', '--show-current'], root)).out.trim();
    if (current !== 'dev') {
      console.error(`land-all: run from the dev checkout (currently on ${current || 'detached'})`);
      return 1;
    }
    if (!dryRun) {
      const dirty = (await git(['status', '--porcelain'], root)).out.trim();
      if (dirty) {
        console.error(`land-all: dev checkout is dirty; slices land from a clean tree:\n${dirty}`);
        return 1;
      }
      const fetched = await git(['fetch', remote, 'dev'], root);
      if (fetched.code !== 0 && (await git(['remote', 'get-url', remote], root)).code === 0) {
        console.error(`land-all: fetch ${remote} dev failed: ${fetched.out.slice(-300)}`);
        return 1;
      }
    }
    const { merged, unmerged, nonSlice, tips } = await discover();
    const unknownOnly = only.filter((o) => !tips.includes(o));
    if (unknownOnly.length > 0) {
      console.error(
        `land-all: --only ${unknownOnly.join(', ')} refused; not unmerged agent/* stack tip(s) ` +
          '(a single explicit branch lands via merge-queue; external/risky branches via PR)',
      );
      return 2;
    }
    if (nonSlice.length > 0) {
      console.log(
        `land-all: skipping non-slice branch(es) ${nonSlice.join(', ')} ` +
          '(only agent/* slices batch-land; external/risky via PR, maintainer merges)',
      );
    }
    const wts = await worktreeMap();
    const freeze = loadClientFreeze(root);
    const requested = tips.filter((t) => only.length === 0 || only.includes(t));
    const frozen = requested.filter((t) => !freezeAllowsBranch(t, freeze));
    if (frozen.length > 0) {
      console.log(
        `client-working freeze ACTIVE: holding ${frozen.length} feature tip(s): ${frozen.join(', ')}`,
      );
    }
    const dirtyTips: string[] = [];
    const selected: string[] = [];
    for (const tip of requested.filter((t) => freezeAllowsBranch(t, freeze))) {
      const dir = wts.get(tip);
      if (dir && !(await isClean(dir))) dirtyTips.push(tip);
      else selected.push(tip);
    }
    const batch = selected.slice(0, limit);
    console.log(
      `land-all: ${unmerged.length} unmerged branch(es), ${tips.length} stack tip(s), ` +
        `${merged.length} already merged into dev; landing ${batch.length} serially into dev` +
        `${dryRun ? ' (dry run)' : ''}`,
    );
    for (const tip of batch) {
      const ahead = (await git(['rev-list', '--count', `dev..${tip}`], root)).out.trim();
      console.log(`  ${tip} (+${ahead} commits)`);
    }
    for (const tip of dirtyTips) console.log(`  skip dirty tip ${tip} (agent running?)`);
    if (dryRun) {
      console.log('land-all: dry run — nothing changed');
      return 0;
    }

    const result = await landBranches({
      root,
      remote,
      branches: batch,
      skipVerify: flag('--skip-verify'),
      log: (m) => console.log(`land-all: ${m}`),
      beforePush: flag('--skip-gates') ? undefined : batchPreflightGate(remote),
    });
    if (result.error) {
      console.error(`land-all: ${result.error}`);
      return 1;
    }
    if (!flag('--no-cleanup')) {
      const after = await discover();
      await cleanup(after.merged, new Set(result.landed), flag('--cleanup-landed'));
    }
    console.log(
      `land-all: landed ${result.landed.length}/${batch.length} stack(s) into dev` +
        `${result.pushed ? `, pushed to ${remote}` : ''}, held ${result.held.length}` +
        (result.held.length
          ? `\n${result.held.map((h) => `  held ${h.branch}: ${h.conflictFiles.join(', ')}`).join('\n')}`
          : ''),
    );
    // Local vs remote branch names match after cleanup; report drift.
    const local = new Set(
      lines((await git(['for-each-ref', 'refs/heads', '--format=%(refname:short)'], root)).out),
    );
    const remoteBranches = new Set(
      lines(
        (await git(['for-each-ref', `refs/remotes/${remote}`, '--format=%(refname:short)'], root))
          .out,
      )
        .filter((b) => b !== `${remote}/HEAD`)
        .map((b) => b.slice(remote.length + 1)),
    );
    const mismatch = [
      ...[...local].filter((b) => !remoteBranches.has(b)).map((b) => `local-only ${b}`),
      ...[...remoteBranches].filter((b) => !local.has(b)).map((b) => `${remote}-only ${b}`),
    ];
    if (mismatch.length > 0) console.log(`land-all: branch mismatch: ${mismatch.join(', ')}`);
    return result.held.length > 0 ? 1 : 0;
  } finally {
    release();
  }
}

if (import.meta.main) process.exit(await main());
