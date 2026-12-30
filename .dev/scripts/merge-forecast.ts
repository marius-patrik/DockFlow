import { collectForecasts } from './collect-forecasts';
import { summariseForecasts } from './summarise-forecasts';

export type ForecastRisk = 'clean' | 'low' | 'medium' | 'high';

/** Files every slice touches; conflicts there are union-resolvable. */
export const HOT_PATTERNS: RegExp[] = [
  /^packages\/client\/src\/lib\/help\/whats-new\.ts$/,
  /^(\.agents\/PLAN\.md|PLAN\.md)$/,
  /^packages\/client\/src\/i18n\//,
  /^\.agents\/PRD\.md$/,
  /^\.agents\/notes\/requirements\//,
  /^\.agents\/AGENTS\.md$/,
  /^\.agents\/notes\/plans\/autonomy\.md$/,
];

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

export interface PairOverlap {
  a: string;
  b: string;
  /** Shared code files (hot files excluded — everyone touches them). */
  files: string[];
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
