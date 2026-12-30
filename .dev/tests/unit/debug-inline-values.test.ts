import { describe, expect, test } from 'bun:test';
import { computeInlineValues } from '../../../packages/client/src/lib/debug-inline-values';

const vars = [
  { name: 'count', value: '3' },
  { name: 'name', value: '"ada"' },
  { name: 'user', value: '{id: 1}' },
  { name: 'this.total', value: '9' },
];

describe('debug inline values (VS Code §12)', () => {
  test('decorates referenced variables in occurrence order, deduped per line', () => {
    const { decorations, issues } = computeInlineValues(vars, [
      { line: 12, text: 'return count + count + name.length;' },
      { line: 10, text: 'const label = name;' },
    ]);
    expect(issues).toEqual([]);
    expect(decorations.map((d) => d.line)).toEqual([10, 12]);
    expect(decorations[1]?.text).toBe('count = 3, name = "ada"');
    expect(decorations[1]?.entries[0]?.column).toBe(7);
  });

  test('strings and comments never decorate; block state carries across lines', () => {
    const { decorations } = computeInlineValues(vars, [
      { line: 1, text: 'log("count", `name`); // count' },
      { line: 2, text: '/* count' },
      { line: 3, text: 'name */ count;' },
      { line: 4, text: "const s = 'it\\'s count';" },
    ]);
    expect(decorations).toEqual([
      {
        line: 3,
        entries: [{ name: 'count', value: '3', truncated: false, changed: false, column: 8 }],
        text: 'count = 3',
      },
    ]);
  });

  test('member chain decorates whole when known, otherwise its head', () => {
    const { decorations } = computeInlineValues(vars, [
      { line: 1, text: 'this.total + user.id + other.count;' },
    ]);
    expect(decorations[0]?.text).toBe('this.total = 9, user = {id: 1}');
  });

  test('mode off and unresolved auto produce no decorations', () => {
    const lines = [{ line: 1, text: 'count;' }];
    expect(computeInlineValues(vars, lines, { mode: 'off' }).decorations).toEqual([]);
    expect(computeInlineValues(vars, lines, { mode: 'auto' }).decorations).toEqual([]);
    expect(
      computeInlineValues(vars, lines, { mode: 'auto', autoEnabled: true }).decorations,
    ).toHaveLength(1);
  });

  test('range, per-line cap, truncation, flattening and changed flags', () => {
    const many = [
      { name: 'a', value: '1' },
      { name: 'b', value: 'line one\n  line two is quite long here' },
      { name: 'c', value: '3' },
    ];
    const { decorations } = computeInlineValues(
      many,
      [
        { line: 1, text: 'a + b + c;' },
        { line: 5, text: 'a + b + c;' },
      ],
      {
        fromLine: 5,
        maxPerLine: 2,
        maxValueLength: 12,
        previousValues: { a: '0', b: 'line one\n  line two is quite long here' },
      },
    );
    expect(decorations).toHaveLength(1);
    expect(decorations[0]?.entries.map((e) => [e.name, e.changed, e.truncated])).toEqual([
      ['a', true, false],
      ['b', false, true],
    ]);
    expect(decorations[0]?.entries[1]?.value).toBe('line one li…');
  });

  test('named issues: duplicate/empty variables, invalid/duplicate lines', () => {
    const { decorations, issues } = computeInlineValues(
      [
        { name: 'count', value: '3' },
        { name: 'count', value: '4' },
        { name: '  ', value: 'x' },
      ],
      [
        { line: 0, text: 'count;' },
        { line: 2, text: 'count;' },
        { line: 2, text: 'count + 1;' },
      ],
    );
    expect(issues.map((i) => i.code)).toEqual([
      'duplicate-variable',
      'empty-name',
      'invalid-line',
      'duplicate-line',
    ]);
    expect(decorations[0]?.text).toBe('count = 3');
  });

  test('keywords and unknown identifiers do not decorate', () => {
    const { decorations } = computeInlineValues(
      [{ name: 'return', value: 'x' }],
      [{ line: 1, text: 'return unknown + 1;' }],
    );
    expect(decorations).toEqual([]);
  });
});
