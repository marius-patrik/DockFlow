/**
 * Autonomy metrics (.agents/requirements/autonomy.md item 15).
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
import { computeMetrics } from './compute-metrics';
import { formatMetrics } from './format-metrics';
import { parseGitLog } from './parse-git-log';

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
