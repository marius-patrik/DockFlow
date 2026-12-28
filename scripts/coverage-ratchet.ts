/**
 * Coverage ratchet (docs/plans/autonomy.md phase 2 item 7): unit-test
 * coverage is a floor that may only rise, never a target to chase.
 * Runs `bun test tests/unit --coverage` (no new dependency), parses the
 * lcov report, and compares weighted line/function coverage against
 * coverage-baseline.yaml. A drop beyond the slack fails verify; a rise
 * beyond the slack warns to raise the baseline (`--write-baseline`,
 * tier 3 like every baseline). Scope is honest: only files the unit
 * tests actually import appear in lcov, so this guards tested code
 * against regression — it does not claim whole-repo coverage.
 *
 * Usage: bun scripts/coverage-ratchet.ts [--write-baseline]
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseYaml } from '../src/lib/parse-yaml';
import { stringifyYaml } from '../src/lib/stringify-yaml';

const root = path.resolve(import.meta.dir, '..');
const baselinePath = path.join(root, 'coverage-baseline.yaml');
/** Percentage points of movement tolerated before fail/warn. */
export const COVERAGE_SLACK_PP = 0.25;

export interface CoverageTotals {
  files: number;
  linesFound: number;
  linesHit: number;
  functionsFound: number;
  functionsHit: number;
}

export interface CoverageFloors {
  linesPct: number;
  functionsPct: number;
}

/** Sum lcov records, excluding the test files themselves. */
export function parseLcov(text: string): CoverageTotals {
  const totals: CoverageTotals = {
    files: 0,
    linesFound: 0,
    linesHit: 0,
    functionsFound: 0,
    functionsHit: 0,
  };
  let include = false;
  for (const line of text.split('\n')) {
    if (line.startsWith('SF:')) {
      const file = line.slice(3).trim();
      include = !file.startsWith('tests/') && !file.includes('/tests/');
      if (include) totals.files += 1;
    } else if (!include) {
    } else if (line.startsWith('LF:')) {
      totals.linesFound += Number(line.slice(3)) || 0;
    } else if (line.startsWith('LH:')) {
      totals.linesHit += Number(line.slice(3)) || 0;
    } else if (line.startsWith('FNF:')) {
      totals.functionsFound += Number(line.slice(4)) || 0;
    } else if (line.startsWith('FNH:')) {
      totals.functionsHit += Number(line.slice(4)) || 0;
    }
  }
  return totals;
}

export function coverageFloors(totals: CoverageTotals): CoverageFloors {
  const pct = (hit: number, found: number) =>
    found === 0 ? 100 : Math.floor((hit / found) * 10_000) / 100;
  return {
    linesPct: pct(totals.linesHit, totals.linesFound),
    functionsPct: pct(totals.functionsHit, totals.functionsFound),
  };
}

export function compareCoverage(
  current: CoverageFloors,
  baseline: CoverageFloors,
  slackPp: number = COVERAGE_SLACK_PP,
): { failures: string[]; warnings: string[] } {
  const failures: string[] = [];
  const warnings: string[] = [];
  for (const key of ['linesPct', 'functionsPct'] as const) {
    const delta = current[key] - baseline[key];
    if (delta < -slackPp) {
      failures.push(
        `coverage ${key}: ${current[key].toFixed(2)}% < floor ${baseline[key].toFixed(2)}% (slack ${slackPp}pp)`,
      );
    } else if (delta > slackPp) {
      warnings.push(
        `coverage ${key}: ${current[key].toFixed(2)}% > floor ${baseline[key].toFixed(2)}% — raise baseline`,
      );
    }
  }
  return { failures, warnings };
}

if (import.meta.main) {
  // Scratch under the repo, not os.tmpdir(): the VM /tmp is a small
  // tmpfs and lcov for this repo overflows it (ENOSPC, observed).
  const dir = mkdtempSync(path.join(root, '.coverage-'));
  let result = 1;
  try {
    const proc = Bun.spawn(
      [
        'bun',
        'test',
        'tests/unit',
        '--coverage',
        '--coverage-reporter=text',
        '--coverage-reporter=lcov',
        `--coverage-dir=${dir}`,
      ],
      { cwd: root, stdout: 'pipe', stderr: 'pipe' },
    );
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    let lcov: string;
    try {
      lcov = readFileSync(path.join(dir, 'lcov.info'), 'utf8');
    } catch {
      console.log('FAIL coverage: bun test produced no lcov report');
      console.log((stdout + stderr).slice(-2000));
      throw new Error('no lcov report');
    }
    const totals = parseLcov(lcov);
    const current = coverageFloors(totals);
    console.log(
      `coverage: ${totals.files} files, lines ${current.linesPct.toFixed(2)}% ` +
        `(${totals.linesHit}/${totals.linesFound}), functions ` +
        `${current.functionsPct.toFixed(2)}% (${totals.functionsHit}/${totals.functionsFound})`,
    );
    if (process.argv.includes('--write-baseline')) {
      writeFileSync(baselinePath, stringifyYaml(current));
      console.log(`coverage baseline written: ${JSON.stringify(current)}`);
      result = 0;
    } else {
      const baseline = parseYaml<CoverageFloors>(readFileSync(baselinePath, 'utf8'));
      const { failures, warnings } = compareCoverage(current, baseline);
      for (const w of warnings) console.log(`warn ${w}`);
      for (const f of failures) console.log(`FAIL ${f}`);
      if (exitCode !== 0) {
        console.log('FAIL coverage: unit tests failed under coverage run (see unit step)');
      }
      if (failures.length === 0 && exitCode === 0) console.log('ok coverage ratchet');
      result = failures.length > 0 || exitCode !== 0 ? 1 : 0;
    }
  } catch {
    result = 1;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  process.exit(result);
}
