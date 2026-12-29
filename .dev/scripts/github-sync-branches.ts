/**
 * Make local and GitHub branch sets match (2026-12-28:
 * "local and remote should match"), without force-pushing or losing work.
 *
 *   bun .dev/scripts/github-sync-branches.ts [--dry-run] [--prune-merged] [--strict] [--repeat=N]
 *
 * Rules:
 * - Push every local branch that is missing on GitHub or strictly ahead
 *   of it (direct push, else bundle via the push-host mirror, same route
 *   as .dev/scripts/github-push.ts). Never force-pushes: a diverged or
 *   remote-ahead branch is reported and left alone.
 * - Remote-only branches: deleted from GitHub when already merged into
 *   local `dev`/`main`; otherwise fetched into a local branch of the
 *   same name, so matching never destroys unmerged work.
 * - `--prune-merged` additionally deletes local+remote branches merged
 *   into `dev` or head of a merged PR at the merged oid (any base,
 *   stack parents included), skipping protected/current; checked-out
 *   merged branches are prune-pending for hygiene and are never
 *   re-pushed. Without it, merged branches are kept on both sides,
 *   which still matches — except merged-PR heads, which are never
 *   resurrected on GitHub.
 * - Protected `main`/`dev` are never pushed or deleted directly (PR
 *   only); a mismatch there is reported, not forced. External
 *   automation branches (`df-*`, DarkFactory) are reported only.
 * - `--strict` exits 1 on any remaining mismatch, protected/external
 *   included; otherwise exit 0 when everything syncable matches.
 * Re-running is idempotent; branches created by parallel agents
 * mid-run simply show up in the final report for the next run.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '../..');
const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
const pruneMerged = args.has('--prune-merged');
const strict = args.has('--strict');
const sshConfig = path.join(homedir(), '.ssh/config');
const macHost = process.env.DOCKFLOW_PUSH_HOST ?? 'dockflow-host';
const repoSlug = process.env.DOCKFLOW_GITHUB_REPO ?? 'marius-patrik/DockFlow';
const remoteUrl = `https://github.com/${repoSlug}.git`;
const PROTECTED = new Set(['main', 'dev']);
const isExternal = (b: string) => b.startsWith('df-');
const SAFE = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;

async function run(
  cmd: string[],
  opts: { capture?: boolean } = {},
): Promise<{ code: number; out: string }> {
  const proc = Bun.spawn(cmd, {
    cwd: root,
    stdout: opts.capture ? 'pipe' : 'inherit',
    stderr: opts.capture ? 'pipe' : 'inherit',
    stdin: 'ignore',
  });
  const out = opts.capture
    ? (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text())
    : '';
  return { code: await proc.exited, out };
}

async function refs(cmd: string[]): Promise<Map<string, string>> {
  const { code, out } = await run(cmd, { capture: true });
  if (code !== 0) throw new Error(`command failed: ${cmd.join(' ')}\n${out}`);
  const map = new Map<string, string>();
  for (const line of out.split('\n')) {
    const [sha, ref] = line.trim().split(/\s+/);
    if (sha && ref?.startsWith('refs/heads/')) map.set(ref.slice(11), sha);
  }
  return map;
}

const localRefs = () =>
  refs(['git', 'for-each-ref', 'refs/heads', '--format=%(objectname) %(refname)']);
const remoteRefs = () => refs(['git', 'ls-remote', '--heads', 'origin']);

async function isAncestor(a: string, b: string): Promise<boolean> {
  return (await run(['git', 'merge-base', '--is-ancestor', a, b], { capture: true })).code === 0;
}

async function mergedIntoDev(): Promise<Set<string>> {
  const { out } = await run(['git', 'branch', '--merged', 'dev', '--format=%(refname:short)'], {
    capture: true,
  });
  return new Set(out.split('\n').filter(Boolean));
}

/**
 * Heads of merged PRs (any base: stack children merge into their
 * parent branch, never into dev, so merged-into-dev alone misses
 * them and sync resurrects them on GitHub after delete-on-merge).
 * Name -> merged head oid + merge time; a branch only counts as
 * merged while its tip still equals that oid (name reuse is safe).
 * A failed gh call degrades to no merged-head knowledge.
 */
