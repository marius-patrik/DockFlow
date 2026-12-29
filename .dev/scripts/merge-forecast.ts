/**
 * Merge-conflict forecast (.agents/notes/plans/autonomy.md item 16).
 *
 * Max-parallel dispatch means dozens of agent branches are in flight
 * against a main that moves every few minutes. The recurring failure
 * is not a branch being wrong — it is two correct branches touching
 * the same file, discovered only mid-merge as fused imports, fused
 * what's-new entries and duplicate exports. This forecast makes the
 * collision visible BEFORE integration:
 *
 *   clean   no file the branch changed has moved on main since the
 *           merge-base — land it first, it only gets worse
 *   low     overlap only on known append/union files (what's-new,
 *           changelog, TODO, i18n, PRD/parity docs) — union-resolve
 *   medium  overlap on ordinary code/docs files
 *   high    overlap on code plus a large behind count, or many
 *           overlapping code files — expect real conflict work
 *
 * It also reports pairwise branch-vs-branch code overlap (the next
 * collision after the first of the pair lands) and suggests a
 * landing order: cleanest first, so each merge shrinks the surface
 * for the rest. Report-only; deliberately NOT a verify gate — the
 * forecast legitimately changes while agents run. `--strict` exits
 * 1 when any branch is high risk, for integration scripts.
 *
 * Usage: bun .dev/scripts/merge-forecast.ts [--json] [--strict]
 *        [--branch agent/x ...] [--limit N] [--base main]
 * Default scope: every local agent/* branch not merged into base.
 * Overlap is file-level, not hunk-level: a forecast, not a verdict —
 * git may still merge an overlapping file cleanly, and a clean
 * forecast does not prove the combination builds (verify does).
 */

export type ForecastRisk = 'clean' | 'low' | 'medium' | 'high';

/** Files every slice touches; conflicts there are union-resolvable. */
const HOT_PATTERNS: RegExp[] = [
  /^packages\/client\/src\/lib\/help\/whats-new\.ts$/,
  /^(\.agents\/PLAN\.md|PLAN\.md)$/,
  /^packages\/client\/src\/i18n\//,
  /^\.agents\/PRD\.md$/,
  /^\.agents\/notes\/requirements\//,
  /^\.agents\/AGENTS\.md$/,
  /^\.agents\/notes\/plans\/autonomy\.md$/,
];

export function isHotFile(path: string): boolean {
  return HOT_PATTERNS.some((pattern) => pattern.test(path));
}

export interface BranchForecast {
  branch: string;
  ahead: number;
  behind: number;
  changedFiles: number;
  /** Files changed on both the branch and base since merge-base. */
  overlap: string[];
  /** Overlap excluding known union-resolve hot files. */
  codeOverlap: string[];
  hotOverlap: string[];
  risk: ForecastRisk;
  /** Relative within a run; lower lands first. */
  score: number;
}

export function forecastBranch(input: {
  branch: string;
  ahead: number;
  behind: number;
  branchFiles: string[];
  baseFilesSinceBase: string[];
}): BranchForecast {
  const baseSet = new Set(input.baseFilesSinceBase);
  const overlap = [...new Set(input.branchFiles.filter((f) => baseSet.has(f)))].sort();
  const hotOverlap = overlap.filter(isHotFile);
  const codeOverlap = overlap.filter((f) => !isHotFile(f));
  let risk: ForecastRisk;
  if (overlap.length === 0) risk = 'clean';
  else if (codeOverlap.length === 0) risk = 'low';
  else if (codeOverlap.length >= 5 || (codeOverlap.length >= 2 && input.behind >= 50))
    risk = 'high';
  else risk = 'medium';
  const score = codeOverlap.length * 10 + hotOverlap.length + Math.min(input.behind, 200) / 100;
  return {
    branch: input.branch,
    ahead: input.ahead,
    behind: input.behind,
    changedFiles: new Set(input.branchFiles).size,
    overlap,
    codeOverlap,
    hotOverlap,
    risk,
    score: Math.round(score * 100) / 100,
  };
}

export interface PairOverlap {
  a: string;
  b: string;
  /** Shared code files (hot files excluded — everyone touches them). */
  files: string[];
}

export function pairwiseOverlap(branches: { branch: string; files: string[] }[]): PairOverlap[] {
  const pairs: PairOverlap[] = [];
  for (let i = 0; i < branches.length; i++) {
    for (let j = i + 1; j < branches.length; j++) {
      const a = branches[i];
      const b = branches[j];
      if (!a || !b) continue;
      const bSet = new Set(b.files);
      const files = [...new Set(a.files.filter((f) => bSet.has(f) && !isHotFile(f)))].sort();
      if (files.length > 0) pairs.push({ a: a.branch, b: b.branch, files });
    }
  }
  return pairs.sort((x, y) => y.files.length - x.files.length || x.a.localeCompare(y.a));
}

