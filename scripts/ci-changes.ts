/**
 * CI change classifier: is this run docs-only?
 *
 * Docs-only runs take the fast path in .github/workflows/ci.yml:
 * only the dependency-free `docs` verify shard (presence/freshness,
 * parity counts, ratchets, docs drift, secret scan, merge
 * artefacts) plus the Verify aggregator; the heavy shards and the
 * Typecheck/Lint/Format/Dead code jobs are skipped. That is safe
 * because every changed file is Markdown: Biome ignores **\/*.md,
 * no code imports a .md file, and the docs shard still runs every
 * gate a Markdown change can break (TODO-table placement/uniqueness
 * and AGENTS.md line ratchet included).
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
 * GH_TOKEN, DESKTOP_RUNNER_VAR, HEAD_REPO. Out:
 * docs_only/behind=true|false and desktop_runner/typecheck_runner (JSON label
 * array) appended to $GITHUB_OUTPUT.
 *
 * Typecheck routing (2026-12-28 incident: desktop runner went
 * offline while DOCKFLOW_DESKTOP_RUNNER=true, 12 Typecheck jobs
 * queued on self-hosted labels for hours; flipping the variable
 * to false did not reroute already-created runs, because runs-on
 * is evaluated at run creation). The Changes job runs on ubuntu
 * first and probes the runner live: Typecheck routes to the
 * desktop only when the variable is true AND the runner reports
 * online AND the head is non-fork. Variable false, runner
 * offline, fork head, or probe failure all fall back to ubuntu,
 * so an offline desktop can never queue Typecheck again.
 */
import { appendFileSync, lstatSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '..');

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

export const UBUNTU_RUNNER = ['ubuntu-24.04'];
export const DESKTOP_RUNNER = ['self-hosted', 'Windows', 'X64', 'dockflow-desktop'];

/**
 * Pure desktop-pool route (Typecheck/Lint/Format/Dead code): desktop only when opted in, runner online,
 * and head non-fork; ubuntu otherwise (fail-safe fallback).
 */
export function desktopRunner(input: {
  variable: string | undefined;
  eventName: string | undefined;
  headRepo: string | undefined;
  repository: string | undefined;
  runnerOnline: boolean;
}): { labels: string[]; reason: string } {
  if (input.variable !== 'true')
    return { labels: UBUNTU_RUNNER, reason: 'DOCKFLOW_DESKTOP_RUNNER is not true' };
  if (input.eventName === 'pull_request' && input.headRepo !== input.repository)
    return { labels: UBUNTU_RUNNER, reason: 'fork head never runs on the desktop' };
  if (!input.runnerOnline)
    return { labels: UBUNTU_RUNNER, reason: 'desktop runner offline/unreachable: ubuntu fallback' };
  return { labels: DESKTOP_RUNNER, reason: 'desktop runner online and opted in' };
}

/** Pure count: online instances in the desktop runner pool. */
export function countOnlineRunners(statuses: string[]): number {
  return statuses.filter((status) => status === 'online').length;
}

async function desktopRunnersOnline(repo: string): Promise<number> {
  // Count every pool instance, not just the first: one instance
  // restarting must not route named jobs back to the saturated
  // ubuntu queue while its siblings sit idle (measured 2026-12-28:
  // Changes reported "desktop offline" with 3 runners online).
  const proc = Bun.spawn(
    [
      'gh',
      'api',
      `repos/${repo}/actions/runners`,
      '--jq',
      '[.runners[] | select(.labels | map(.name) | index("dockflow-desktop")) | .status] | @tsv',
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
    DESKTOP_RUNNER_VAR,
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
    DESKTOP_RUNNER_VAR === 'true' && GITHUB_REPOSITORY
      ? await desktopRunnersOnline(GITHUB_REPOSITORY).catch(() => 0)
      : 0;
  const runnerOnline = runnersOnline > 0;
  const route = desktopRunner({
    variable: DESKTOP_RUNNER_VAR,
    eventName: EVENT_NAME,
    headRepo: HEAD_REPO || GITHUB_REPOSITORY,
    repository: GITHUB_REPOSITORY,
    runnerOnline,
  });
  console.log(`docs_only=${verdict.docsOnly} behind=${verdict.behind} — ${verdict.reason}`);
  console.log(
    `desktop_runner=${JSON.stringify(route.labels)} — ${route.reason} (${runnersOnline} online)`,
  );
  if (GITHUB_OUTPUT)
    appendFileSync(
      GITHUB_OUTPUT,
      `docs_only=${verdict.docsOnly}\nbehind=${verdict.behind}\ntypecheck_runner=${JSON.stringify(route.labels)}\ndesktop_runner=${JSON.stringify(route.labels)}\n`,
    );
}

/** Back-compat alias: routing now covers all named jobs. */
export const typecheckRunner = desktopRunner;
