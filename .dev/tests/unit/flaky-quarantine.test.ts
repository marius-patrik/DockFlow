import { describe, expect, test } from 'bun:test';
import { evaluateQuarantine } from '../../scripts/evaluate-quarantine';
import { findSkips } from '../../scripts/find-skips';
import type { QuarantineEntry } from '../../scripts/flaky-quarantine';

// Assembled so this file does not itself trip the quarantine gate.
const skipLine = `test.${'skip'}('flaky thing', () => {});`;
const skips = findSkips('.dev/tests/unit/foo.test.ts', `test('ok', () => {});\n${skipLine}\n`);
const entry: QuarantineEntry = {
  file: '.dev/tests/unit/foo.test.ts',
  test: 'flaky thing',
  owner: 'maintainer',
  reason: 'intermittent under parallel load, investigating',
  added: '2026-12-27',
  expires: '2027-01-10',
};

describe('flaky quarantine', () => {
  test('finds skip/todo/xit sites only', () => {
    expect(skips).toHaveLength(1);
    expect(skips[0]?.line).toBe(2);
    expect(
      findSkips(
        '.dev/tests/unit/a.test.ts',
        `it.${'todo'}('later');\nx${'describe'}('x', () => {});`,
      ),
    ).toHaveLength(2);
    expect(findSkips('.dev/tests/unit/a.test.ts', 'const skipped = 1; // skip')).toHaveLength(0);
  });

  test('skip inside a fixture string or comment is not a skip site', () => {
    const fixture = `{ preview: "  it.${'skip'}('later', () => {});" },`;
    expect(findSkips('.dev/tests/unit/a.test.ts', fixture)).toHaveLength(0);
    expect(findSkips('.dev/tests/unit/a.test.ts', `// it.${'skip'}('later')`)).toHaveLength(0);
    // The real thing on the next line is still found.
    expect(findSkips('.dev/tests/unit/a.test.ts', `${fixture}\n${skipLine}`)).toHaveLength(1);
  });

  test('empty registry and no skips passes', () => {
    const verdict = evaluateQuarantine([], [], '2026-12-27');
    expect(verdict.ok).toBe(true);
    expect(verdict.active).toBe(0);
  });

  test('registered in-date quarantine passes with trend warning', () => {
    const verdict = evaluateQuarantine([entry], skips, '2026-12-28');
    expect(verdict.ok).toBe(true);
    expect(verdict.warnings.some((w) => w.includes('trend to zero'))).toBe(true);
  });

  test('unregistered skip fails', () => {
    const verdict = evaluateQuarantine([], skips, '2026-12-28');
    expect(verdict.ok).toBe(false);
    expect(verdict.violations[0]).toContain('unregistered skip');
  });

  test('expired quarantine fails naming the owner', () => {
    const verdict = evaluateQuarantine([entry], skips, '2027-01-11');
    expect(verdict.ok).toBe(false);
    expect(verdict.violations.some((v) => v.includes('expired') && v.includes('maintainer'))).toBe(
      true,
    );
  });

  test('quarantine longer than 30 days fails', () => {
    const verdict = evaluateQuarantine([{ ...entry, expires: '2027-03-01' }], skips, '2026-12-28');
    expect(verdict.violations.some((v) => v.includes('longer than 30 days'))).toBe(true);
  });

  test('stale entry with no matching skip fails', () => {
    const verdict = evaluateQuarantine([entry], [], '2026-12-28');
    expect(verdict.violations.some((v) => v.includes('stale'))).toBe(true);
  });

  test('missing owner/reason and duplicates fail', () => {
    const verdict = evaluateQuarantine(
      [{ ...entry, owner: ' ', reason: '' }, entry],
      skips,
      '2026-12-28',
    );
    expect(verdict.violations.some((v) => v.includes('missing owner'))).toBe(true);
    expect(verdict.violations.some((v) => v.includes('missing reason'))).toBe(true);
    expect(verdict.violations.some((v) => v.includes('duplicate'))).toBe(true);
  });

  test('expiry within a week warns', () => {
    const verdict = evaluateQuarantine([entry], skips, '2027-01-05');
    expect(verdict.ok).toBe(true);
    expect(verdict.warnings.some((w) => w.includes('expires 2027-01-10'))).toBe(true);
  });
});
