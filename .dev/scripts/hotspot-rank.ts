/**
 * Hotspot rank (.agents/notes/plans/autonomy.md, Debt): deterministic,
 * no-dependency ranking for the "1 in 5 slots on hotspot runbooks"
 * rule — churn × complexity × coverage gap, so debt work goes where
 * change is frequent, code is branchy, and tests are absent.
 *
 *   bun .dev/scripts/hotspot-rank.ts [--days 30] [--limit 20] [--json]
 *
 * Churn: commits touching the file + added/deleted lines from
 * `git log --numstat` over the window. Complexity: branch-token
 * density + size (a transparent proxy, not a parser). Coverage gap:
 * 1 when no unit test references the module, 0.35 when one does —
 * a proximity signal, not line coverage.
 * Vendor/generated/test files are excluded; scores are relative
 * within one run, never compared across runs.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

export interface Churn {
  commits: number;
  changedLines: number;
}

export interface HotspotInput {
  path: string;
  lines: number;
  branches: number;
  churn: Churn;
  testReferenced: boolean;
}

export interface Hotspot extends HotspotInput {
  score: number;
  churnScore: number;
  complexityScore: number;
  coverageGap: number;
}

const EXCLUDED =
  /(^|\/)(vendor|generated|node_modules|hairline|react-bits)\/|\.test\.|\.spec\.|-smoke\.ts$|\.d\.ts$/;

export function isRankable(filePath: string): boolean {
  return /\.(ts|tsx)$/.test(filePath) && !EXCLUDED.test(filePath);
}

/** Parse `git log --numstat --format=commit` output into per-file churn. */
export function parseNumstat(text: string): Map<string, Churn> {
  const churn = new Map<string, Churn>();
  const seenThisCommit = new Set<string>();
  for (const line of text.split('\n')) {
    if (line === 'commit') {
      seenThisCommit.clear();
      continue;
    }
    const match = line.match(/^(\d+|-)\t(\d+|-)\t(.+)$/);
    if (!match) continue;
    const [, added, deleted, rawPath] = match;
    // Renames arrive as `old => new` or `dir/{old => new}/file`.
    const filePath = rawPath!
      .replace(/\{[^{}]* => ([^{}]*)\}/, '$1')
      .replace(/^.* => /, '')
      .replace(/\/{2,}/g, '/');
    const entry = churn.get(filePath) ?? { commits: 0, changedLines: 0 };
    if (!seenThisCommit.has(filePath)) {
      entry.commits++;
      seenThisCommit.add(filePath);
    }
    entry.changedLines +=
      (added === '-' ? 0 : Number(added)) + (deleted === '-' ? 0 : Number(deleted));
    churn.set(filePath, entry);
  }
  return churn;
}

const BRANCH_TOKENS = /\b(if|else if|for|while|case|catch)\b|&&|\|\||\?\?|\?\.|\?[^?.:]/g;

/** Branch-token count; strings/comments are not stripped (proxy). */
export function countBranches(text: string): number {
  return text.match(BRANCH_TOKENS)?.length ?? 0;
}

export function scoreHotspots(inputs: HotspotInput[]): Hotspot[] {
  return inputs
    .map((input) => {
      const churnScore = Math.log1p(input.churn.commits) * 2 + Math.log1p(input.churn.changedLines);
      const density = input.lines > 0 ? input.branches / input.lines : 0;
      const complexityScore = Math.log1p(input.lines) * (0.5 + density * 4);
      const coverageGap = input.testReferenced ? 0.35 : 1;
      return {
        ...input,
        churnScore,
        complexityScore,
        coverageGap,
        score: churnScore * complexityScore * coverageGap,
      };
    })
    .filter((hotspot) => hotspot.score > 0)
    .sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
}

export function formatHotspots(hotspots: Hotspot[], days: number): string {
  const rows = hotspots.map(
    (h, i) =>
      `${String(i + 1).padStart(3)} ${h.score.toFixed(1).padStart(7)}  ` +
      `${h.churn.commits} commits, ${h.churn.changedLines} lines changed, ` +
      `${h.lines} lines, ${h.branches} branches, ` +
      `${h.testReferenced ? 'test-referenced' : 'NO test reference'}  ${h.path}`,
  );
  return [`hotspots (last ${days} days, churn x complexity x coverage gap):`, ...rows].join('\n');
}

function git(args: string[]): string {
  const proc = Bun.spawnSync(['git', ...args], { stdout: 'pipe', stderr: 'pipe' });
  if (proc.exitCode !== 0) {
    throw new Error(`git ${args[0]} failed: ${proc.stderr.toString().trim()}`);
  }
  return proc.stdout.toString();
}

export function collectHotspots(days: number, limit: number): Hotspot[] {
  const churn = parseNumstat(
    git([
      'log',
      `--since=${days}.days.ago`,
      '--numstat',
      '--pretty=format:commit',
      '--',
      'packages',
      '.dev/scripts',
    ]),
  );
  const tracked = git(['ls-files', 'packages', '.dev/scripts']).split('\n').filter(Boolean);
  // One pass over unit tests: collect every imported module basename
  // (plus full packages/client/src/.dev/scripts-relative refs) into a lookup set.
  const testRefs = new Set<string>();
  for (const file of git(['ls-files', '.dev/tests/unit']).split('\n')) {
    if (!file.endsWith('.ts')) continue;
    let text: string;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    for (const match of text.matchAll(/from\s+['"]([^'"]+)['"]/g)) {
      const ref = match[1]!.replace(/^(?:\.\.\/)+/, '').replace(/^@\//, 'packages/client/src/');
      testRefs.add(ref);
      testRefs.add(path.posix.basename(ref));
    }
  }
  const inputs: HotspotInput[] = [];
  for (const filePath of tracked) {
    if (!isRankable(filePath)) continue;
    const fileChurn = churn.get(filePath);
    if (!fileChurn) continue;
    let text: string;
    try {
      text = readFileSync(filePath, 'utf8');
    } catch {
      continue;
    }
    const moduleRef = filePath.replace(/\.(ts|tsx)$/, '');
    const base = path.posix.basename(moduleRef);
    inputs.push({
      path: filePath,
      lines: text.split('\n').length,
      branches: countBranches(text),
      churn: fileChurn,
      testReferenced: testRefs.has(moduleRef) || testRefs.has(base),
    });
  }
  return scoreHotspots(inputs).slice(0, limit);
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const value = (flag: string, fallback: number) => {
    const index = args.indexOf(flag);
    const parsed = index >= 0 ? Number(args[index + 1]) : Number.NaN;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
  };
  const days = value('--days', 30);
  const hotspots = collectHotspots(days, value('--limit', 20));
  console.log(
    args.includes('--json') ? JSON.stringify(hotspots, null, 2) : formatHotspots(hotspots, days),
  );
}
