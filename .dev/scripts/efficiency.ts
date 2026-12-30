/**
 * Max-efficiency operating system for parallel Dockflow work.
 *
 * Efficiency is rows closed per hour at a high first-pass landing
 * rate, never agent count. This module owns the mechanical parts:
 * a frozen closable batch, collision-aware Percy/Annie partition,
 * claims outside PLAN (integrator updates PLAN once per batch),
 * WIP admission from landing quality, and the metrics report.
 *
 *   bun run efficiency batch [--size 16] [--json]
 *   bun run efficiency claim --owner percy|annie --row <name> --branch <b> --domain <d> --files a,b
 *   bun run efficiency checkpoint --branch <b>
 *   bun run efficiency release --branch <b>
 *   bun run efficiency claims [--json]
 *   bun run efficiency metrics [--hours 4] [--json]
 *
 * Metrics is a land-queue watchdog point: when a daemon was
 * running here and died or stopped heartbeating, metrics
 * respawns it (land-queue watchdog) before reporting, so
 * landing recovers between commits, not only at the next
 * post-commit enqueue. An absent daemon is not first-started.
 *
 * Claims and metric baselines live in the git common dir, shared by
 * every worktree on this VM and never committed. Annie's VM reports
 * exact running/claims to Percy; Percy is the single integrator and
 * the claim registry here is the collision source of truth.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export interface PlanRow {
  number: number;
  name: string;
  priority: string;
  active: boolean;
  branch: string;
  files: string;
  status: string;
}

export interface BatchItem extends PlanRow {
  domain: string;
  owner: 'percy' | 'annie';
  closable: boolean;
  reason: string;
}

export interface Claim {
  owner: string;
  row: string;
  branch: string;
  domain: string;
  files: string[];
  claimedAt: string;
  checkpointAt: string;
}

const BLOCKED =
  /\b(blocked|maintainer|human run|host action|live auth|approval needed|dependency approval|not provisioned|enrol|verify .*desktop|signing)\b/i;

export function parseTodo(plan: string): PlanRow[] {
  const todo = plan.split(/^## TODO$/m)[1]?.split(/^## BACKLOG$/m)[0] ?? '';
  const rows: PlanRow[] = [];
  for (const line of todo.split('\n')) {
    const cells = line.split('|').map((c) => c.trim());
    if (cells.length < 7) continue;
    const match = cells[1]?.match(/^(\d+)\.\s+(.+)$/);
    if (!match) continue;
    rows.push({
      number: Number(match[1]),
      name: match[2] ?? '',
      priority: cells[2] ?? '',
      active: cells[3] === 'yes',
      branch: cells[4] ?? '—',
      files: cells[5] ?? '',
      status: cells[6] ?? '',
    });
  }
  return rows;
}

export function domainOf(row: PlanRow): string {
  const text = row.name.toLowerCase();
  if (/plugin|cordis|\.data/.test(text)) return 'plugins';
  if (/database|db |db:|migration|workspace_id|rls|outbox|idempotency|uuid/.test(text))
    return 'database';
  if (/settings|preferences|appearance|highlight|localstorage/.test(text)) return 'settings';
  if (/landing|dispatch|smoke|gate|source-snippet|catalogue|plans|audit gates/.test(text))
    return 'tooling';
  if (/layout|tab|explorer|search|panel|profile/.test(text)) return 'shell';
  if (/image|vector|diagram|video|music|colour|dwg|hdr/.test(text)) return 'media';
  if (/github|oauth|ssh|invite|passkey|remote|deep link/.test(text)) return 'identity';
  if (/package|strangler|core|version/.test(text)) return 'packages';
  return 'app';
}

function openBoxes(row: PlanRow): number {
  const match = row.status.match(/(\d+) open boxes/);
  return match ? Number(match[1]) : 1;
}

/**
 * Frozen closable batch: priority first, near-complete before broad
 * checklist rows, blocked/human/host rows excluded, then greedy
 * collision partition so one owner holds a domain where possible
 * and both sides stay balanced.
 */
