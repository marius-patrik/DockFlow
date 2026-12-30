import { describe, expect, test } from 'bun:test';
import { auditSourcePinFiles, auditSourcePins } from '../../scripts/source-pin-audit';

describe('source-snippet pin audit (PLAN row 34)', () => {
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

  test('pins through a local read() helper count; behavioural output does not', () => {
    const pinned = [
      "const read = (rel: string) => readFileSync(path.join(root, rel), 'utf8');",
      "const css = read('index.css');",
      "expect(css).toContain('--radius-sm:');",
      "expect(read('panels/Foo.tsx')).toContain('<Input');",
      "expect(css).not.toContain('legacy-var');",
      // Behavioural assertions on real output in a file that also
      // reads source: these are not pins and must not count.
      "const errors = auditDbSources(sources).errors.join('\\n');",
      "expect(errors).toContain('must be UUIDv7');",
      "expect(uuidv7ExpandSql('widgets')).toContain('ADD COLUMN');",
    ].join('\n');
    expect(auditSourcePins('helper.test.ts', pinned)).toEqual({
      path: 'helper.test.ts',
      snippetPins: 3,
      scannerGate: false,
    });
  });

  test('direct behavioural read assertions do not span into later toContain', () => {
    const behavioural = [
      "expect(readFileSync(path.join(dir, 'alpha.txt'), 'utf8')).toBe('alpha\\n');",
      "expect(result.text).toContain('landed');",
      "expect(readFileSync(path.join(dir, 'beta.txt'), 'utf8')).toBe('beta\\n');",
    ].join('\n');
    expect(auditSourcePins('behavioural.test.ts', behavioural).snippetPins).toBe(0);
  });

  test('split-lines bindings assert exact elements, not snippets', () => {
    const parsed = [
      "const lines = readFileSync(path.join(dir, 'log.md'), 'utf8').split('\\n');",
      "expect(lines).toContain('> from branch');",
    ].join('\n');
    expect(auditSourcePins('parsed.test.ts', parsed).snippetPins).toBe(0);
  });

  test('general scanner gates classify separately from snippet pins', () => {
    const scanner = [
      "const files = globSync('packages/client/src/**/*.tsx');",
      "const offenders = files.filter((file) => readFileSync(file, 'utf8').includes('/home/x'));",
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
      { path: 'clean.test.ts', text: 'expect(add(1, 2)).toBe(3);' },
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
