import { describe, expect, test } from 'bun:test';
import {
  activeStackFrame,
  addLoadedScripts,
  addWatchExpression,
  appendConsoleEntry,
  beginReplEvaluation,
  compoundSessionsToStop,
  createDebugSession,
  type DebugSession,
  debugToolbarActions,
  inlineValuesForLine,
  moveWatchExpression,
  recordReplOutcome,
  removeWatchExpression,
  selectDebugThread,
  selectStackFrame,
  setDebugThreads,
  setFrameScopes,
  setStackFrames,
  setVariables,
  stoppedLocation,
  transitionDebugSession,
  variableTreeRows,
} from '../../../packages/client/src/lib/debug-session';

function pausedSession(): DebugSession {
  let session = createDebugSession('s1', 'Launch app', 'Launch app');
  session = transitionDebugSession(session, { type: 'start' }).session;
  session = transitionDebugSession(session, { type: 'started' }).session;
  session = setDebugThreads(session, [
    { id: 1, name: 'main', stopped: false },
    { id: 2, name: 'worker', stopped: false },
  ]).session;
  session = transitionDebugSession(session, {
    type: 'stopped',
    threadId: 1,
    reason: 'breakpoint',
  }).session;
  session = setStackFrames(session, 1, [
    { id: 10, name: 'main', source: '/app/src/main.ts', line: 42, column: 3 },
    { id: 11, name: '[external]', line: 0, column: 0, presentationHint: 'label' },
    { id: 12, name: 'boot', source: '/app/src/boot.ts', line: 7, column: 1 },
  ]).session;
  session = setFrameScopes(session, 10, [
    { name: 'Local', variablesReference: 100, expensive: false },
    { name: 'Global', variablesReference: 101, expensive: true },
  ]).session;
  session = setVariables(session, 100, [
    { name: 'count', value: '3', type: 'number', variablesReference: 0 },
    { name: 'user', value: 'Object', type: 'object', variablesReference: 200 },
  ]).session;
  session = setVariables(session, 200, [
    { name: 'name', value: "'ada'", type: 'string', variablesReference: 0 },
    { name: 'self', value: 'Object', variablesReference: 200 },
  ]).session;
  return session;
}

describe('debug session lifecycle (PLAN 48)', () => {
  test('walks start → running → paused → step → running → terminated', () => {
    let session = createDebugSession('s1', 'Launch app', 'Launch app');
    expect(session.state).toBe('inactive');
    session = transitionDebugSession(session, { type: 'start' }).session;
    expect(session.state).toBe('starting');
    session = transitionDebugSession(session, { type: 'started' }).session;
    expect(session.state).toBe('running');
    session = transitionDebugSession(session, {
      type: 'stopped',
      threadId: 1,
      reason: 'entry',
    }).session;
    expect(session.state).toBe('paused');
    expect(session.activeThreadId).toBe(1);
    expect(session.threads[0]?.stopReason).toBe('entry');
    session = transitionDebugSession(session, { type: 'stepOver' }).session;
    expect(session.state).toBe('running');
    session = transitionDebugSession(session, { type: 'stop' }).session;
    expect(session.state).toBe('stopping');
    session = transitionDebugSession(session, { type: 'terminated', exitCode: 0 }).session;
    expect(session.state).toBe('terminated');
    expect(session.exitCode).toBe(0);
  });

  test('illegal transitions refuse by name and leave the session unchanged', () => {
    const session = createDebugSession('s1', 'Launch app', 'Launch app');
    const result = transitionDebugSession(session, { type: 'stepInto' });
    expect(result.issues.map((issue) => issue.code)).toEqual(['illegal-transition']);
    expect(result.session).toBe(session);
  });

  test('restart keeps watch and console, clears threads and frames', () => {
    let session = pausedSession();
    session = addWatchExpression(session, 'w1', 'count * 2').session;
    session = appendConsoleEntry(session, 'stdout', 'hello\n');
    session = transitionDebugSession(session, { type: 'restart' }).session;
    expect(session.state).toBe('starting');
    expect(session.watch.map((entry) => entry.expression)).toEqual(['count * 2']);
    expect(session.consoleEntries.map((entry) => entry.text)).toEqual(['hello\n']);
    expect(session.threads).toEqual([]);
    expect(session.framesByThread).toEqual({});
  });

  test('continue with another thread still stopped stays paused', () => {
    let session = pausedSession();
    session = transitionDebugSession(session, {
      type: 'stopped',
      threadId: 2,
      reason: 'pause',
    }).session;
    session = transitionDebugSession(session, { type: 'continued', threadId: 1 }).session;
    expect(session.state).toBe('paused');
    expect(session.threads.find((thread) => thread.id === 2)?.stopped).toBe(true);
  });
});