export function selectBatch(rows: PlanRow[], size = 16): BatchItem[] {
  const rank = (p: string) => ({ P0: 0, P1: 1, P2: 2, P3: 3 })[p] ?? 4;
  const candidates = rows
    .filter((row) => !BLOCKED.test(`${row.name} ${row.status}`))
    .sort(
      (a, b) =>
        rank(a.priority) - rank(b.priority) ||
        openBoxes(a) - openBoxes(b) ||
        Number(b.active) - Number(a.active) ||
        a.number - b.number,
    )
    .slice(0, size);
  const counts = { percy: 0, annie: 0 };
  const domainOwner = new Map<string, 'percy' | 'annie'>();
  return candidates.map((row) => {
    const domain = domainOf(row);
    let owner = domainOwner.get(domain);
    if (!owner || Math.abs(counts.percy - counts.annie) >= 2) {
      owner = counts.percy <= counts.annie ? 'percy' : 'annie';
      if (!domainOwner.has(domain)) domainOwner.set(domain, owner);
    }
    counts[owner]++;
    return {
      ...row,
      domain,
      owner,
      closable: openBoxes(row) <= 3,
      reason: row.active ? 'active branch, finish and land' : 'unclaimed closable unit',
    };
  });
}

export function claimConflict(
  claims: Claim[],
  next: Pick<Claim, 'branch' | 'domain' | 'files'>,
): Claim | undefined {
  const files = new Set(next.files);
  return claims.find(
    (claim) =>
      claim.branch !== next.branch &&
      (claim.domain === next.domain || claim.files.some((file) => files.has(file))),
  );
}

export interface EfficiencyMetrics {
  hours: number;
  todoNow: number;
  todoDelta: number | null;
  rowsClosedPerHour: number | null;
  landed: number;
  held: number;
  queued: number;
  firstPassRate: number | null;
  heldAgeMedianMinutes: number | null;
  sliceMedianMinutes: number | null;
  branchAgeMedianMinutes: number | null;
  reworkCommits: number;
  ci: string;
  wipLimit: number;
  wipReason: string;
}

export function wipDecision(input: { firstPassRate: number | null; held: number }): {
  limit: number;
  reason: string;
} {
  if (input.firstPassRate !== null && input.firstPassRate >= 0.9 && input.held <= 2)
    return { limit: 16, reason: 'first-pass >=90% and held <=2: full 8+8' };
  if (input.held > 6 || (input.firstPassRate !== null && input.firstPassRate < 0.6))
    return { limit: 6, reason: 'rework is the bottleneck: cut WIP until held drains' };
  return { limit: 10, reason: 'landing quality recovering: capped WIP' };
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? (sorted[mid] ?? null)
    : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

/** First meaningful error line; warn noise never buries the cause. */
export function firstError(output: string): string {
  const lines = output
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !/^(warn|warning|info|note)\b/i.test(line));
  return (
    lines.find((line) => /\b(error|fail|failed|conflict|✖|×)\b/i.test(line)) ??
    lines[0] ??
    'unknown failure'
  ).slice(0, 500);
}

// ---------- CLI IO ----------

const root = path.resolve(import.meta.dir, '../..');
const argv = process.argv.slice(2);
const command = argv[0] ?? 'metrics';
const opt = (name: string) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};

async function git(args: string[]): Promise<{ code: number; out: string }> {
  const proc = Bun.spawn(['git', ...args], { cwd: root, stdout: 'pipe', stderr: 'pipe' });
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return { code, out: `${out}\n${err}` };
}

async function stateFile(name: string): Promise<string> {
  const common = (await git(['rev-parse', '--git-common-dir'])).out.trim().split('\n')[0] ?? '.git';
  const dir = path.join(
    path.isAbsolute(common) ? common : path.resolve(root, common),
    'dockflow-efficiency',
  );
  mkdirSync(dir, { recursive: true });
  return path.join(dir, name);
}

