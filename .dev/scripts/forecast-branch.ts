import { isHotFile } from './is-hot-file';
import type { BranchForecast, ForecastRisk } from './merge-forecast';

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
