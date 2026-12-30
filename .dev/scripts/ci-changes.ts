/**
 * CI change classifier: is this run docs-only?
 *
 * Docs-only runs take the fast path in .github/workflows/ci.yml:
 * only the dependency-free `docs` verify shard (presence,
 * parity counts, quality zero gates, docs drift, secret scan, merge
 * artefacts) plus the Verify aggregator; the heavy shards and the
 * Typecheck/Lint/Format/Dead code jobs are skipped. That is safe
 * because every changed file is Markdown: Biome ignores **\/*.md,
 * no code imports a .md file, and the docs shard still runs every
 * gate a Markdown change can break (TODO-table placement/uniqueness
 * included).
 *
 * Behind-base fast path (2026-12-28 landing efficiency): a PR head
 * that does not contain the base tip (compare status behind or
 * diverged) also skips the heavy shards/named jobs. Safe because
 * strict protection + the required Up-to-date check block the
 * merge, and updating the branch creates a new head SHA that
 * re-runs full CI — a skipped-on-stale-head check can never land.
 * Only pull_request events can be behind; dev/main pushes always
 * run full CI.
 *
 * Fail-safe by construction: anything unknown — workflow_dispatch,
 * missing/zero base, compare API error, 300+ files (compare API
 * cap), a symlinked .md — classifies as NOT docs-only, NOT behind,
 * and full CI runs. This script never fails the run.
 *
 * Env in: EVENT_NAME, BASE_SHA, HEAD_SHA, GITHUB_REPOSITORY,
 * GH_TOKEN, CI_POOL_VAR, HEAD_REPO. Out: docs_only/behind,
 * pool_online, headless_matrix, and runner_<job> (JSON label
 * array per portable job) appended to $GITHUB_OUTPUT.
 *
 * Dynamic runner allocation (ci-runner-allocator.ts): no job is
 * fixed to a pool. The Changes job probes how many self-hosted
 * runners carrying the shared dockflow-ci label are online right
 * now and allocates that many portable jobs to the pool, the
 * rest to elastic hosted ubuntu, so every job starts immediately
 * and the total runner count scales with enrollment. Variable
 * false, pool offline, fork head, or probe failure => all
 * hosted, so an offline pool can never queue CI (2026-12-28
 * incident: 12 jobs queued for hours on an offline runner).
 */
import { appendFileSync, lstatSync } from 'node:fs';
import path from 'node:path';
import { allocateRunners, PORTABLE_JOBS } from './ci-runner-allocator';

const root = path.resolve(import.meta.dir, '../..');

/** Pure rule: non-empty and every path is a Markdown file. */
export function isDocsOnly(files: string[]): boolean {
  return files.length > 0 && files.every((f) => f.toLowerCase().endsWith('.md'));
}

/** A symlinked .md could retarget at non-doc content; never fast-path it. */
export function hasSymlink(files: string[], baseDir: string = root): boolean {
  return files.some((f) => {
    try {
      return lstatSync(path.join(baseDir, f)).isSymbolicLink();
    } catch {
      return false; // deleted file: nothing to retarget
    }
  });
}

export interface CompareVerdict {
  docsOnly: boolean;
  behind: boolean;
  reason: string;
}

/**
 * Pure verdict from a compare result. `files` is null when the file
 * list is unusable (300+ cap); `status` is null when the compare
 * itself failed. Behind/diverged wins over docs-only: the diff of a
 * diverged head is not the change that would land.
 */
export function classifyCompare(input: {
  eventName: string | undefined;
  status: string | null;
  files: string[] | null;
  symlink: boolean;
}): CompareVerdict {
  const { eventName, status, files, symlink } = input;
  if (status === null) return { docsOnly: false, behind: false, reason: 'compare unavailable' };
  if (status === 'behind' || status === 'diverged') {
    if (eventName !== 'pull_request')
      return { docsOnly: false, behind: false, reason: `${status} on ${eventName}: full CI` };
    return {
      docsOnly: false,
      behind: true,
      reason: `head does not contain base tip (${status}): heavy shards skip, Up-to-date blocks merge`,
    };
  }
  if (status !== 'ahead' && status !== 'identical')
    return { docsOnly: false, behind: false, reason: `unknown compare status ${status}` };
  if (files === null)
    return { docsOnly: false, behind: false, reason: '300+ files (compare API cap)' };
  if (!isDocsOnly(files))
    return {
      docsOnly: false,
      behind: false,
      reason: `${files.length} changed file(s), not all Markdown`,
    };
  if (symlink)
    return { docsOnly: false, behind: false, reason: 'changed Markdown includes a symlink' };
  return {
    docsOnly: true,
    behind: false,
    reason: `${files.length} Markdown file(s) only: ${files.join(', ')}`,
  };
}

/** Pure count: online instances in the shared dockflow-ci pool. */
export function countOnlineRunners(statuses: string[]): number {
  return statuses.filter((status) => status === 'online').length;
}