/** Landing order: cleanest forecast first, then least behind. */
export function landingOrder(forecasts: BranchForecast[]): BranchForecast[] {
  return [...forecasts].sort(
    (x, y) => x.score - y.score || x.behind - y.behind || x.branch.localeCompare(y.branch),
  );
}

export function summariseForecasts(forecasts: BranchForecast[]): Record<ForecastRisk, number> {
  const counts: Record<ForecastRisk, number> = { clean: 0, low: 0, medium: 0, high: 0 };
  for (const f of forecasts) counts[f.risk]++;
  return counts;
}

function git(args: string[], cwd: string): string {
  const result = Bun.spawnSync(['git', ...args], { cwd, stdout: 'pipe', stderr: 'pipe' });
  return result.exitCode === 0 ? result.stdout.toString() : '';
}

function gitOk(args: string[], cwd: string): boolean {
  return Bun.spawnSync(['git', ...args], { cwd, stdout: 'pipe', stderr: 'pipe' }).exitCode === 0;
}

function nameOnly(range: string, cwd: string): string[] {
  return git(['diff', '--name-only', range], cwd)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

export function collectForecasts(
  cwd: string,
  base: string,
  onlyBranches: string[],
): { forecasts: BranchForecast[]; pairs: PairOverlap[] } {
  const all = git(['for-each-ref', '--format=%(refname:short)', 'refs/heads/agent/'], cwd)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const branches = onlyBranches.length > 0 ? onlyBranches : all;
  const baseFilesCache = new Map<string, string[]>();
  const forecasts: BranchForecast[] = [];
  const branchFilesList: { branch: string; files: string[] }[] = [];
  for (const branch of branches) {
    if (!gitOk(['rev-parse', '--verify', '--quiet', branch], cwd)) continue;
    if (gitOk(['merge-base', '--is-ancestor', branch, base], cwd)) continue;
    const mergeBase = git(['merge-base', base, branch], cwd).trim();
    if (!mergeBase) continue;
    const counts = git(['rev-list', '--left-right', '--count', `${base}...${branch}`], cwd)
      .trim()
      .split(/\s+/)
      .map(Number);
    const branchFiles = nameOnly(`${mergeBase}..${branch}`, cwd);
    let baseFiles = baseFilesCache.get(mergeBase);
    if (!baseFiles) {
      baseFiles = nameOnly(`${mergeBase}..${base}`, cwd);
      baseFilesCache.set(mergeBase, baseFiles);
    }
    forecasts.push(
      forecastBranch({
        branch,
        ahead: counts[1] ?? 0,
        behind: counts[0] ?? 0,
        branchFiles,
        baseFilesSinceBase: baseFiles,
      }),
    );
    branchFilesList.push({ branch, files: branchFiles });
  }
  return { forecasts: landingOrder(forecasts), pairs: pairwiseOverlap(branchFilesList) };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const strict = args.includes('--strict');
  const baseIdx = args.indexOf('--base');
  const base = baseIdx >= 0 ? (args[baseIdx + 1] ?? 'main') : 'main';
  const limitIdx = args.indexOf('--limit');
  const limit = limitIdx >= 0 ? Number(args[limitIdx + 1]) : 30;
  const onlyBranches = args.flatMap((arg, i) =>
    arg === '--branch' && args[i + 1] ? [args[i + 1] as string] : [],
  );
  const { forecasts, pairs } = collectForecasts(process.cwd(), base, onlyBranches);
  const counts = summariseForecasts(forecasts);
  if (json) {
    console.log(JSON.stringify({ base, counts, forecasts, pairs }, null, 2));
  } else {
    console.log(
      `merge forecast vs ${base}: ${forecasts.length} unmerged agent branches — ` +
        `${counts.clean} clean, ${counts.low} low, ${counts.medium} medium, ${counts.high} high`,
    );
    console.log('landing order (cleanest first):');
    for (const f of forecasts.slice(0, limit)) {
      const overlap =
        f.codeOverlap.length > 0
          ? ` code-overlap: ${f.codeOverlap.slice(0, 4).join(', ')}${f.codeOverlap.length > 4 ? ` +${f.codeOverlap.length - 4}` : ''}`
          : f.hotOverlap.length > 0
            ? ` hot-only: ${f.hotOverlap.length}`
            : '';
      console.log(
        `  ${f.risk.padEnd(6)} ${f.branch} (+${f.ahead}/-${f.behind}, ${f.changedFiles} files)${overlap}`,
      );
    }
    if (forecasts.length > limit) console.log(`  … ${forecasts.length - limit} more (--limit)`);
    const topPairs = pairs.slice(0, 10);
    if (topPairs.length > 0) {
      console.log('branch-vs-branch code overlap (next collisions):');
      for (const pair of topPairs) {
        console.log(
          `  ${pair.a} × ${pair.b}: ${pair.files.slice(0, 3).join(', ')}${pair.files.length > 3 ? ` +${pair.files.length - 3}` : ''}`,
        );
      }
    }
  }
  if (strict && counts.high > 0) process.exit(1);
}
