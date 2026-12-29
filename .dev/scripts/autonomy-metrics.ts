/**
 * Autonomy metrics (.agents/notes/plans/autonomy.md item 15).
 *
 * The plan's "metrics to watch" — merge throughput, revert rate,
 * fix-after-merge rate, merge-conflict repair rate — computed
 * deterministically from git history on a ref (default main), so
 * raising WIP is an evidence decision, not a vibe. Report-only:
 * history legitimately looks bad while integration churns, so this
 * is a dispatch/integration-time readout, not a verify gate.
 * `--strict` exits 1 when a warning threshold trips, for scripts.
 *
 * Honest scope: subjects are the signal (conventional `fix:` prefix,
 * `Revert`, conflict-repair wording), so rates are proxies for
 * review/integration health, not measurements of correctness.
 * Review minutes and cost per slice live in the golden-eval runner
 * (`.dev/scripts/golden-eval.ts`), which owns those inputs.
 *
 * Usage: bun .dev/scripts/autonomy-metrics.ts [--days N] [--ref REF]
 *        [--json] [--strict]
 */

export interface CommitRecord {
  hash: string;
  parents: string[];
  /** Committer time, epoch seconds. */
  time: number;
  subject: string;
}

export interface AutonomyMetrics {
  ref: string;
  days: number;
  commits: number;
  merges: number;
  mergesPerDay: number;
  /** Distinct branch names seen in merge subjects. */
  branchesMerged: number;
  reverts: number;
  revertRate: number;
  fixes: number;
  fixRate: number;
  conflictRepairs: number;
  conflictRepairRate: number;
  /** Local branches not merged into the ref (integration backlog). */
  unmergedBranches: number | null;
  warnings: string[];
}

export const REVERT_RATE_WARN = 0.05;
export const FIX_RATE_WARN = 0.25;
export const CONFLICT_REPAIR_RATE_WARN = 0.1;

/** Parse `git log --format=%H%x1f%P%x1f%ct%x1f%s%x1e` output. */
export function parseGitLog(text: string): CommitRecord[] {
  const records: CommitRecord[] = [];
  for (const chunk of text.split('\x1e')) {
    const line = chunk.trim();
    if (!line) continue;
    const [hash, parents, time, ...rest] = line.split('\x1f');
    if (!hash || time === undefined || !/^\d+$/.test(time)) continue;
    records.push({
      hash,
      parents: parents ? parents.split(' ').filter(Boolean) : [],
      time: Number(time),
      subject: rest.join('\x1f'),
    });
  }
  return records;
}

export function mergeBranchName(subject: string): string | null {
  const match = subject.match(/^Merge branch '([^']+)'/);
  return match?.[1] ?? null;
}