describe('debug toolbar (PLAN 48)', () => {
  test('paused: continue + steps + restart + stop enabled, VS Code order and command ids', () => {
    const actions = debugToolbarActions(pausedSession());
    expect(actions.map((entry) => entry.action)).toEqual([
      'continue',
      'stepOver',
      'stepInto',
      'stepOut',
      'restart',
      'stop',
    ]);
    expect(actions.every((entry) => entry.enabled)).toBe(true);
    expect(actions[0]?.commandId).toBe('workbench.action.debug.continue');
    expect(actions[1]?.commandId).toBe('workbench.action.debug.stepOver');
  });

  test('running: pause replaces continue and steps are disabled', () => {
    let session = createDebugSession('s1', 'Launch app', 'Launch app');
    session = transitionDebugSession(session, { type: 'start' }).session;
    session = transitionDebugSession(session, { type: 'started' }).session;
    const actions = debugToolbarActions(session);
    expect(actions.map((entry) => [entry.action, entry.enabled])).toEqual([
      ['pause', true],
      ['stepOver', false],
      ['stepInto', false],
      ['stepOut', false],
      ['restart', true],
      ['stop', true],
    ]);
  });
});

describe('call stack, scopes and variables (PLAN 48)', () => {
  test('active frame and stopped location come from the top normal frame', () => {
    const session = pausedSession();
    expect(activeStackFrame(session)?.name).toBe('main');
    expect(stoppedLocation(session)).toEqual({ source: '/app/src/main.ts', line: 42, column: 3 });
    const reselected = selectStackFrame(session, 12).session;
    expect(stoppedLocation(reselected)).toEqual({ source: '/app/src/boot.ts', line: 7, column: 1 });
  });

  test('stack trace for a running or unknown thread refuses by name', () => {
    const session = pausedSession();
    expect(setStackFrames(session, 2, []).issues.map((issue) => issue.code)).toEqual([
      'thread-not-stopped',
    ]);
    expect(setStackFrames(session, 99, []).issues.map((issue) => issue.code)).toEqual([
      'unknown-thread',
    ]);
    expect(selectDebugThread(session, 99).issues.map((issue) => issue.code)).toEqual([
      'unknown-thread',
    ]);
  });

  test('duplicate threads and variables refuse by name', () => {
    const session = pausedSession();
    expect(
      setDebugThreads(session, [
        { id: 1, name: 'a', stopped: true },
        { id: 1, name: 'b', stopped: false },
      ]).issues.map((issue) => issue.code),
    ).toEqual(['duplicate-thread']);
    expect(
      setVariables(session, 100, [
        { name: 'count', value: '1', variablesReference: 0 },
        { name: 'count', value: '2', variablesReference: 0 },
      ]).issues.map((issue) => issue.code),
    ).toEqual(['duplicate-variable']);
    expect(setVariables(session, 0, []).issues.map((issue) => issue.code)).toEqual([
      'invalid-variables-reference',
    ]);
  });

  test('variable tree expands references and stops at self-reference cycles', () => {
    const session = pausedSession();
    const rows = variableTreeRows(session, 100, new Set([200]));
    expect(rows.map((row) => [row.variable.name, row.depth, row.expandable, row.expanded])).toEqual(
      [
        ['count', 0, false, false],
        ['user', 0, true, true],
        ['name', 1, false, false],
        ['self', 1, true, false],
      ],
    );
  });

  test('inline values match whole words on the line, in appearance order, once each', () => {
    const session = pausedSession();
    expect(inlineValuesForLine(session, 'return count + counter + count + user;')).toEqual([
      { name: 'count', value: '3' },
      { name: 'user', value: 'Object' },
    ]);
  });
});

