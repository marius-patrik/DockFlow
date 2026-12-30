/**
 * Self-healing CI primitives (.agents/notes/plans/autonomy.md): fingerprint +
 * classify a failure log, and detect test-weakening in a diff. The
 * healer may draft a fix only for classified, confident failures and
 * must never skip/retry/weaken assertions to get green.
 *
 * Usage: bun .dev/scripts/ci-classify.ts <logfile|-> [--diff <patchfile>]
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { stripStringsAndComments } from './strip-strings-and-comments';

export type FailureClass =
  'product-regression' | 'test-bug' | 'flaky' | 'infra' | 'external' | 'unknown';

export interface FailureVerdict {
  klass: FailureClass;
  confidence: number; // 0..1; auto-draft only at >= 0.7
  fingerprint: string;
  signals: string[];
}

/** Normalise volatile bits so the same failure dedupes across runs. */
export function fingerprint(log: string): string {
  const normalised = log
    .replace(/\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})?/g, '<ts>')
    .replace(/\b[0-9a-f]{8}-[0-9a-f-]{27,}\b/gi, '<uuid>')
    .replace(/0x[0-9a-f]+/gi, '<addr>')
    .replace(/:\d{2,5}\b/g, ':<port>')
    .replace(/\b\d+(\.\d+)?(ms|s)\b/g, '<dur>')
    .replace(/\/tmp\/[^\s'"]+/g, '<tmp>')
    .split('\n')
    .filter((l) => /error|fail|exception|assert|timeout|refused|oom|killed/i.test(l))
    .slice(0, 40)
    .join('\n');
  return createHash('sha256').update(normalised).digest('hex').slice(0, 16);
}

const RULES: [FailureClass, number, RegExp, string][] = [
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

export function classifyFailure(log: string): FailureVerdict {
  const signals: string[] = [];
  let best: FailureVerdict = {
    klass: 'unknown',
    confidence: 0.3,
    fingerprint: fingerprint(log),
    signals,
  };
  for (const [klass, confidence, re, signal] of RULES) {
    if (re.test(log)) {
      signals.push(signal);
      if (confidence > best.confidence) best = { ...best, klass, confidence };
    }
  }
  return best;
}

/**
 * Added lines that weaken tests to reach green — always rejected.
 * Wired into preflight over the slice diff's test/smoke files.
 * Rules are structural, no thresholds: a skipped/todo test (the legal
 * path is a flaky-quarantine registry entry, which preflight passes
 * as allowSkip), a retry count, or a tautological assertion. String
 * literals and comments are stripped first, so fixtures mentioning
 * these patterns are not findings. Timeout values are judgement, not
 * a gate: no arbitrary digit-count threshold.
 */
export function findTestWeakening(diff: string, opts: { allowSkip?: boolean } = {}): string[] {
  const findings: string[] = [];
  for (const line of diff.split('\n')) {
    if (!line.startsWith('+') || line.startsWith('+++')) continue;
    const added = stripStringsAndComments(line.slice(1));
    if (
      !opts.allowSkip &&
      /\b(?:test|it|describe)\.(?:skip|todo)\s*\(|\b(?:xit|xdescribe|xtest)\s*\(/.test(added)
    )
      findings.push(`skip added: ${line.slice(1).trim().slice(0, 100)}`);
    if (/\b(?:retry|retries)\s*[:=]\s*[1-9]/.test(added))
      findings.push(`retry added: ${line.slice(1).trim().slice(0, 100)}`);
    if (/expect\(\s*(true|1)\s*\)\s*\.\s*toBe\(\s*\1\s*\)/.test(added))
      findings.push(`tautological assertion: ${line.slice(1).trim().slice(0, 100)}`);
  }
  return findings;
}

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
