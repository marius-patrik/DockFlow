import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

// Verify surfaces every ^FAIL line, so an unconditional
// `FAIL diagnostic ...` in e2e made green runs look red (row 49).
// Diagnostics must be buffered / failure-gated, never printed outright.
describe('e2e diagnostic noise', () => {
  const source = readFileSync(path.join(import.meta.dir, '../../scripts/e2e-flow.ts'), 'utf8');

  test('auth diagnostics are buffered and flushed only on sign-in failure', () => {
    const offenders: string[] = [];
    if (!source.includes('const authDiagnostics: string[]')) offenders.push('buffer');
    if (
      !source.includes(
        'if (!signedIn) for (const line of authDiagnostics) console.log(`FAIL diagnostic ${line}`);',
      )
    )
      offenders.push('failure-gated flush');
    expect(offenders).toEqual([]);
    expect(
      source.match(/FAIL diagnostic (sign-in-buttons|auth-filled|auth-after-submit)/g) ?? [],
    ).toEqual([]);
  });

  test('every remaining FAIL diagnostic print sits in a failure branch', () => {
    const lines = source.split('\n');
    lines.forEach((line, index) => {
      if (!line.includes('console.log(`FAIL diagnostic')) return;
      const context = lines.slice(Math.max(0, index - 20), index + 1).join('\n');
      expect(context).toMatch(/if \(!signedIn\)|if \(!opened\)/);
    });
  });
});