function readJson<T>(file: string, fallback: T): T {
  try {
    return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(file: string, value: unknown): void {
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(tmp, file);
}

async function claimsFile(): Promise<string> {
  return stateFile('claims.json');
}

async function main(): Promise<number> {
  const plan = readFileSync(path.join(root, '.agents/PLAN.md'), 'utf8');
  const rows = parseTodo(plan);

  if (command === 'batch') {
    const batch = selectBatch(rows, Number(opt('--size') ?? 16) || 16);
    if (argv.includes('--json')) console.log(JSON.stringify(batch, null, 2));
    else {
      console.log(`frozen closable batch ${batch.length} (TODO ${rows.length})`);
      for (const item of batch)
        console.log(
          `${item.owner.padEnd(5)} ${String(item.number).padStart(2)}. [${item.domain}] ${item.name} — ${item.reason}`,
        );
    }
    return 0;
  }

  if (
    command === 'claims' ||
    command === 'claim' ||
    command === 'release' ||
    command === 'checkpoint'
  ) {
    const file = await claimsFile();
    let claims = readJson<Claim[]>(file, []);
    if (command === 'claim') {
      const now = new Date().toISOString();
      const claim: Claim = {
        owner: opt('--owner') ?? 'percy',
        row: opt('--row') ?? '',
        branch: opt('--branch') ?? '',
        domain: opt('--domain') ?? 'app',
        files: (opt('--files') ?? '')
          .split(',')
          .map((f) => f.trim())
          .filter(Boolean),
        claimedAt: now,
        checkpointAt: now,
      };
      if (!claim.row || !claim.branch) {
        console.error('claim needs --row and --branch');
        return 2;
      }
      const conflict = claimConflict(claims, claim);
      if (conflict) {
        console.error(
          `claim refused: ${conflict.owner} holds ${conflict.domain} on ${conflict.branch} (${conflict.row})`,
        );
        return 75;
      }
      claims = [...claims.filter((c) => c.branch !== claim.branch), claim];
      writeJson(file, claims);
      console.log(`claimed ${claim.branch} [${claim.domain}] for ${claim.owner}: ${claim.row}`);
      return 0;
    }
    if (command === 'release' || command === 'checkpoint') {
      const branch = opt('--branch') ?? '';
      claims =
        command === 'release'
          ? claims.filter((c) => c.branch !== branch)
          : claims.map((c) =>
              c.branch === branch ? { ...c, checkpointAt: new Date().toISOString() } : c,
            );
      writeJson(file, claims);
      console.log(`${command} ${branch}`);
      return 0;
    }
    console.log(
      argv.includes('--json')
        ? JSON.stringify(claims, null, 2)
        : claims
            .map(
              (c) => `${c.owner} ${c.branch} [${c.domain}] ${c.row} checkpoint ${c.checkpointAt}`,
            )
            .join('\n') || 'no claims',
    );
    return 0;
  }

  // metrics
  const hours = Number(opt('--hours') ?? 4) || 4;
  const baselineFile = await stateFile('baseline.json');
  const baseline = readJson<{ at: string; todo: number } | null>(baselineFile, null);
  if (!baseline) writeJson(baselineFile, { at: new Date().toISOString(), todo: rows.length });
  const elapsedHours = baseline
    ? Math.max(0.01, (Date.now() - Date.parse(baseline.at)) / 3_600_000)
    : null;
  const todoDelta = baseline ? baseline.todo - rows.length : null;

  const common = (await git(['rev-parse', '--git-common-dir'])).out.trim().split('\n')[0] ?? '.git';
  const queueFile = path.join(
    path.isAbsolute(common) ? common : path.resolve(root, common),
    'dockflow-land-queue/state.json',
  );
  const daemonFile = path.join(path.dirname(queueFile), 'daemon.json');
  if (existsSync(daemonFile)) {
    const watchdog = Bun.spawn(['bun', path.join(root, '.dev/scripts/land-queue.ts'), 'watchdog'], {
      cwd: root,
      stdout: 'pipe',
      stderr: 'pipe',
      env: process.env,
    });
    await watchdog.exited;
  }
  const queue = readJson<{
    entries: {
      branch: string;
      status: string;
      enqueuedAt: string;
      settledAt?: string;
      heldCount?: number;
      attempts?: number;
    }[];
    ciRedSha?: string;
  }>(queueFile, { entries: [] });
  const since = Date.now() - hours * 3_600_000;
  const recent = queue.entries.filter((e) => Date.parse(e.settledAt ?? e.enqueuedAt) >= since);
  const landedEntries = recent.filter((e) => e.status === 'landed');
  const heldEntries = queue.entries.filter((e) => e.status === 'held');
  const measured = landedEntries.filter((e) => e.heldCount !== undefined);
  const firstPass = measured.filter((e) => e.heldCount === 0).length;
  const firstPassRate = measured.length ? firstPass / measured.length : null;
  const wip = wipDecision({ firstPassRate, held: heldEntries.length });

  const branchLines = (
    await git(['for-each-ref', 'refs/remotes/origin/agent', '--format=%(committerdate:unix)'])
  ).out
    .split('\n')
    .map((line) => Number(line.trim()))
    .filter(Boolean);
  const rework = Number(
    (await git(['log', `origin/dev`, `--since=${hours} hours ago`, '--format=%s'])).out
      .split('\n')
      .filter((subject) => /\b(fix|repair|conflict|revert)\b/i.test(subject)).length,
  );
  const ciProc = Bun.spawn(
    [
      'gh',
      'run',
      'list',
      '--branch',
      'dev',
      '--limit',
      '5',
      '--json',
      'workflowName,status,conclusion,createdAt',
    ],
    { cwd: root, stdout: 'pipe', stderr: 'pipe' },
  );
  let ci = queue.ciRedSha ? `red ${queue.ciRedSha.slice(0, 9)}` : 'unknown';
  try {
    const runs = JSON.parse(await new Response(ciProc.stdout).text()) as {
      workflowName: string;
      status: string;
      conclusion: string;
    }[];
    const run = runs.find((r) => r.workflowName === 'CI');
    if (run) ci = `${run.status}${run.conclusion ? `/${run.conclusion}` : ''}`;
  } catch {
    /* gh unavailable: queue state above is the fallback */
  }

  const metrics: EfficiencyMetrics = {
    hours,
    todoNow: rows.length,
    todoDelta,
    rowsClosedPerHour:
      todoDelta !== null && elapsedHours ? Number((todoDelta / elapsedHours).toFixed(2)) : null,
    landed: landedEntries.length,
    held: heldEntries.length,
    queued: queue.entries.filter((e) => e.status === 'queued' || e.status === 'claimed').length,
    firstPassRate: firstPassRate === null ? null : Number(firstPassRate.toFixed(3)),
    heldAgeMedianMinutes: median(
      heldEntries.map((e) => (Date.now() - Date.parse(e.enqueuedAt)) / 60_000),
    ),
    sliceMedianMinutes: median(
      landedEntries
        .filter((e) => e.settledAt)
        .map((e) => (Date.parse(e.settledAt ?? '') - Date.parse(e.enqueuedAt)) / 60_000),
    ),
    branchAgeMedianMinutes: median(branchLines.map((unix) => (Date.now() / 1000 - unix) / 60)),
    reworkCommits: rework,
    ci,
    wipLimit: wip.limit,
    wipReason: wip.reason,
  };
  if (argv.includes('--json')) console.log(JSON.stringify(metrics, null, 2));
  else
    console.log(
      [
        `efficiency last ${hours}h: TODO ${metrics.todoNow} (delta ${metrics.todoDelta ?? 'baseline set'}, ${metrics.rowsClosedPerHour ?? '—'} rows/h)`,
        `landed ${metrics.landed}, first-pass ${metrics.firstPassRate === null ? '—' : `${Math.round(metrics.firstPassRate * 100)}%`}, held ${metrics.held} (median age ${metrics.heldAgeMedianMinutes?.toFixed(0) ?? '—'}m), queued ${metrics.queued}`,
        `slice median ${metrics.sliceMedianMinutes?.toFixed(0) ?? '—'}m, branch age median ${metrics.branchAgeMedianMinutes?.toFixed(0) ?? '—'}m, rework commits ${metrics.reworkCommits}, CI ${metrics.ci}`,
        `WIP limit ${metrics.wipLimit}: ${metrics.wipReason}`,
      ].join('\n'),
    );
  return 0;
}

if (import.meta.main) process.exit(await main());
