import { describe, expect, test } from 'bun:test';
import {
  appendDebugOutput,
  classifyDebugConsoleValue,
  clearDebugReplConsole,
  createDebugReplConsole,
  debugConsoleCopyText,
  debugConsoleSourceLinks,
  debugConsoleSummary,
  filterDebugConsoleEntries,
  flushDebugOutput,
  navigateDebugReplHistory,
  parsePersistedDebugConsole,
  recordDebugReplError,
  recordDebugReplResult,
  replCompleteness,
  submitDebugRepl,
} from '../../../packages/client/src/lib/debug-console';

const paused = { paused: true, frameId: 7 };

describe('debug console (PLAN 45)', () => {
  test('streamed chunks line-buffer per category and flush partials', () => {
    let state = createDebugReplConsole();
    state = appendDebugOutput(state, 'stdout', 'hel');
    state = appendDebugOutput(state, 'stderr', 'warn\n');
    state = appendDebugOutput(state, 'stdout', 'lo\r\nnext');
    expect(state.entries.map((e) => [e.category, e.text])).toEqual([
      ['stderr', 'warn'],
      ['stdout', 'hello'],
    ]);
    state = flushDebugOutput(state);
    expect(state.entries.at(-1)).toMatchObject({ category: 'stdout', text: 'next', seq: 3 });
    expect(flushDebugOutput(state).entries).toHaveLength(3);
  });

  test('entry cap evicts oldest and sequence numbers never reuse', () => {
    let state = createDebugReplConsole({ entryCap: 2 });
    state = appendDebugOutput(state, 'console', 'a\nb\nc\n');
    expect(state.entries.map((e) => [e.seq, e.text])).toEqual([
      [2, 'b'],
      [3, 'c'],
    ]);
    state = clearDebugReplConsole(state);
    state = appendDebugOutput(state, 'console', 'd\n');
    expect(state.entries).toEqual([{ seq: 4, category: 'console', text: 'd', source: undefined }]);
  });

  test('completeness ignores brackets in strings and comments', () => {
    expect(replCompleteness('foo(1, [2])')).toBe('complete');
    expect(replCompleteness('foo(1,')).toBe('incomplete');
    expect(replCompleteness('s = "}("')).toBe('complete');
    expect(replCompleteness('// }\nx')).toBe('complete');
    expect(replCompleteness('/* }')).toBe('incomplete');
    expect(replCompleteness("s = 'open")).toBe('incomplete');
    expect(replCompleteness('x)')).toBe('invalid');
    expect(replCompleteness('`tpl ${' + 'x}`')).toBe('complete');
  });

  test('submit refuses empty/incomplete/unpaused/frameless by name', () => {
    const state = createDebugReplConsole();
    expect(submitDebugRepl(state, '  ', paused).issues.map((i) => i.code)).toEqual([
      'empty-expression',
    ]);
    expect(submitDebugRepl(state, 'foo(', paused).issues.map((i) => i.code)).toEqual([
      'incomplete-expression',
    ]);
    expect(
      submitDebugRepl(state, 'x', { paused: false, frameId: 1 }).issues.map((i) => i.code),
    ).toEqual(['not-paused']);
    expect(submitDebugRepl(state, 'x', { paused: true }).issues.map((i) => i.code)).toEqual([
      'no-frame',
    ]);
    const forced = submitDebugRepl(state, 'foo(', paused, { force: true });
    expect(forced.plan).toEqual({ expression: 'foo(', frameId: 7, context: 'repl' });
  });

  test('accepted submit records input, folds history, returns plan', () => {
    let state = createDebugReplConsole({ historyCap: 2 });
    for (const expr of ['a', 'a', 'b', 'c']) {
      const result = submitDebugRepl(state, expr, paused);
      expect(result.issues).toEqual([]);
      state = result.state;
    }
    expect(state.history).toEqual(['b', 'c']);
    expect(state.entries.filter((e) => e.category === 'repl-input')).toHaveLength(4);
    expect(state.historyIndex).toBeNull();
  });

  test('history navigation preserves draft and clamps at both ends', () => {
    let state = createDebugReplConsole();
    state = submitDebugRepl(state, 'one', paused).state;
    state = submitDebugRepl(state, 'two', paused).state;
    let nav = navigateDebugReplHistory(state, 'previous', 'draft text');
    expect(nav.value).toBe('two');
    nav = navigateDebugReplHistory(nav.state, 'previous', nav.value);
    expect(nav.value).toBe('one');
    nav = navigateDebugReplHistory(nav.state, 'previous', nav.value);
    expect(nav.value).toBe('one');
    nav = navigateDebugReplHistory(nav.state, 'next', nav.value);
    expect(nav.value).toBe('two');
    nav = navigateDebugReplHistory(nav.state, 'next', nav.value);
    expect(nav.value).toBe('draft text');
    expect(navigateDebugReplHistory(nav.state, 'next', 'x').value).toBe('x');
    expect(navigateDebugReplHistory(createDebugReplConsole(), 'previous', 'x').value).toBe('x');
  });

  test('value classification: declared type wins, text otherwise', () => {
    expect(classifyDebugConsoleValue('anything', 'string')).toBe('string');
    expect(classifyDebugConsoleValue('42')).toBe('number');
    expect(classifyDebugConsoleValue('-1.5e3')).toBe('number');
    expect(classifyDebugConsoleValue('10n')).toBe('bigint');
    expect(classifyDebugConsoleValue("'hi'")).toBe('string');
    expect(classifyDebugConsoleValue('true')).toBe('boolean');
    expect(classifyDebugConsoleValue('null')).toBe('null');
    expect(classifyDebugConsoleValue('undefined')).toBe('undefined');
    expect(classifyDebugConsoleValue('[1, 2]')).toBe('array');
    expect(classifyDebugConsoleValue('function run() {}')).toBe('function');
    expect(classifyDebugConsoleValue('TypeError: boom')).toBe('error');
    expect(classifyDebugConsoleValue('Symbol(id)')).toBe('symbol');
    expect(classifyDebugConsoleValue('{ a: 1 }')).toBe('object');
    expect(classifyDebugConsoleValue('Map { size: 2 }')).toBe('object');
  });

  test('results are typed/expandable, errors recorded, summary counts', () => {
    let state = createDebugReplConsole();
    state = submitDebugRepl(state, 'obj', paused).state;
    state = recordDebugReplResult(state, { text: '{ a: 1 }', variablesReference: 9 });
    state = recordDebugReplResult(state, { text: '5', variablesReference: 0 });
    state = recordDebugReplError(state, 'ReferenceError: x is not defined');
    state = appendDebugOutput(state, 'stderr', 'boom\n');
    expect(state.entries[1]).toMatchObject({ valueKind: 'object', variablesReference: 9 });
    expect(state.entries[2]?.variablesReference).toBeUndefined();
    const summary = debugConsoleSummary(state.entries);
    expect(summary.total).toBe(5);
    expect(summary.errors).toBe(2);
    expect(summary.byCategory['repl-result']).toBe(2);
  });

  test('filter by category, query and errors-only; copy keeps prompt', () => {
    let state = createDebugReplConsole();
    state = appendDebugOutput(state, 'stdout', 'Hello world\nbye\n');
    state = submitDebugRepl(state, 'hello()', paused).state;
    state = recordDebugReplError(state, 'nope');
    expect(filterDebugConsoleEntries(state.entries, { query: 'HELLO' })).toHaveLength(2);
    expect(
      filterDebugConsoleEntries(state.entries, { categories: ['stdout'] }).map((e) => e.text),
    ).toEqual(['Hello world', 'bye']);
    expect(filterDebugConsoleEntries(state.entries, { errorsOnly: true })).toHaveLength(1);
    expect(debugConsoleCopyText(state.entries)).toBe('Hello world\nbye\n> hello()\nnope');
  });

  test('source links parse stack frames and paths, never times or URLs', () => {
    const line =
      'at run (/app/src/main.ts:42:7) and src/util.ts:3 at 12:30 see https://x.dev/a.ts:9';
    const links = debugConsoleSourceLinks(line);
    expect(links.map((l) => [l.path, l.line, l.column])).toEqual([
      ['/app/src/main.ts', 42, 7],
      ['src/util.ts', 3, undefined],
    ]);
    expect(line.slice(links[0]?.start, links[0]?.end)).toBe('/app/src/main.ts:42:7');
    expect(debugConsoleSourceLinks('C:\\work\\app\\index.tsx:10:2')[0]).toMatchObject({
      path: 'C:\\work\\app\\index.tsx',
      line: 10,
      column: 2,
    });
    expect(debugConsoleSourceLinks('no locations here')).toEqual([]);
  });

  test('persisted restore is junk-tolerant and resumes sequence', () => {
    const state = parsePersistedDebugConsole({
      history: ['a', 'a', 42, '', 'b'],
      entries: [
        { seq: 5, category: 'stdout', text: 'kept', extra: true },
        { seq: 2, category: 'nope', text: 'dropped' },
        { seq: 'x', category: 'stdout', text: 'dropped' },
        'junk',
      ],
    });
    expect(state.history).toEqual(['a', 'b']);
    expect(state.entries).toEqual([{ seq: 5, category: 'stdout', text: 'kept' }]);
    expect(state.nextSeq).toBe(6);
    expect(parsePersistedDebugConsole(null).entries).toEqual([]);
    expect(parsePersistedDebugConsole([1, 2]).history).toEqual([]);
  });
});
