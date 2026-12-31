import { stripStringsAndComments } from './strip-strings-and-comments';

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
