/**
 * Self-healing CI primitives (.agents/requirements/autonomy.md): fingerprint +
 * classify a failure log, and detect test-weakening in a diff. The
 * healer may draft a fix only for classified, confident failures and
 * must never skip/retry/weaken assertions to get green.
 *
 * Usage: bun .dev/scripts/ci-classify.ts <logfile|-> [--diff <patchfile>]
 */
import { readFileSync } from 'node:fs';
import { classifyFailure } from './classify-failure';
import { findTestWeakening } from './find-test-weakening';

export type FailureClass =
  'product-regression' | 'test-bug' | 'flaky' | 'infra' | 'external' | 'unknown';

export interface FailureVerdict {
  klass: FailureClass;
  confidence: number; // 0..1; auto-draft only at >= 0.7
  fingerprint: string;
  signals: string[];
}

export const RULES: [FailureClass, number, RegExp, string][] = [
  ['infra', 0.9, /oom.?killed|out of memory|no space left|ENOSPC/i, 'resource exhaustion'],
  ['infra', 0.85, /ECONNREFUSED 127\.0\.0\.1|connection refused.*localhost/i, 'local service down'],
  ['external', 0.85, /\b429\b|rate.?limit|ETIMEDOUT|ENOTFOUND|502|503|504/i, 'upstream/network'],
  ['flaky', 0.75, /timed? ?out.*(waiting|expect)|race|intermittent|flaky/i, 'timing/race signal'],
  [
    'test-bug',
    0.7,
    /cannot find (module|fixture)|no such file.*test|snapshot.*obsolete/i,
    'test harness/fixture',
  ],
  [
    'product-regression',
    0.8,
    /expect\(.*\)\.(toBe|toEqual)|assertionerror|typeerror|referenceerror/i,
    'assertion/runtime error',
  ],
];

if (import.meta.main) {
  const argv = process.argv.slice(2);
  const logPath = argv.find((a) => !a.startsWith('--')) ?? '-';
  const log = logPath === '-' ? await Bun.stdin.text() : readFileSync(logPath, 'utf8');
  const verdict = classifyFailure(log);
  console.log(
    `class=${verdict.klass} confidence=${verdict.confidence} fingerprint=${verdict.fingerprint}` +
      (verdict.confidence >= 0.7 ? ' (auto-draft allowed)' : ' (human triage)'),
  );
  for (const s of verdict.signals) console.log(`  signal: ${s}`);
  const diffIdx = argv.indexOf('--diff');
  const diffPath = diffIdx !== -1 ? argv[diffIdx + 1] : undefined;
  if (diffPath) {
    const weakening = findTestWeakening(readFileSync(diffPath, 'utf8'));
    for (const w of weakening) console.log(`  WEAKENING: ${w}`);
    if (weakening.length) process.exit(1);
  }
}
