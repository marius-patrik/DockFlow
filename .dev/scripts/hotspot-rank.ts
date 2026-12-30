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
