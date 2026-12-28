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
  });
});
