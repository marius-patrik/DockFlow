import path from 'node:path';
import { collectSkips } from './collect-skips';
import { evaluateQuarantine } from './evaluate-quarantine';
import { loadRegistry } from './load-registry';

export interface QuarantineEntry {
  /** Repo-relative test file, e.g. .dev/tests/unit/foo.test.ts */
  file: string;
  /** Substring of the skipped test's name (matches the skip line). */
  test: string;
  owner: string;
  reason: string;
  /** YYYY-MM-DD the quarantine started. */
  added: string;
  /** YYYY-MM-DD it must be fixed or re-justified by (<= added + 30d). */
  expires: string;
}

export interface SkipSite {
  file: string;
  line: number;
  text: string;
}

export const MAX_QUARANTINE_DAYS = 30;

export const SKIP_PATTERN =
  /\b(?:test|it|describe)\.(?:skip|todo)\s*\(|\b(?:xit|xdescribe|xtest)\s*\(/;

export const DAY_MS = 86_400_000;

export interface QuarantineVerdict {
  ok: boolean;
  violations: string[];
  warnings: string[];
  active: number;
}

if (import.meta.main) {
  const root = path.resolve(import.meta.dir, '../..');
  const todayArg = process.argv.indexOf('--today');
  const today =
    (todayArg >= 0 ? process.argv[todayArg + 1] : undefined) ??
    new Date().toISOString().slice(0, 10);
  const verdict = evaluateQuarantine(loadRegistry(root), collectSkips(root), today);
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(verdict, null, 2));
  } else {
    for (const warning of verdict.warnings) console.log(`warn ${warning}`);
    for (const violation of verdict.violations) console.log(`FAIL ${violation}`);
    console.log(
      verdict.ok
        ? `ok flaky quarantine: ${verdict.active} active, 0 violations`
        : `flaky quarantine: ${verdict.violations.length} violation(s)`,
    );
  }
  process.exit(verdict.ok ? 0 : 1);
}