describe('watch, console REPL and loaded scripts (PLAN 48)', () => {
  test('watch add/remove/reorder with named refusals', () => {
    let session = createDebugSession('s1', 'Launch app', 'Launch app');
    session = addWatchExpression(session, 'w1', ' count ').session;
    session = addWatchExpression(session, 'w2', 'user.name').session;
    expect(session.watch.map((entry) => entry.expression)).toEqual(['count', 'user.name']);
    expect(addWatchExpression(session, 'w3', 'count').issues.map((i) => i.code)).toEqual([
      'duplicate-watch-expression',
    ]);
    expect(addWatchExpression(session, 'w3', '  ').issues.map((i) => i.code)).toEqual([
      'empty-watch-expression',
    ]);
    session = moveWatchExpression(session, 'w2', 'up').session;
    expect(session.watch.map((entry) => entry.id)).toEqual(['w2', 'w1']);
    session = removeWatchExpression(session, 'w1').session;
    expect(session.watch.map((entry) => entry.id)).toEqual(['w2']);
    expect(removeWatchExpression(session, 'nope').issues.map((i) => i.code)).toEqual([
      'unknown-watch-expression',
    ]);
  });

  test('REPL evaluation is scoped to the active frame and recorded in the console', () => {
    const session = pausedSession();
    const begun = beginReplEvaluation(session, 'count + 1');
    expect(begun.issues).toEqual([]);
    expect(begun.request).toEqual({ expression: 'count + 1', frameId: 10, context: 'repl' });
    const done = recordReplOutcome(begun.session, { result: '4', type: 'number' });
    expect(done.consoleEntries.map((entry) => [entry.category, entry.text])).toEqual([
      ['repl-input', 'count + 1'],
      ['repl-result', '4 : number'],
    ]);
    const failed = recordReplOutcome(begun.session, { error: 'ReferenceError: x is not defined' });
    expect(failed.consoleEntries[1]?.category).toBe('repl-error');
  });

  test('REPL refuses without a paused frame', () => {
    const session = createDebugSession('s1', 'Launch app', 'Launch app');
    const begun = beginReplEvaluation(session, 'count');
    expect(begun.issues.map((issue) => issue.code)).toEqual(['repl-without-paused-frame']);
    expect(begun.request).toBeUndefined();
  });

  test('console cap drops oldest entries and sequence stays monotonic', () => {
    let session = createDebugSession('s1', 'Launch app', 'Launch app');
    session = appendConsoleEntry(session, 'stdout', 'a', 2);
    session = appendConsoleEntry(session, 'stderr', 'b', 2);
    session = appendConsoleEntry(session, 'stdout', 'c', 2);
    expect(session.consoleEntries.map((entry) => [entry.seq, entry.text])).toEqual([
      [2, 'b'],
      [3, 'c'],
    ]);
  });

  test('loaded scripts deduplicate by path and sort by name', () => {
    let session = createDebugSession('s1', 'Launch app', 'Launch app');
    session = addLoadedScripts(session, [
      { name: 'main.ts', path: '/app/src/main.ts' },
      { name: 'boot.ts', path: '/app/src/boot.ts' },
    ]);
    session = addLoadedScripts(session, [{ name: 'main.ts', path: '/app/src/main.ts' }]);
    expect(session.loadedScripts.map((script) => script.name)).toEqual(['boot.ts', 'main.ts']);
  });
});

describe('compound stopAll (PLAN 48)', () => {
  test('stopAll stops the other live members only', () => {
    const live = (id: string) =>
      transitionDebugSession(
        transitionDebugSession(createDebugSession(id, id, id), { type: 'start' }).session,
        { type: 'started' },
      ).session;
    const done = transitionDebugSession(live('a'), { type: 'terminated', exitCode: 1 }).session;
    const sessions = [done, live('b'), createDebugSession('c', 'c', 'c')];
    expect(compoundSessionsToStop(sessions, 'a', true)).toEqual(['b']);
    expect(compoundSessionsToStop(sessions, 'a', false)).toEqual([]);
    expect(compoundSessionsToStop(sessions, 'missing', true)).toEqual([]);
  });
});