export function isRevert(subject: string): boolean {
  return /^Revert\b/.test(subject) || /^revert(\(|:)/.test(subject);
}

export function isFix(subject: string): boolean {
  return /^fix(\(|:)/.test(subject) || /\bfix(es|ed)?\b/i.test(subject.split(':')[0] ?? '');
}

export function isConflictRepair(subject: string): boolean {
  return /\b(fused|union[- ]resolv|conflict|unfuse|merge[- ]repair)\b/i.test(subject);
}

function rate(part: number, whole: number): number {
  return whole === 0 ? 0 : part / whole;
}

export function computeMetrics(
  commits: CommitRecord[],
  options: { ref?: string; days?: number; now?: number; unmergedBranches?: number | null } = {},
): AutonomyMetrics {
  const days = options.days ?? 7;
  const now = options.now ?? Math.floor(Date.now() / 1000);
  const since = now - days * 86400;
  const window = commits.filter((c) => c.time >= since);
  const merges = window.filter((c) => c.parents.length >= 2);
  const branches = new Set(
    merges.map((c) => mergeBranchName(c.subject)).filter((b): b is string => b !== null),
  );
  const nonMerge = window.filter((c) => c.parents.length < 2);
  const reverts = nonMerge.filter((c) => isRevert(c.subject)).length;
  const fixes = nonMerge.filter((c) => !isRevert(c.subject) && isFix(c.subject)).length;
  const conflictRepairs = nonMerge.filter((c) => isConflictRepair(c.subject)).length;
  const metrics: AutonomyMetrics = {
    ref: options.ref ?? 'main',
    days,
    commits: window.length,
    merges: merges.length,
    mergesPerDay: days === 0 ? 0 : merges.length / days,
    branchesMerged: branches.size,
    reverts,
    revertRate: rate(reverts, merges.length),
    fixes,
    fixRate: rate(fixes, nonMerge.length),
    conflictRepairs,
    conflictRepairRate: rate(conflictRepairs, nonMerge.length),
    unmergedBranches: options.unmergedBranches ?? null,
    warnings: [],
  };
  if (metrics.revertRate > REVERT_RATE_WARN)
    metrics.warnings.push(
      `revert rate ${(metrics.revertRate * 100).toFixed(1)}% > ${REVERT_RATE_WARN * 100}% — integration is landing work that does not stick`,
    );
  if (metrics.fixRate > FIX_RATE_WARN)
    metrics.warnings.push(
      `fix rate ${(metrics.fixRate * 100).toFixed(1)}% > ${FIX_RATE_WARN * 100}% — verification before merge is missing defects`,
    );
  if (metrics.conflictRepairRate > CONFLICT_REPAIR_RATE_WARN)
    metrics.warnings.push(
      `conflict-repair rate ${(metrics.conflictRepairRate * 100).toFixed(1)}% > ${CONFLICT_REPAIR_RATE_WARN * 100}% — branches live too long or touch shared files`,
    );
  return metrics;
}

export function formatMetrics(m: AutonomyMetrics): string {
  const pct = (r: number) => `${(r * 100).toFixed(1)}%`;
  const lines = [
    `autonomy metrics — ${m.ref}, last ${m.days}d`,
    `  commits ${m.commits}, merges ${m.merges} (${m.mergesPerDay.toFixed(1)}/day, ${m.branchesMerged} branches)`,
    `  reverts ${m.reverts} (${pct(m.revertRate)} of merges), fixes ${m.fixes} (${pct(m.fixRate)} of non-merge), conflict repairs ${m.conflictRepairs} (${pct(m.conflictRepairRate)})`,
  ];
  if (m.unmergedBranches !== null)
    lines.push(`  unmerged local branches ${m.unmergedBranches} (integration backlog)`);
  for (const warning of m.warnings) lines.push(`  WARN ${warning}`);
  if (m.warnings.length === 0) lines.push('  no warning thresholds tripped');
  return lines.join('\n');
}

async function git(args: string[]): Promise<string> {
  const proc = Bun.spawn(['git', ...args], { stdout: 'pipe', stderr: 'pipe' });
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (code !== 0) throw new Error(`git ${args.join(' ')} failed: ${err.trim()}`);
  return out;
}

if (import.meta.main) {
  const argv = process.argv.slice(2);
  const value = (flag: string) => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const days = Number(value('--days') ?? 7);
  const ref = value('--ref') ?? 'main';
  if (!Number.isFinite(days) || days <= 0) {
    console.error('--days must be a positive number');
    process.exit(2);
  }
  const log = await git(['log', ref, '--format=%H%x1f%P%x1f%ct%x1f%s%x1e']);
  let unmergedBranches: number | null = null;
  try {
    const branches = await git(['branch', '--no-merged', ref, '--format=%(refname:short)']);
    unmergedBranches = branches.split('\n').filter(Boolean).length;
  } catch {
    unmergedBranches = null;
  }
  const metrics = computeMetrics(parseGitLog(log), { ref, days, unmergedBranches });
  console.log(argv.includes('--json') ? JSON.stringify(metrics, null, 2) : formatMetrics(metrics));
  if (argv.includes('--strict') && metrics.warnings.length > 0) process.exit(1);
}
