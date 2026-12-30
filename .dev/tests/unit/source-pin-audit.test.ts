import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { auditSourcePinFiles } from '../../scripts/audit-source-pin-files';
import { auditSourcePins } from '../../scripts/audit-source-pins';
import { countAbsenceAssertions } from '../../scripts/count-absence-assertions';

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
      absenceAssertions: 0,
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
      absenceAssertions: 1,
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

  test('method-form, exact-text, derived and search-binding pins count (row 3)', () => {
    const pinned = [
      "const src = readFileSync('packages/client/src/Foo.tsx', 'utf8');",
      "expect(src.includes('const x')).toBe(true);",
      "expect(src.indexOf('a')).toBeLessThan(src.indexOf('b'));",
      "expect(src).toBe('exact');",
      "expect(src.split('\\n')[0]).toBe('// header');",
      "const at = src.indexOf('needle');",
      'expect(at).toBeGreaterThan(-1);',
      'const all = src + src;',
      "expect(all).toContain('const x');",
      'const trimmed = src.trim();',
      "expect(trimmed.startsWith('import')).toBe(true);",
      "const compose = await Bun.file(new URL('docker-compose.yml', root)).text();",
      "expect(compose).toContain('shared_preload_libraries');",
      "const other = await readFile('packages/server/src/bar.ts', 'utf8');",
      'expect(other).toMatch(/export/);',
      "expect(fs.readFileSync('packages/client/src/Baz.tsx', 'utf8')).toContain('<div');",
    ].join('\n');
    expect(auditSourcePins('forms.test.ts', pinned).snippetPins).toBe(10);
  });

  test('parsed structure and output readback do not count (row 3)', () => {
    const behavioural = [
      "const sql = readFileSync('packages/server/src/db/migrations/0001_x.sql', 'utf8');",
      "const statements = sql.replace(/^--.*$/gm, '').split(';').map((s) => s.trim());",
      "expect(statements).toEqual(['CREATE TABLE x']);",
      "const lines = readFileSync('packages/client/src/index.tsx', 'utf8')",
      "  .split('\n')",
      '  .map((line) => line.trim());',
      'expect(lines.indexOf("import \'./index.css\';")).toBeGreaterThanOrEqual(0);',
      "const onDisk = await Bun.file(new URL('stryker.config.json', root)).json();",
      "expect(onDisk).toEqual({ testRunner: 'command' });",
      "expect(readFileSync(path.join(dir, 'slice.test.ts'), 'utf8')).toBe('written');",
      "expect(await readFile(path.join(repo, 'code.ts'), 'utf8')).toBe('my edits');",
      'const text = stringifyYaml({ a: 1 });',
      "expect(text.endsWith('\n')).toBe(true);",
    ].join('\n');
    expect(auditSourcePins('parsed.test.ts', behavioural).snippetPins).toBe(0);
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
      absenceAssertions: 0,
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
    expect(audit.totals).toEqual({
      files: 3,
      filesWithPins: 2,
      snippetPins: 3,
      absenceAssertions: 0,
      scannerGates: 0,
    });
    expect(audit.files.map((file) => file.path)).toEqual(['two.test.ts', 'one.test.ts']);
  });
  test('absence assertions count as code; quoted fixtures and comments are data', () => {
    expect(countAbsenceAssertions("expect(args).not.toContain('-i');")).toBe(1);
    expect(countAbsenceAssertions('expect(out).not.toMatch(/secret/);')).toBe(1);
    expect(countAbsenceAssertions("expect(pub).not.toHaveProperty('secret');")).toBe(1);
    expect(countAbsenceAssertions('const fixture = "expect(css).not.toContain(x)";')).toBe(0);
    expect(countAbsenceAssertions('// expect(css).not.toContain(x)')).toBe(0);
    expect(countAbsenceAssertions('const s = `a $' + '{expect(x).not.toContain(y)} b`;')).toBe(1);
    expect(countAbsenceAssertions("expect(batch).toEqual(['a']);")).toBe(0);
    // Regex literals containing quotes/backticks are data, not string
    // starts: code after them still counts (2026-12-30 blind spot).
    expect(countAbsenceAssertions('const r = /`([^`]+)`/g; expect(x).not.toContain(1);')).toBe(1);
    expect(countAbsenceAssertions("const r = /'/; expect(x).not.toMatch(/y/);")).toBe(1);
    expect(countAbsenceAssertions('const q = a / b; expect(x).not.toContain(1);')).toBe(1);
  });

  test('absence-assertion gate: every unit test asserts exact positive results', () => {
    const dir = path.resolve(import.meta.dir);
    const offenders = readdirSync(dir)
      .filter((name) => name.endsWith('.test.ts'))
      .sort()
      .map((name) => ({
        path: `.dev/tests/unit/${name}`,
        absenceAssertions: countAbsenceAssertions(readFileSync(path.join(dir, name), 'utf8')),
      }))
      .filter((file) => file.absenceAssertions > 0);
    expect(offenders).toEqual([]);
  }, 60_000);

  test('absence-assertion gate covers acceptance tests and smokes too', () => {
    const root = path.resolve(import.meta.dir, '../../..');
    const files = [
      ...readdirSync(path.join(root, '.dev/tests/acceptance'))
        .filter((name) => name.endsWith('.test.ts'))
        .map((name) => `.dev/tests/acceptance/${name}`),
      ...readdirSync(path.join(root, '.dev/scripts'))
        .filter((name) => name.endsWith('-smoke.ts'))
        .map((name) => `.dev/scripts/${name}`),
    ].sort();
    expect(files.length).toBeGreaterThan(0);
    const offenders = files
      .map((file) => ({
        path: file,
        absenceAssertions: countAbsenceAssertions(readFileSync(path.join(root, file), 'utf8')),
      }))
      .filter((file) => file.absenceAssertions > 0);
    expect(offenders).toEqual([]);
  });
});
