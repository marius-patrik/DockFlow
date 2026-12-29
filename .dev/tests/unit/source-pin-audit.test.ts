import { describe, expect, test } from 'bun:test';
import { auditSourcePinFiles, auditSourcePins } from '../../scripts/source-pin-audit';

describe('source-snippet pin audit (PLAN row 32)', () => {
  test('exact snippet pins on source text count; behavioural assertions do not', () => {
    const pinned = [
      "const text = readSourceWithParts('packages/client/src/Foo.tsx');",
      "expect(text).toContain('const x = 1;');",
      'expect(text).toMatch(/export function foo/);',
      "expect(foo(1)).toContain('bar');",
      "expect(result).toEqual(['a']);",
    ].join('\n');
    expect(auditSourcePins('pinned.test.ts', pinned)).toEqual({
      path: 'pinned.test.ts',
      snippetPins: 2,
      scannerGate: false,
    });
  });

  test('general scanner gates classify separately from snippet pins', () => {
    const scanner = [
      "const files = globSync('packages/client/src/**/*.tsx');",
      'const offenders = files.filter((file) => readFileSync(file, \'utf8\').includes(\'/home/x\'));',
      'expect(offenders).toEqual([]);',
    ].join('\n');
    expect(auditSourcePins('scanner.test.ts', scanner)).toEqual({
      path: 'scanner.test.ts',
      snippetPins: 0,
      scannerGate: true,
    });
  });

  test('file audit totals and worst-first order', () => {
    const audit = auditSourcePinFiles([
      { path: 'clean.test.ts', text: "expect(add(1, 2)).toBe(3);" },
      {
        path: 'one.test.ts',
        text: "const s = readFileSync('a.ts', 'utf8');\nexpect(s).toContain('x');",
      },
      {
        path: 'two.test.ts',
        text: "const s = readFileSync('b.ts', 'utf8');\nexpect(s).toContain('x');\nexpect(s).toContain('y');",
      },
    ]);
    expect(audit.totals).toEqual({ files: 3, filesWithPins: 2, snippetPins: 3, scannerGates: 0 });
    expect(audit.files.map((file) => file.path)).toEqual(['two.test.ts', 'one.test.ts']);
  });
});
