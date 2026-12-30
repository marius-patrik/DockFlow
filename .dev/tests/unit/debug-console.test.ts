import { describe, expect, test } from 'bun:test';
import {
  classifyDebugConsoleInput,
  debugConsoleEnter,
  emptyDebugConsoleHistory,
  navigateDebugConsoleHistory,
  pushDebugConsoleHistory,
} from '../../../packages/client/src/lib/debug-console';

describe('debug console input classification (vscode §12)', () => {
  test('blank input is empty and Enter ignores it', () => {
    expect(classifyDebugConsoleInput('  \n ')).toEqual({ state: 'empty' });
    expect(debugConsoleEnter('')).toEqual({ action: 'ignore' });
  });

  test('balanced expression evaluates, trimmed', () => {
    expect(debugConsoleEnter('  user.name  ')).toEqual({
      action: 'evaluate',
      expression: 'user.name',
    });
    expect(debugConsoleEnter('items.filter((x) => x > 1).length')).toEqual({
      action: 'evaluate',
      expression: 'items.filter((x) => x > 1).length',
    });
  });

  test('unclosed brackets continue, naming every opener outermost first', () => {
    expect(debugConsoleEnter('foo(bar[1], {')).toEqual({
      action: 'continue',
      open: ['(', '{'],
    });
    expect(classifyDebugConsoleInput('foo(\n  1,\n)')).toEqual({
      state: 'complete',
      expression: 'foo(\n  1,\n)',
    });
  });

  test('brackets inside strings, comments and regex do not open', () => {
    expect(classifyDebugConsoleInput(`'(' + ")"`).state).toBe('complete');
    expect(classifyDebugConsoleInput('x /* ( */ + 1 // ]').state).toBe('complete');
    expect(classifyDebugConsoleInput('/[(]/.test(s)').state).toBe('complete');
    expect(classifyDebugConsoleInput('a / b / c').state).toBe('complete');
  });

  test('unterminated string, template, block comment and regex continue', () => {
    expect(debugConsoleEnter("'abc")).toEqual({ action: 'continue', open: ["'"] });
    expect(debugConsoleEnter('`hi $' + '{name}')).toEqual({ action: 'continue', open: ['`'] });
    expect(debugConsoleEnter('x /* note')).toEqual({ action: 'continue', open: ['/*'] });
    expect(debugConsoleEnter('/ab[')).toEqual({ action: 'continue', open: ['/'] });
  });

  test('template interpolation nests and its brace returns to the template', () => {
    expect(classifyDebugConsoleInput('`a $' + '{ { b: 1 } } c`').state).toBe('complete');
    expect(debugConsoleEnter('`a $' + '{foo(')).toEqual({
      action: 'continue',
      open: ['${', '('],
    });
  });

  test('escaped quotes do not end a string', () => {
    expect(classifyDebugConsoleInput(String.raw`'it\'s ('`).state).toBe('complete');
  });

  test('mismatched closer evaluates so the adapter reports the error', () => {
    expect(debugConsoleEnter('foo)')).toEqual({ action: 'evaluate', expression: 'foo)' });
    expect(debugConsoleEnter('([)]')).toEqual({ action: 'continue', open: ['('] });
  });

  test('a string cut by a newline is complete, more input cannot close it', () => {
    expect(classifyDebugConsoleInput("'abc\n+ 'def'").state).toBe('complete');
  });
});

describe('debug console history (vscode §12)', () => {
  test('push trims, skips blanks and immediate repeats, caps oldest out', () => {
    let history = emptyDebugConsoleHistory();
    history = pushDebugConsoleHistory(history, '  x + 1 ');
    history = pushDebugConsoleHistory(history, 'x + 1');
    history = pushDebugConsoleHistory(history, '   ');
    history = pushDebugConsoleHistory(history, 'y');
    history = pushDebugConsoleHistory(history, 'x + 1');
    expect(history).toEqual({ entries: ['x + 1', 'y', 'x + 1'], index: null, draft: '' });

    let capped = emptyDebugConsoleHistory();
    for (const entry of ['a', 'b', 'c']) capped = pushDebugConsoleHistory(capped, entry, 2);
    expect(capped.entries).toEqual(['b', 'c']);
  });

  test('up stashes the draft, down past the newest restores it', () => {
    let history = emptyDebugConsoleHistory();
    history = pushDebugConsoleHistory(history, 'first');
    history = pushDebugConsoleHistory(history, 'second');

    let step = navigateDebugConsoleHistory(history, 'up', 'draft text');
    expect(step.text).toBe('second');
    step = navigateDebugConsoleHistory(step.history, 'up', step.text);
    expect(step.text).toBe('first');
    // At the oldest entry, up stays put.
    step = navigateDebugConsoleHistory(step.history, 'up', step.text);
    expect(step.text).toBe('first');
    step = navigateDebugConsoleHistory(step.history, 'down', step.text);
    expect(step.text).toBe('second');
    step = navigateDebugConsoleHistory(step.history, 'down', step.text);
    expect(step.text).toBe('draft text');
    expect(step.history.index).toBeNull();
    // Down from a fresh draft is a no-op.
    expect(navigateDebugConsoleHistory(step.history, 'down', 'draft text').text).toBe('draft text');
  });

  test('empty history navigates nowhere and push resets navigation', () => {
    const empty = emptyDebugConsoleHistory();
    expect(navigateDebugConsoleHistory(empty, 'up', 'typed')).toEqual({
      history: empty,
      text: 'typed',
    });

    let history = pushDebugConsoleHistory(empty, 'one');
    history = navigateDebugConsoleHistory(history, 'up', 'draft').history;
    expect(history.index).toBe(0);
    expect(pushDebugConsoleHistory(history, 'two')).toEqual({
      entries: ['one', 'two'],
      index: null,
      draft: '',
    });
  });

  test('history values are immutable snapshots', () => {
    const before = pushDebugConsoleHistory(emptyDebugConsoleHistory(), 'one');
    const after = pushDebugConsoleHistory(before, 'two');
    expect(before.entries).toEqual(['one']);
    expect(after.entries).toEqual(['one', 'two']);
  });
});
