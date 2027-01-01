import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { tsStructure } from '../../scripts/ts-structure';

// Verify surfaces every ^FAIL line, so an unconditional
// `FAIL diagnostic ...` in e2e made green runs look red (row 49).
// Diagnostics must be buffered / failure-gated, never printed outright.
describe('e2e diagnostic noise', () => {
  const source = readFileSync(path.join(import.meta.dir, '../../scripts/e2e-flow.ts'), 'utf8');

  test('auth diagnostics are buffered and flushed only on sign-in failure', () => {
    const flow = tsStructure(source);
    expect(flow.identifiers).toContain('authDiagnostics');
    expect(flow.templates).toContain('FAIL diagnostic $' + '{}');
    // Parsed flush statement: guard, iterated buffer, printed line.
    const flush = source
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line.includes('for (const line of authDiagnostics)'));
    expect(flush).toBe(
      `if (!signedIn) for (const line of authDiagnostics) console.log(\`FAIL diagnostic \${line}\`);`,
    );
    expect(
      flow.templates.filter((template) =>
        /FAIL diagnostic (sign-in-buttons|auth-filled|auth-after-submit)/.test(template),
      ),
    ).toEqual([]);
  });

  test('every remaining FAIL diagnostic print sits in a failure branch', () => {
    // Parsed print sites: each FAIL diagnostic print's nearest
    // preceding failure guard within its block.
    const lines = source.split('\n');
    const guards = lines.flatMap((line, index) => {
      if (!line.includes('console.log(`FAIL diagnostic')) return [];
      const context = lines.slice(Math.max(0, index - 20), index + 1).join('\n');
      const guard = [...context.matchAll(/if \(!(\w+)\)/g)].at(-1)?.[1];
      return guard ? [guard] : [];
    });
    expect([...new Set(guards)].sort()).toEqual(['opened', 'panelOpened', 'signedIn']);
    expect(guards).toHaveLength(5);
  });
});