async function poolRunnersOnline(repo: string): Promise<number> {
  // Count every pool instance, not just the first: one instance
  // restarting must not route named jobs back to the saturated
  // ubuntu queue while its siblings sit idle (measured 2026-12-28:
  // probe must count the whole pool).
  const proc = Bun.spawn(
    [
      'gh',
      'api',
      `repos/${repo}/actions/runners`,
      '--jq',
      '[.runners[] | select(.labels | map(.name) | index("dockflow-ci")) | .status] | @tsv',
    ],
    { stdout: 'pipe', stderr: 'pipe' },
  );
  const [out, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
  return code === 0 ? countOnlineRunners(out.trim().split(/\s+/).filter(Boolean)) : 0;
}

async function compareFiles(
  repo: string,
  base: string,
  head: string,
): Promise<{ status: string; files: string[] | null } | null> {
  // --jq flattens to TSV: first line "status\tfileCount", then one
  // "filename\tpreviousFilename" line per changed file.
  const proc = Bun.spawn(
    [
      'gh',
      'api',
      `repos/${repo}/compare/${base}...${head}`,
      '--jq',
      '"\\(.status)\\t\\(.files | length)", (.files[]? | [.filename, (.previous_filename // "")] | @tsv)',
    ],
    { stdout: 'pipe', stderr: 'pipe' },
  );
  const [out, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
  if (code !== 0) return null;
  const [header, ...lines] = out.trim().split('\n');
  const [status, count] = (header ?? '').split('\t');
  if (!status) return null;
  // The compare API caps the file list at 300; at the cap the list
  // may be truncated, so a huge change never docs-fast-paths. The
  // status alone still proves behind/diverged.
  const files =
    Number(count) >= 300 ? null : lines.flatMap((line) => line.split('\t').filter(Boolean));
  return { status, files };
}

if (import.meta.main) {
  const {
    EVENT_NAME,
    BASE_SHA,
    HEAD_SHA,
    GITHUB_REPOSITORY,
    GITHUB_OUTPUT,
    CI_POOL_VAR,
    HEAD_REPO,
  } = process.env;
  let verdict: CompareVerdict = { docsOnly: false, behind: false, reason: 'full CI' };
  try {
    if (EVENT_NAME === 'workflow_dispatch') {
      verdict = { docsOnly: false, behind: false, reason: 'workflow_dispatch always runs full CI' };
    } else if (!BASE_SHA || !HEAD_SHA || !GITHUB_REPOSITORY || /^0+$/.test(BASE_SHA)) {
      verdict = { docsOnly: false, behind: false, reason: 'missing base/head/repository' };
    } else {
      const compare = await compareFiles(GITHUB_REPOSITORY, BASE_SHA, HEAD_SHA);
      verdict = classifyCompare({
        eventName: EVENT_NAME,
        status: compare?.status ?? null,
        files: compare?.files ?? null,
        symlink: compare?.files ? hasSymlink(compare.files) : false,
      });
    }
  } catch (e) {
    verdict = { docsOnly: false, behind: false, reason: `classifier error (${String(e)})` };
  }
  // Probe only when opted in: variable false needs no API call.
  const runnersOnline =
    CI_POOL_VAR === 'true' && GITHUB_REPOSITORY
      ? await poolRunnersOnline(GITHUB_REPOSITORY).catch(() => 0)
      : 0;
  const allocation = allocateRunners({
    variable: CI_POOL_VAR,
    eventName: EVENT_NAME,
    headRepo: HEAD_REPO || GITHUB_REPOSITORY,
    repository: GITHUB_REPOSITORY,
    poolOnline: runnersOnline,
    docsOnly: verdict.docsOnly,
  });
  // Headless matrix is generated, not hand-listed: client-smoke
  // panels shard across elastic hosted runners, so shard count is
  // a computed value (6 smoke shards + flow/geometry/shell).
  const smokeShards = 6;
  const headlessMatrix = [
    ...Array.from({ length: smokeShards }, (_, i) => ({
      part: 'smoke',
      smoke_shard: `${i}/${smokeShards}`,
    })),
    { part: 'flow', smoke_shard: '' },
    { part: 'geometry', smoke_shard: '' },
    { part: 'shell', smoke_shard: '' },
  ];
  console.log(`docs_only=${verdict.docsOnly} behind=${verdict.behind} — ${verdict.reason}`);
  console.log(
    `pool_online=${runnersOnline} allocation=${PORTABLE_JOBS.map((j) => `${j}:${allocation[j].includes('dockflow-ci') ? 'pool' : 'hosted'}`).join(' ')}`,
  );
  if (GITHUB_OUTPUT)
    appendFileSync(
      GITHUB_OUTPUT,
      `docs_only=${verdict.docsOnly}\nbehind=${verdict.behind}\npool_online=${runnersOnline}\nheadless_matrix=${JSON.stringify(headlessMatrix)}\n` +
        PORTABLE_JOBS.map((j) => `runner_${j}=${JSON.stringify(allocation[j])}\n`).join(''),
    );
}
