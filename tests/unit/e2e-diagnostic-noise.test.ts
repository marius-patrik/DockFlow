import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

// Verify surfaces FAIL lines from e2e output; diagnostics printed
// unconditionally on the success path read as failures. FAIL diagnostic
// lines must only exist on actual failure paths.
describe('e2e diagnostic noise', () => {
  test('FAIL diagnostic only inside the panel-open failure branch', () => {
    const source = readFileSync('scripts/e2e-flow.ts', 'utf8');
    const failLines = source.split('\n').filter((line) => line.includes('FAIL diagnostic'));
    expect(failLines.length).toBe(3);
    const failureBranch = source.indexOf('if (!opened)');
    expect(failureBranch).toBeGreaterThan(-1);
    for (const line of failLines) expect(source.indexOf(line)).toBeGreaterThan(failureBranch);
import path from 'node:path';
// Verify surfaces every ^FAIL line, so an unconditional
// `FAIL diagnostic ...` in e2e made green runs look red (row 49).
// Diagnostics must be buffered / failure-gated, never printed outright.
  const source = readFileSync(path.join(import.meta.dir, '../../scripts/e2e-flow.ts'), 'utf8');
  test('auth diagnostics are buffered and flushed only on sign-in failure', () => {
    expect(source).toContain('const authDiagnostics: string[]');
    expect(source).toContain(
      'if (!signedIn) for (const line of authDiagnostics) console.log(`FAIL diagnostic ${line}`);',
    );
    expect(source).not.toContain('FAIL diagnostic sign-in-buttons');
    expect(source).not.toContain('FAIL diagnostic auth-filled');
    expect(source).not.toContain('FAIL diagnostic auth-after-submit');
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
