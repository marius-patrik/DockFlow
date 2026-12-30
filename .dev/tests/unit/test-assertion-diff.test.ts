import { describe, expect, test } from 'bun:test';
import {
  buildTestMessageDiff,
  diffHunks,
  diffLines,
  inlineLineDiff,
  pairedLineDiffs,
  parseAssertionMessage,
  renderUnifiedDiff,
  validateTestMessageDiff,
} from '../../../packages/client/src/lib/test-assertion-diff';

describe('test assertion diff (VS Code §13, PLAN 45)', () => {
  test('identical values are a named outcome with no hunks', () => {
    const result = buildTestMessageDiff({ expected: 'a\nb', actual: 'a\nb' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.diff.identical).toBe(true);
    expect(result.diff.hunks).toEqual([]);
    expect(result.diff.summary).toEqual({ added: 0, removed: 0, unchanged: 2 });
    expect(renderUnifiedDiff(result.diff)).toBe('');
  });

  test('CRLF normalises, a trailing newline is a real difference', () => {
    expect(diffLines('a\r\nb', 'a\nb').every((row) => row.kind === 'context')).toBe(true);
    const rows = diffLines('a\n', 'a');
    expect(rows.map((row) => row.kind)).toEqual(['context', 'removed']);
    expect(rows[1]).toEqual({ kind: 'removed', text: '', expectedLine: 2 });
  });

  test('changed middle keeps context and orders removed before added', () => {
    const rows = diffLines('one\ntwo\nthree', 'one\nTWO\nthree');
    expect(rows).toEqual([
      { kind: 'context', text: 'one', expectedLine: 1, actualLine: 1 },
      { kind: 'removed', text: 'two', expectedLine: 2 },
      { kind: 'added', text: 'TWO', actualLine: 2 },
      { kind: 'context', text: 'three', expectedLine: 3, actualLine: 3 },
    ]);
  });

  test('LCS finds the shared line inside a rewritten block', () => {
    const rows = diffLines('a\nkeep\nb', 'x\nkeep\ny');
    expect(rows.map((row) => `${row.kind}:${row.text}`)).toEqual([
      'removed:a',
      'added:x',
      'context:keep',
      'removed:b',
      'added:y',
    ]);
    expect(rows[2]).toEqual({
      kind: 'context',
      text: 'keep',
      expectedLine: 2,
      actualLine: 2,
    });
  });

  test('summary counts and first difference line', () => {
    const result = buildTestMessageDiff({
      expected: 'a\nb\nc\nd',
      actual: 'a\nB\nc\nd\ne',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.diff.summary).toEqual({
      added: 2,
      removed: 1,
      unchanged: 3,
      firstDifferenceLine: 2,
    });
  });

  test('hunks carry context, merge when touching, header counts both sides', () => {
    const expected = Array.from({ length: 20 }, (_, i) => `line${i + 1}`).join('\n');
    const changedNear = expected.replace('line3', 'LINE3').replace('line6', 'LINE6');
    const merged = diffHunks(diffLines(expected, changedNear), 2);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.header).toBe('@@ -1,8 +1,8 @@');

    const changedFar = expected.replace('line2', 'LINE2').replace('line19', 'LINE19');
    const separate = diffHunks(diffLines(expected, changedFar), 1);
    expect(separate.map((hunk) => hunk.header)).toEqual(['@@ -1,3 +1,3 @@', '@@ -18,3 +18,3 @@']);

    const insertion = diffHunks(diffLines('a\nb', 'a\ninserted\nb'), 0);
    expect(insertion[0]?.header).toBe('@@ -1,0 +2,1 @@');
  });

  test('inline segments flag only the differing words', () => {
    const inline = inlineLineDiff('total = 42 items', 'total = 43 items');
    expect(inline.expected).toEqual([
      { text: 'total = ', changed: false },
      { text: '42', changed: true },
      { text: ' items', changed: false },
    ]);
    expect(inline.actual).toEqual([
      { text: 'total = ', changed: false },
      { text: '43', changed: true },
      { text: ' items', changed: false },
    ]);
  });

  test('paired lines pair in order inside a block, extras stay unpaired', () => {
    const pairs = pairedLineDiffs(diffLines('a 1\nb 2\nc 3', 'a 9\nb 2'));
    expect(pairs).toHaveLength(1);
    expect(pairs[0]?.expectedLine).toBe(1);
    expect(pairs[0]?.actualLine).toBe(1);
    expect(pairs[0]?.actual).toEqual([
      { text: 'a ', changed: false },
      { text: '9', changed: true },
    ]);
  });

  test('unified render labels Expected/Actual and signs rows', () => {
    const result = buildTestMessageDiff({ expected: 'a\nb', actual: 'a\nB' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(renderUnifiedDiff(result.diff)).toBe(
      ['--- Expected', '+++ Actual', '@@ -1,2 +1,2 @@', ' a', '-b', '+B'].join('\n'),
    );
    expect(renderUnifiedDiff(result.diff, { expected: 'want', actual: 'got' })).toContain(
      '--- want',
    );
  });

  test('validation names every problem, empty string is a real value', () => {
    expect(validateTestMessageDiff({ expected: '', actual: '' })).toEqual([]);
    expect(
      validateTestMessageDiff({ location: { path: ' ', line: 0, column: 0 } }).map(
        (issue) => issue.code,
      ),
    ).toEqual([
      'missing-expected',
      'missing-actual',
      'missing-location-path',
      'invalid-location-line',
      'invalid-location-column',
    ]);
    const refused = buildTestMessageDiff({ expected: 'x' });
    expect(refused.ok).toBe(false);
    if (refused.ok) return;
    expect(refused.issues.map((issue) => issue.code)).toEqual(['missing-actual']);
  });

  test('parses Jest/Vitest Expected/Received blocks, multiline included', () => {
    expect(
      parseAssertionMessage(
        'expect(received).toEqual(expected)\n\nExpected: {"a": 1}\nReceived: {"a": 2}',
      ),
    ).toEqual({ expected: '{"a": 1}', actual: '{"a": 2}' });
    expect(
      parseAssertionMessage('Expected:\n  line one\n  line two\nReceived:\n  line one\n  changed'),
    ).toEqual({ expected: 'line one\n  line two', actual: 'line one\n  changed' });
  });

  test('parses expected/actual blocks and JUnit form', () => {
    expect(parseAssertionMessage('expected: 42\nactual: 43')).toEqual({
      expected: '42',
      actual: '43',
    });
    expect(parseAssertionMessage('expected: <42> but was: <43>')).toEqual({
      expected: '42',
      actual: '43',
    });
  });

  test('chai names the actual first', () => {
    expect(parseAssertionMessage('AssertionError: expected 43 to equal 42')).toEqual({
      expected: '42',
      actual: '43',
    });
    expect(parseAssertionMessage('expected { a: 2 } to deeply equal { a: 1 }')).toEqual({
      expected: '{ a: 1 }',
      actual: '{ a: 2 }',
    });
  });

  test('unrecognised messages parse to null, never an invented split', () => {
    expect(parseAssertionMessage('something went wrong')).toBeNull();
    expect(parseAssertionMessage('Expected: 42')).toBeNull();
    expect(parseAssertionMessage('')).toBeNull();
  });

  test('parsed assertion feeds the diff end to end', () => {
    const parsed = parseAssertionMessage('Expected: a\nb\nReceived: a\nB');
    expect(parsed).not.toBeNull();
    const result = buildTestMessageDiff({
      ...(parsed as { expected: string; actual: string }),
      location: { path: 'src/total.test.ts', line: 12, column: 3 },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.diff.summary.firstDifferenceLine).toBe(2);
  });
});