async function mergedPrHeads(): Promise<Map<string, { oid: string; mergedAt: string }>> {
  const { code, out } = await run(
    [
      'gh',
      'pr',
      'list',
      '--state',
      'merged',
      '--limit',
      '200',
      '--json',
      'headRefName,headRefOid,mergedAt',
    ],
    { capture: true },
  );
  const heads = new Map<string, { oid: string; mergedAt: string }>();
  if (code !== 0) return heads;
  for (const p of JSON.parse(out) as {
    headRefName: string;
    headRefOid: string;
    mergedAt: string;
  }[]) {
    if (!heads.has(p.headRefName))
      heads.set(p.headRefName, { oid: p.headRefOid, mergedAt: p.mergedAt });
  }
  return heads;
}

async function checkedOut(): Promise<Set<string>> {
  const { out } = await run(['git', 'worktree', 'list', '--porcelain'], { capture: true });
  const set = new Set<string>();
  for (const line of out.split('\n')) {
    if (line.startsWith('branch refs/heads/')) set.add(line.slice(18));
  }
  return set;
}

function assertSafe(branches: string[]) {
  for (const b of branches) {
    if (!SAFE.test(b) || b.includes('..')) throw new Error(`unsafe branch name: ${b}`);
  }
}

/** Push refspecs and delete remote branches; direct, else via Mac mirror. */
async function pushAndDelete(push: string[], del: string[]): Promise<boolean> {
  assertSafe([...push, ...del]);
  const refspecs = push.map((b) => `refs/heads/${b}:refs/heads/${b}`);
  const directArgs = [...refspecs, ...del.map((b) => `:refs/heads/${b}`)];
  if (directArgs.length === 0) return true;
  const direct = await run(['git', 'push', 'origin', ...directArgs], { capture: true });
  if (direct.code === 0) {
    console.log('sync: pushed/deleted directly to origin');
    return true;
  }
  console.log('sync: direct push unavailable, routing via Mac mirror');
  const dir = mkdtempSync(path.join(tmpdir(), 'dockflow-sync-'));
  const bundle = path.join(dir, 'sync.bundle');
  try {
    let fetchStep = 'true';
    if (push.length > 0) {
      const made = await run([
        'git',
        'bundle',
        'create',
        bundle,
        ...push.map((b) => `refs/heads/${b}`),
      ]);
      if (made.code !== 0) return false;
      const stamp = `${Date.now()}`;
      const remoteBundle = `dev/.dockflow-sync-${stamp}.bundle`;
      const copied = await run(['scp', '-F', sshConfig, bundle, `${macHost}:${remoteBundle}`]);
      if (copied.code !== 0) return false;
      fetchStep = `git -C ~/dev/dockflow-mirror.git fetch -q ~/${remoteBundle} ${refspecs.map((r) => `+${r}`).join(' ')} && rm -f ~/${remoteBundle}`;
    }
    const macScript = [
      'export PATH=/opt/homebrew/bin:/usr/local/bin:$PATH',
      'mkdir -p ~/dev',
      '[ -d ~/dev/dockflow-mirror.git ] || git init --bare -q ~/dev/dockflow-mirror.git',
      `git -C ~/dev/dockflow-mirror.git remote get-url origin >/dev/null 2>&1 || git -C ~/dev/dockflow-mirror.git remote add origin ${remoteUrl}`,
      'gh auth setup-git >/dev/null 2>&1 || true',
      fetchStep,
      `git -C ~/dev/dockflow-mirror.git push origin ${directArgs.join(' ')}`,
    ].join(' && ');
    const pushed = await run(['ssh', '-F', sshConfig, macHost, macScript]);
    if (pushed.code !== 0) {
      console.error('sync: Mac mirror push FAILED');
      return false;
    }
    console.log('sync: pushed/deleted via Mac mirror');
    return true;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// CI enforcement mode (2026-12-28: local=remote "its supposed
// to be enforced"): a CI checkout has no meaningful local branch set,
// so instead fail when GitHub still carries branches already merged
// (into dev, or head of a merged PR on any base — stack children)
// that no open PR uses — the remote half of the mismatch.
// 2h grace so in-flight land batches are not flagged; 1h for
// merged-PR heads, which hygiene deletes on PR close.
if (args.has('--ci-stale-check')) {
  const remote = await remoteRefs();
  const devSha = remote.get('dev');
  if (!devSha) throw new Error('sync: no remote dev branch');
  await run(['git', 'fetch', '-q', 'origin', 'dev'], { capture: true });
  const prs = await run(
    ['gh', 'pr', 'list', '--limit', '200', '--json', 'headRefName,baseRefName'],
    { capture: true },
  );
  if (prs.code !== 0) throw new Error(`sync: gh pr list failed\n${prs.out}`);
  const inUse = new Set<string>();
  for (const pr of JSON.parse(prs.out) as { headRefName: string; baseRefName: string }[]) {
    inUse.add(pr.headRefName);
    inUse.add(pr.baseRefName);
  }
  const mergedHeads = await mergedPrHeads();
  const stale: string[] = [];
  for (const [branch, sha] of remote) {
    if (PROTECTED.has(branch) || isExternal(branch) || inUse.has(branch)) continue;
    const head = mergedHeads.get(branch);
    if (head?.oid === sha && Date.now() - Date.parse(head.mergedAt) > 3600_000) {
      stale.push(branch);
      continue;
    }
    await run(['git', 'fetch', '-q', 'origin', sha], { capture: true });
    if (!(await isAncestor(sha, devSha))) continue;
    const { out } = await run(['git', 'show', '-s', '--format=%ct', sha], { capture: true });
    if (Date.now() / 1000 - Number(out.trim()) > 2 * 3600) stale.push(branch);
  }
  console.log(`sync: ci-stale-check remote ${remote.size}, stale merged ${stale.length}`);
  for (const b of stale.sort()) console.log(`sync: STALE-MERGED ${b}`);
  process.exit(stale.length > 0 ? 1 : 0);
}

const [local, remote] = await Promise.all([localRefs(), remoteRefs()]);
console.log(`sync: local ${local.size}, remote ${remote.size}${dryRun ? ' (dry-run)' : ''}`);

const push: string[] = [];
const pullLocal: string[] = [];
const diverged: string[] = [];
const checked = await checkedOut();
const mergedHeads = await mergedPrHeads();
const isMergedHead = (branch: string, sha: string | undefined) =>
  sha !== undefined && mergedHeads.get(branch)?.oid === sha;
// Classify differing branches in parallel: local-ahead pushes,
// remote-ahead (e.g. another coordinator's VM) fast-forwards the local copy when
// it is not checked out, diverged is reported and left alone.
await Promise.all(
  [...local].map(async ([branch, sha]) => {
    if (PROTECTED.has(branch) || isExternal(branch)) return;
    // Merged-PR head at the merged oid: never (re)push it — that
    // resurrects a branch delete-on-merge already removed.
    if (isMergedHead(branch, sha)) return;
    const remoteSha = remote.get(branch);
    if (remoteSha === sha) return;
    if (!remoteSha) return void push.push(branch);
    // Remote objects may not be local yet; fetch tip first.
    await run(['git', 'fetch', '-q', 'origin', remoteSha], { capture: true });
    if (await isAncestor(remoteSha, sha)) push.push(branch);
    else if (await isAncestor(sha, remoteSha)) {
      if (checked.has(branch)) diverged.push(`${branch} (remote-ahead, checked out)`);
      else pullLocal.push(branch);
    } else diverged.push(branch);
  }),
);

const deleteRemote: string[] = [];
const fetchLocal: string[] = [];
for (const [branch, sha] of remote) {
  if (local.has(branch) || PROTECTED.has(branch) || isExternal(branch)) continue;
  if (isMergedHead(branch, sha)) {
    deleteRemote.push(branch);
    continue;
  }
  // Merged into either side's dev/main (local dev may lag remote).
  const bases = [local.get('dev'), local.get('main'), remote.get('dev'), remote.get('main')].filter(
    Boolean,
  ) as string[];
  let merged = false;
  for (const base of bases) {
    await run(['git', 'fetch', '-q', 'origin', base], { capture: true });
    if (await isAncestor(sha, base)) merged = true;
  }
  (merged ? deleteRemote : fetchLocal).push(branch);
}

let pruneLocal: string[] = [];
const pruneForce = new Set<string>();
/** Merged but checked out locally: hygiene removes the worktree. */
const prunePending = new Set<string>();
if (pruneMerged) {
  const merged = await mergedIntoDev();
  for (const [branch, sha] of local) {
    if (isMergedHead(branch, sha)) {
      merged.add(branch);
      // Stack-merged tips are not ancestors of dev, so `branch -d`
      // would refuse; the oid check above is the safety proof.
      pruneForce.add(branch);
    }
  }
  pruneLocal = [...merged].filter(
    (b) => !PROTECTED.has(b) && !isExternal(b) && !checked.has(b) && local.has(b),
  );
  for (const b of merged) {
    if (PROTECTED.has(b) || isExternal(b) || !local.has(b)) continue;
    if (checked.has(b)) prunePending.add(b);
    if (remote.has(b) && !deleteRemote.includes(b)) deleteRemote.push(b);
  }
  // Pruned/pending branches must not be (re)pushed in the same run.
  for (let i = push.length - 1; i >= 0; i--) {
    const b = push[i] as string;
    if (pruneLocal.includes(b) || prunePending.has(b)) push.splice(i, 1);
  }
}

console.log(
  `sync: push ${push.length}, delete-remote ${deleteRemote.length}, ` +
    `fetch-local ${fetchLocal.length + pullLocal.length}, prune-local ${pruneLocal.length}, diverged ${diverged.length}`,
);
for (const b of diverged) console.log(`sync: DIVERGED (left alone) ${b}`);

if (!dryRun) {
  for (const b of [...fetchLocal, ...pullLocal]) {
    assertSafe([b]);
    const fetched = await run(['git', 'fetch', 'origin', `refs/heads/${b}:refs/heads/${b}`]);
    if (fetched.code !== 0) console.error(`sync: fetch failed for ${b}`);
  }
  await pushAndDelete(push, deleteRemote);
  for (const b of pruneLocal) {
    // -d refuses unmerged; merged was checked above, and a branch
    // that became checked-out mid-run fails safe here. Merged-PR
    // heads need -D (stack tips are not ancestors of dev).
    await run(['git', 'branch', pruneForce.has(b) ? '-D' : '-d', b], { capture: true });
  }
}

// Final verdict from fresh state.
const [localAfter, remoteAfter] = dryRun
  ? [local, remote]
  : await Promise.all([localRefs(), remoteRefs()]);
const mismatches: string[] = [];
for (const b of new Set([...localAfter.keys(), ...remoteAfter.keys()])) {
  if (localAfter.get(b) !== remoteAfter.get(b)) mismatches.push(b);
}
// Checked-out merged branches are prune-pending (hygiene removes
// the worktree), not a sync mismatch to resurrect or fail on.
const syncable = mismatches.filter(
  (b) => !PROTECTED.has(b) && !isExternal(b) && !prunePending.has(b),
);
console.log(
  `sync: after local ${localAfter.size}, remote ${remoteAfter.size}, ` +
    `mismatched ${mismatches.length} (syncable ${syncable.length})`,
);
for (const b of mismatches.sort()) {
  const tag = PROTECTED.has(b)
    ? 'protected'
    : isExternal(b)
      ? 'external'
      : prunePending.has(b)
        ? 'prune-pending'
        : 'MISMATCH';
  console.log(
    `sync: ${tag} ${b} local=${localAfter.get(b)?.slice(0, 8) ?? '-'} remote=${remoteAfter.get(b)?.slice(0, 8) ?? '-'}`,
  );
}
const repeat = Number(process.argv.find((a) => a.startsWith('--repeat='))?.slice(9) ?? '1');
if (syncable.length > 0 && repeat > 1 && !dryRun) {
  // Parallel agents commit mid-run; another pass usually converges.
  console.log(`sync: ${syncable.length} still moving, repeating (${repeat - 1} left)`);
  const next = Bun.spawn(
    [
      process.execPath,
      import.meta.path,
      ...process.argv.slice(2).filter((a) => !a.startsWith('--repeat=')),
      `--repeat=${repeat - 1}`,
    ],
    { cwd: root, stdout: 'inherit', stderr: 'inherit', stdin: 'ignore' },
  );
  process.exit(await next.exited);
}
if (syncable.length > 0 || (strict && mismatches.length > 0)) process.exit(1);
console.log('sync: local and remote match (excluding protected/external reported above)');
