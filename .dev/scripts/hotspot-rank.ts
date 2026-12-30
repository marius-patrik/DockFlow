/**
 * Hotspot rank (.agents/plans/autonomy.md, Debt): deterministic,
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
import { collectHotspots } from './collect-hotspots';
import { formatHotspots } from './format-hotspots';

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

export const EXCLUDED =
  /(^|\/)(vendor|generated|node_modules|hairline|react-bits)\/|\.test\.|\.spec\.|-smoke\.ts$|\.d\.ts$/;

export const BRANCH_TOKENS = /\b(if|else if|for|while|case|catch)\b|&&|\|\||\?\?|\?\.|\?[^?.:]/g;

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
