import { forecastBranch } from './forecast-branch';
import { landingOrder } from './landing-order';
import type { BranchForecast, PairOverlap } from './merge-forecast';
import { git } from './merge-forecast-git';
import { pairwiseOverlap } from './pairwise-overlap';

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
