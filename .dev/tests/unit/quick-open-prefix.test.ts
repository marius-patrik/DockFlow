import { describe, expect, test } from 'bun:test';
import { filterQuickOpenHelp } from '../../../packages/client/src/lib/quick-open/filter-quick-open-help';
import { formatQuickOpenQuery } from '../../../packages/client/src/lib/quick-open/format-quick-open-query';
import { parseGoToLine } from '../../../packages/client/src/lib/quick-open/parse-go-to-line';
import { parseQuickOpenQuery } from '../../../packages/client/src/lib/quick-open/parse-quick-open-query';
import { QUICK_OPEN_PREFIXES } from '../../../packages/client/src/lib/quick-open/quick-open-prefixes';

describe('quick-open prefix parse (VS Code §18)', () => {
  test('unprefixed input is a fuzzy file query', () => {
    expect(parseQuickOpenQuery('')).toEqual({ mode: 'files', query: '' });
    expect(parseQuickOpenQuery('dockflow')).toEqual({ mode: 'files', query: 'dockflow' });
    expect(parseQuickOpenQuery('  src/app.ts  ')).toEqual({ mode: 'files', query: 'src/app.ts' });
  });

  test('> selects commands with the prefix stripped', () => {
    expect(parseQuickOpenQuery('>')).toEqual({ mode: 'commands', query: '' });
    expect(parseQuickOpenQuery('> ')).toEqual({ mode: 'commands', query: '' });
    expect(parseQuickOpenQuery('>toggle sidebar')).toEqual({
      mode: 'commands',
      query: 'toggle sidebar',
    });
    expect(parseQuickOpenQuery('> Toggle Sidebar ')).toEqual({
      mode: 'commands',
      query: 'Toggle Sidebar',
    });
  });

  test('@ selects editor symbols, @: groups by category', () => {
    expect(parseQuickOpenQuery('@')).toEqual({
      mode: 'symbols',
      query: '',
      groupByCategory: false,
    });
    expect(parseQuickOpenQuery('@renderApp')).toEqual({
      mode: 'symbols',
      query: 'renderApp',
      groupByCategory: false,
    });
    expect(parseQuickOpenQuery('@:')).toEqual({
      mode: 'symbols',
      query: '',
      groupByCategory: true,
    });
    expect(parseQuickOpenQuery('@: render')).toEqual({
      mode: 'symbols',
      query: 'render',
      groupByCategory: true,
    });
  });

  test(': selects go to line/column with a parsed target', () => {
    expect(parseQuickOpenQuery(':')).toEqual({
      mode: 'line',
      query: '',
      target: { state: 'empty', line: null, column: null },
    });
    expect(parseQuickOpenQuery(':42')).toEqual({
      mode: 'line',
      query: '42',
      target: { state: 'valid', line: 42, column: null },
    });
    expect(parseQuickOpenQuery(':42:7')).toEqual({
      mode: 'line',
      query: '42:7',
      target: { state: 'valid', line: 42, column: 7 },
    });
  });

  test('task with a trailing space selects tasks, lookalikes stay files', () => {
    expect(parseQuickOpenQuery('task ')).toEqual({ mode: 'tasks', query: '' });
    expect(parseQuickOpenQuery('task build')).toEqual({ mode: 'tasks', query: 'build' });
    expect(parseQuickOpenQuery('task  test:unit ')).toEqual({
      mode: 'tasks',
      query: 'test:unit',
    });
    expect(parseQuickOpenQuery('task')).toEqual({ mode: 'files', query: 'task' });
    expect(parseQuickOpenQuery('taskforce.ts')).toEqual({
      mode: 'files',
      query: 'taskforce.ts',
    });
    expect(parseQuickOpenQuery('Task build')).toEqual({ mode: 'files', query: 'Task build' });
  });

  test('? selects prefix help with an optional filter', () => {
    expect(parseQuickOpenQuery('?')).toEqual({ mode: 'help', query: '' });
    expect(parseQuickOpenQuery('?sym')).toEqual({ mode: 'help', query: 'sym' });
  });

  test('a prefix after leading whitespace is file text, as in VS Code', () => {
    expect(parseQuickOpenQuery(' >toggle')).toEqual({ mode: 'files', query: '>toggle' });
    expect(parseQuickOpenQuery(' @render')).toEqual({ mode: 'files', query: '@render' });
  });

  test('only the first character is a prefix', () => {
    expect(parseQuickOpenQuery('a>b')).toEqual({ mode: 'files', query: 'a>b' });
    expect(parseQuickOpenQuery('>>nested')).toEqual({ mode: 'commands', query: '>nested' });
  });
});

