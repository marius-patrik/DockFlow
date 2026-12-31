import { describe, expect, test } from 'bun:test';
import {
  assertionDiff,
  buildTestCommand,
  buildTestOutputLines,
  countByStatus,
  coverageSummary,
  filterTestTree,
  gutterDecoration,
  gutterMarkersForFile,
  inlineResultText,
  isTestFilePath,
  normalizeTestingPrefs,
  parseTestDeclarations,
  rollupStatus,
  shouldContinuousRun,
  sortTestTree,
} from '@dockflow/plugin-code/functions/vscode-testing';

const MATCHES = [
  { path: '.dev/tests/unit/a.test.ts', line: 3, preview: "describe('alpha', () => {" },
  { path: '.dev/tests/unit/a.test.ts', line: 4, preview: "  test('adds', () => {});" },
  { path: '.dev/tests/unit/a.test.ts', line: 5, preview: "  it.skip('later', () => {});" },
  { path: '.dev/tests/unit/a.test.ts', line: 8, preview: "describe('beta', () => {" },
  { path: '.dev/tests/unit/a.test.ts', line: 9, preview: '  test("works", () => {});' },
  { path: 'packages/client/src/lib/x.ts', line: 1, preview: "test('not a test file', () => {});" },
  { path: '.dev/tests/unit/b.spec.tsx', line: 2, preview: "test('renders', () => {});" },
  { path: '.dev/tests/unit/b.spec.tsx', line: null, preview: 'b.spec.tsx' },
];

describe('vscode testing discovery', () => {
  test('isTestFilePath', () => {
    expect(isTestFilePath('.dev/tests/unit/a.test.ts')).toBe(true);
    expect(isTestFilePath('packages/client/src/__tests__/a.tsx')).toBe(true);
    expect(isTestFilePath('pkg/foo_test.go')).toBe(true);
    expect(isTestFilePath('packages/client/src/lib/latest.ts')).toBe(false);
    expect(isTestFilePath('packages/client/src/lib/contest.ts')).toBe(false);
  });

  test('tree: file > suite > test, skipped honoured, non-test files dropped', () => {
    const tree = parseTestDeclarations(MATCHES);
    expect(tree.map((n) => n.label)).toEqual(['a.test.ts', 'b.spec.tsx']);
    const a = tree[0]!;
    expect(a.children.map((n) => n.label)).toEqual(['alpha', 'beta']);
    expect(a.children[0]!.children.map((n) => [n.label, n.status])).toEqual([
      ['adds', 'unknown'],
      ['later', 'skipped'],
    ]);
    expect(countByStatus(tree)).toMatchObject({ unknown: 3, skipped: 1 });
    expect(rollupStatus(a)).toBe('unknown');
  });

  test('filter: @skipped keeps ancestors, text matches label/path', () => {
    const tree = parseTestDeclarations(MATCHES);
    const skipped = filterTestTree(tree, '@skipped');
    expect(skipped).toHaveLength(1);
    expect(skipped[0]!.children[0]!.children.map((n) => n.label)).toEqual(['later']);
    expect(filterTestTree(tree, 'renders')[0]!.label).toBe('b.spec.tsx');
    expect(filterTestTree(tree, '')).toHaveLength(2);
    expect(filterTestTree(tree, '@failed')).toHaveLength(0);
  });

  test('sort by status puts failed first', () => {
    const tree = parseTestDeclarations(MATCHES);
    tree[1]!.children[0]!.status = 'failed';
    expect(sortTestTree(tree, 'status')[0]!.label).toBe('b.spec.tsx');
    expect(sortTestTree(tree, 'path')[0]!.label).toBe('a.test.ts');
  });
});

describe('vscode testing commands', () => {
  test('run/debug/profile per runner, quoted names', () => {
    expect(
      buildTestCommand({ runner: 'bun', mode: 'run', path: '.dev/tests/unit/a.test.ts' }),
    ).toBe('bun test ./.dev/tests/unit/a.test.ts');
    expect(
      buildTestCommand({ runner: 'bun', mode: 'debug', path: 'a.test.ts', name: "it's fine" }),
    ).toBe("bun test --inspect-brk a.test.ts --test-name-pattern 'it'\\''s fine'");
    expect(buildTestCommand({ runner: 'vitest', mode: 'profile', name: 'adds' })).toBe(
      'bunx vitest run --coverage -t adds',
    );
    expect(
      buildTestCommand({ runner: 'node', mode: 'run', extraArgs: '--test-reporter=spec' }),
    ).toBe('node --test --test-reporter=spec');
  });
});

describe('vscode testing models', () => {
  test('coverage summary bands', () => {
    expect(coverageSummary({ lines: { covered: 9, total: 10 } })).toMatchObject({
      percent: 90,
      band: 'high',
    });
    expect(coverageSummary({})).toMatchObject({ percent: 0, band: 'none' });
    expect(coverageSummary({ lines: { covered: 1, total: 4 } }).band).toBe('low');
  });

  test('assertion diff', () => {
    expect(assertionDiff('a\nb\nc', 'a\nx\nc')).toEqual([
      { kind: 'same', text: 'a' },
      { kind: 'expected', text: 'b' },
      { kind: 'actual', text: 'x' },
      { kind: 'same', text: 'c' },
    ]);
  });

  test('gutter + continuous-run decision', () => {
    expect(gutterDecoration('failed').icon).toBe('failed');
    expect(gutterDecoration('unknown').icon).toBe('run');
    const base = {
      enabled: true,
      changedPath: 'a.test.ts',
      now: 5000,
      lastRunAt: 0,
      debounceMs: 1000,
    };
    expect(shouldContinuousRun(base)).toBe(true);
    expect(shouldContinuousRun({ ...base, enabled: false })).toBe(false);
    expect(shouldContinuousRun({ ...base, changedPath: 'packages/client/src/x.ts' })).toBe(false);
    expect(shouldContinuousRun({ ...base, now: 500 })).toBe(false);
  });

  test('gutter markers: one per line, worst status wins, sorted', () => {
    const tree = parseTestDeclarations(MATCHES);
    const markers = gutterMarkersForFile(tree, '.dev/tests/unit/a.test.ts');
    expect(markers.map((m) => [m.line, m.label, m.icon])).toEqual([
      [3, 'alpha', 'run'],
      [4, 'adds', 'run'],
      [5, 'later', 'skipped'],
      [8, 'beta', 'run'],
      [9, 'works', 'run'],
    ]);
    tree[0]!.children[0]!.children[0]!.status = 'failed';
    tree[0]!.children[0]!.children[0]!.message = 'expected 1 to be 2\n at a.test.ts:4';
    tree[0]!.children[0]!.children[0]!.durationMs = 12;
    const after = gutterMarkersForFile(tree, '.dev/tests/unit/a.test.ts');
    expect(after[0]).toMatchObject({ label: 'alpha', status: 'failed', icon: 'failed' });
    expect(after[1]!.inlineText).toBe('failed \u00b7 expected 1 to be 2 \u00b7 12ms');
    expect(gutterMarkersForFile(tree, 'nope.test.ts')).toEqual([]);
  });

  test('inline result + output panel lines carry command and summary', () => {
    const tree = parseTestDeclarations(MATCHES);
    const testNode = tree[1]!.children[0]!;
    expect(inlineResultText(testNode)).toBe('');
    testNode.status = 'passed';
    testNode.durationMs = 3;
    expect(inlineResultText(testNode)).toBe('passed \u00b7 3ms');
    expect(inlineResultText(testNode, false)).toBe('passed');
    const lines = buildTestOutputLines(tree, 'bun test ./.dev/tests/unit/b.spec.tsx');
    expect(lines[0]).toEqual({
      id: 'command',
      level: 'command',
      text: '$ bun test ./.dev/tests/unit/b.spec.tsx',
    });
    expect(lines.some((l) => l.level === 'passed' && l.text.includes('renders'))).toBe(true);
    expect(lines.some((l) => l.level === 'skipped' && l.text.includes('later'))).toBe(true);
    expect(lines.at(-1)!.text).toContain('passed 1');
    expect(buildTestOutputLines(tree)[0]!.level).not.toBe('command');
  });

  test('prefs normalisation clamps and drops junk', () => {
    const prefs = normalizeTestingPrefs({
      runner: 'nope',
      debounceMs: 999_999,
      indentPx: 1,
      extraArgs: 42,
      sortBy: 'status',
    });
    expect(prefs).toMatchObject({
      runner: 'bun',
      debounceMs: 10_000,
      indentPx: 8,
      extraArgs: '',
      sortBy: 'status',
    });
    expect(normalizeTestingPrefs(null).runner).toBe('bun');
    expect(normalizeTestingPrefs(null)).toMatchObject({
      showInlineResults: true,
      showOutputPanel: true,
    });
    expect(
      normalizeTestingPrefs({ showInlineResults: false, showOutputPanel: false }),
    ).toMatchObject({ showInlineResults: false, showOutputPanel: false });
  });
});