describe('go-to-line target parse', () => {
  test('empty and pending-column states are not errors', () => {
    expect(parseGoToLine('')).toEqual({ state: 'empty', line: null, column: null });
    expect(parseGoToLine('   ')).toEqual({ state: 'empty', line: null, column: null });
    expect(parseGoToLine('42:')).toEqual({ state: 'valid', line: 42, column: null });
  });

  test('line and line:column, leading zeros and spaces tolerated', () => {
    expect(parseGoToLine('1')).toEqual({ state: 'valid', line: 1, column: null });
    expect(parseGoToLine('007')).toEqual({ state: 'valid', line: 7, column: null });
    expect(parseGoToLine(' 42 : 7 ')).toEqual({ state: 'valid', line: 42, column: 7 });
  });

  test('malformed targets are refused with a named reason', () => {
    for (const input of ['abc', '4.5', '-3', '+3', '42:7:1', '42,7', '4a']) {
      const parsed = parseGoToLine(input);
      expect(parsed.state).toBe('invalid');
      if (parsed.state === 'invalid') expect(parsed.reason.length).toBeGreaterThan(0);
    }
    expect(parseGoToLine('0')).toEqual({
      state: 'invalid',
      line: null,
      column: null,
      reason: 'line is 1-based, so it starts at 1',
    });
    expect(parseGoToLine('42:0')).toEqual({
      state: 'invalid',
      line: null,
      column: null,
      reason: 'column is 1-based, so it starts at 1',
    });
    expect(parseGoToLine('99999999999999999999').state).toBe('invalid');
  });
});

describe('quick-open format and help', () => {
  test('format prefills each mode the way its command opens it', () => {
    expect(formatQuickOpenQuery('files', 'app.ts')).toBe('app.ts');
    expect(formatQuickOpenQuery('commands', '')).toBe('> ');
    expect(formatQuickOpenQuery('commands', 'toggle')).toBe('> toggle');
    expect(formatQuickOpenQuery('symbols', '')).toBe('@');
    expect(formatQuickOpenQuery('symbols', 'render', { groupByCategory: true })).toBe('@:render');
    expect(formatQuickOpenQuery('line', '')).toBe(':');
    expect(formatQuickOpenQuery('tasks', '')).toBe('task ');
    expect(formatQuickOpenQuery('help', '')).toBe('?');
  });

  test('format then parse round-trips mode and query', () => {
    const cases = [
      ['files', 'app.ts'],
      ['commands', 'toggle sidebar'],
      ['symbols', 'renderApp'],
      ['line', '42:7'],
      ['tasks', 'build'],
      ['help', 'sym'],
    ] as const;
    for (const [mode, query] of cases) {
      expect(parseQuickOpenQuery(formatQuickOpenQuery(mode, query))).toMatchObject({
        mode,
        query,
      });
    }
    expect(
      parseQuickOpenQuery(formatQuickOpenQuery('symbols', 'render', { groupByCategory: true })),
    ).toEqual({ mode: 'symbols', query: 'render', groupByCategory: true });
  });

  test('every catalogue prefix parses back to its own mode', () => {
    for (const entry of QUICK_OPEN_PREFIXES) {
      expect(parseQuickOpenQuery(entry.prefix).mode).toBe(entry.mode);
    }
    expect(new Set(QUICK_OPEN_PREFIXES.map((entry) => entry.mode)).size).toBe(
      QUICK_OPEN_PREFIXES.length,
    );
  });

  test('help lists every prefix, then narrows by typed filter', () => {
    expect(filterQuickOpenHelp('')).toEqual([...QUICK_OPEN_PREFIXES]);
    expect(filterQuickOpenHelp('sym').map((entry) => entry.mode)).toEqual(['symbols']);
    expect(filterQuickOpenHelp('@').map((entry) => entry.mode)).toEqual(['symbols']);
    expect(filterQuickOpenHelp('LINE').map((entry) => entry.mode)).toEqual(['line']);
    expect(filterQuickOpenHelp('task').map((entry) => entry.mode)).toEqual(['tasks']);
    expect(filterQuickOpenHelp('no-such-thing')).toEqual([]);
  });
});
