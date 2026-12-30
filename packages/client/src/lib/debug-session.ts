/**
 * Debug session model (VS Code parity §12, PLAN 48): the state behind
 * the Run and Debug view and the floating debug toolbar — session
 * lifecycle, threads, call stack, scopes/variables, watch expressions,
 * loaded scripts, the debug console REPL and inline values. Pure,
 * shared client/server; talking to a debug adapter (DAP transport)
 * and rendering the view/toolbar remain.
 *
 * Fail-closed with named issues: an illegal lifecycle transition, a
 * stack trace for a thread that is not stopped, a REPL evaluation with
 * no paused frame, or a duplicate thread/variable/watch entry is
 * reported and leaves the session unchanged, never half-applied.
 * Every function returns a new session object; inputs are not mutated.
 */

export type DebugSessionState =
  'inactive' | 'starting' | 'running' | 'paused' | 'stopping' | 'terminated' | 'failed';

export type DebugStopReason =
  | 'step'
  | 'breakpoint'
  | 'exception'
  | 'pause'
  | 'entry'
  | 'goto'
  | 'function breakpoint'
  | 'data breakpoint'
  | 'instruction breakpoint';

export interface DebugThread {
  id: number;
  name: string;
  stopped: boolean;
  stopReason?: DebugStopReason | undefined;
}

export interface DebugStackFrame {
  id: number;
  name: string;
  source?: string | undefined;
  /** 1-based, as in DAP. */
  line: number;
  column: number;
  presentationHint?: 'normal' | 'label' | 'subtle' | undefined;
}

export interface DebugScope {
  name: string;
  variablesReference: number;
  expensive: boolean;
}

export interface DebugVariable {
  name: string;
  value: string;
  type?: string | undefined;
  /** > 0 when the variable has children the adapter can expand. */
  variablesReference: number;
  evaluateName?: string | undefined;
}

export interface DebugWatchExpression {
  id: string;
  expression: string;
}

export type DebugConsoleCategory =
  'stdout' | 'stderr' | 'console' | 'repl-input' | 'repl-result' | 'repl-error';

export interface DebugConsoleEntry {
  seq: number;
  category: DebugConsoleCategory;
  text: string;
}

export interface DebugLoadedScript {
  name: string;
  path?: string | undefined;
}

export interface DebugSession {
  id: string;
  name: string;
  configurationName: string;
  state: DebugSessionState;
  threads: DebugThread[];
  activeThreadId?: number | undefined;
  framesByThread: Record<number, DebugStackFrame[]>;
  activeFrameId?: number | undefined;
  scopesByFrame: Record<number, DebugScope[]>;
  variablesByReference: Record<number, DebugVariable[]>;
  watch: DebugWatchExpression[];
  consoleEntries: DebugConsoleEntry[];
  nextConsoleSeq: number;
  loadedScripts: DebugLoadedScript[];
  exitCode?: number | undefined;
  failure?: string | undefined;
}

export interface DebugSessionIssue {
  code:
    | 'illegal-transition'
    | 'duplicate-thread'
    | 'unknown-thread'
    | 'thread-not-stopped'
    | 'unknown-frame'
    | 'invalid-variables-reference'
    | 'duplicate-variable'
    | 'empty-watch-expression'
    | 'duplicate-watch-expression'
    | 'unknown-watch-expression'
    | 'repl-without-paused-frame';
  message: string;
}

export interface DebugSessionResult {
  session: DebugSession;
  issues: DebugSessionIssue[];
}

export function createDebugSession(
  id: string,
  name: string,
  configurationName: string,
  watch: DebugWatchExpression[] = [],
): DebugSession {
  return {
    id,
    name,
    configurationName,
    state: 'inactive',
    threads: [],
    framesByThread: {},
    scopesByFrame: {},
    variablesByReference: {},
    watch: [...watch],
    consoleEntries: [],
    nextConsoleSeq: 1,
    loadedScripts: [],
  };
}

export type DebugSessionEvent =
  | { type: 'start' }
  | { type: 'started' }
  | { type: 'stopped'; threadId: number; reason: DebugStopReason }
  | { type: 'continued'; threadId?: number | undefined }
  | { type: 'stepOver' | 'stepInto' | 'stepOut' }
  | { type: 'restart' }
  | { type: 'stop' }
  | { type: 'terminated'; exitCode?: number | undefined }
  | { type: 'failed'; message: string };

const LEGAL: Record<DebugSessionEvent['type'], DebugSessionState[]> = {
  start: ['inactive', 'terminated', 'failed'],
  started: ['starting'],
  stopped: ['running', 'paused'],
  continued: ['paused'],
  stepOver: ['paused'],
  stepInto: ['paused'],
  stepOut: ['paused'],
  restart: ['running', 'paused'],
  stop: ['starting', 'running', 'paused'],
  terminated: ['starting', 'running', 'paused', 'stopping'],
  failed: ['starting', 'running', 'paused', 'stopping'],
};

function clearedRuntime(session: DebugSession): DebugSession {
  return {
    ...session,
    threads: [],
    activeThreadId: undefined,
    framesByThread: {},
    activeFrameId: undefined,
    scopesByFrame: {},
    variablesByReference: {},
    loadedScripts: [],
  };
}

/** Apply one lifecycle event; illegal transitions refuse by name. */
export function transitionDebugSession(
  session: DebugSession,
  event: DebugSessionEvent,
): DebugSessionResult {
  if (!LEGAL[event.type].includes(session.state)) {
    return {
      session,
      issues: [
        {
          code: 'illegal-transition',
          message: `cannot ${event.type} a ${session.state} debug session`,
        },
      ],
    };
  }
  switch (event.type) {
    case 'start':
      return {
        session: {
          ...clearedRuntime(session),
          state: 'starting',
          exitCode: undefined,
          failure: undefined,
        },
        issues: [],
      };
    case 'started':
      return { session: { ...session, state: 'running' }, issues: [] };
    case 'stopped': {
      const known = session.threads.some((thread) => thread.id === event.threadId);
      const threads = known
        ? session.threads.map((thread) =>
            thread.id === event.threadId
              ? { ...thread, stopped: true, stopReason: event.reason }
              : thread,
          )
        : [
            ...session.threads,
            {
              id: event.threadId,
              name: `Thread ${event.threadId}`,
              stopped: true,
              stopReason: event.reason,
            },
          ];
      return {
        session: { ...session, state: 'paused', threads, activeThreadId: event.threadId },
        issues: [],
      };
    }
    case 'continued':
    case 'stepOver':
    case 'stepInto':
    case 'stepOut': {
      const threadId =
        event.type === 'continued'
          ? (event.threadId ?? session.activeThreadId)
          : session.activeThreadId;
      const threads = session.threads.map((thread) =>
        threadId === undefined || thread.id === threadId
          ? { ...thread, stopped: false, stopReason: undefined }
          : thread,
      );
      const stillPaused = threads.some((thread) => thread.stopped);
      return {
        session: {
          ...session,
          state: stillPaused ? 'paused' : 'running',
          threads,
          framesByThread: {},
          activeFrameId: undefined,
          scopesByFrame: {},
          variablesByReference: {},
        },
        issues: [],
      };
    }
    case 'restart':
      // Watch expressions and console history survive a restart, as in
      // VS Code; threads/frames/variables belong to the old process.
      return { session: { ...clearedRuntime(session), state: 'starting' }, issues: [] };
    case 'stop':
      return { session: { ...session, state: 'stopping' }, issues: [] };
    case 'terminated':
      return {
        session: {
          ...clearedRuntime(session),
          state: 'terminated',
          exitCode: event.exitCode,
        },
        issues: [],
      };
    case 'failed':
      return {
        session: { ...clearedRuntime(session), state: 'failed', failure: event.message },
        issues: [],
      };
  }
}

export type DebugToolbarAction =
  'continue' | 'pause' | 'stepOver' | 'stepInto' | 'stepOut' | 'restart' | 'stop';

export interface DebugToolbarEntry {
  action: DebugToolbarAction;
  commandId: string;
  enabled: boolean;
}

/**
 * Floating debug toolbar, in VS Code order: continue/pause toggle,
 * step over/into/out, restart, stop. Stepping and continue need a
 * paused session; pause needs a running one; restart/stop need a live
 * one. A terminated/failed/inactive session shows every action
 * disabled rather than inventing a start affordance on the toolbar.
 */
export function debugToolbarActions(session: DebugSession): DebugToolbarEntry[] {
  const live = session.state === 'running' || session.state === 'paused';
  const paused = session.state === 'paused';
  const first: DebugToolbarAction = paused ? 'continue' : 'pause';
  const entries: Array<[DebugToolbarAction, boolean]> = [
    [first, live],
    ['stepOver', paused],
    ['stepInto', paused],
    ['stepOut', paused],
    ['restart', live],
    ['stop', live || session.state === 'starting'],
  ];
  return entries.map(([action, enabled]) => ({
    action,
    commandId: `workbench.action.debug.${action}`,
    enabled,
  }));
}

/** Replace the thread list (adapter `threads` response). */
export function setDebugThreads(session: DebugSession, threads: DebugThread[]): DebugSessionResult {
  const seen = new Set<number>();
  for (const thread of threads) {
    if (seen.has(thread.id)) {
      return {
        session,
        issues: [{ code: 'duplicate-thread', message: `duplicate thread id ${thread.id}` }],
      };
    }
    seen.add(thread.id);
  }
  const active =
    session.activeThreadId !== undefined && seen.has(session.activeThreadId)
      ? session.activeThreadId
      : (threads.find((thread) => thread.stopped)?.id ?? threads[0]?.id);
  return { session: { ...session, threads: [...threads], activeThreadId: active }, issues: [] };
}

export function selectDebugThread(session: DebugSession, threadId: number): DebugSessionResult {
  if (!session.threads.some((thread) => thread.id === threadId)) {
    return {
      session,
      issues: [{ code: 'unknown-thread', message: `no thread ${threadId} in this session` }],
    };
  }
  const frames = session.framesByThread[threadId] ?? [];
  return {
    session: {
      ...session,
      activeThreadId: threadId,
      activeFrameId: frames.find((frame) => frame.presentationHint !== 'label')?.id,
    },
    issues: [],
  };
}

/** Record a stack trace; only a stopped thread has one. */
export function setStackFrames(
  session: DebugSession,
  threadId: number,
  frames: DebugStackFrame[],
): DebugSessionResult {
  const thread = session.threads.find((entry) => entry.id === threadId);
  if (!thread) {
    return {
      session,
      issues: [{ code: 'unknown-thread', message: `no thread ${threadId} in this session` }],
    };
  }
  if (!thread.stopped) {
    return {
      session,
      issues: [
        { code: 'thread-not-stopped', message: `thread ${threadId} is running; no stack trace` },
      ],
    };
  }
  const activeFrameId =
    session.activeThreadId === threadId
      ? frames.find((frame) => frame.presentationHint !== 'label')?.id
      : session.activeFrameId;
  return {
    session: {
      ...session,
      framesByThread: { ...session.framesByThread, [threadId]: [...frames] },
      activeFrameId,
    },
    issues: [],
  };
}

export function selectStackFrame(session: DebugSession, frameId: number): DebugSessionResult {
  const known = Object.values(session.framesByThread).some((frames) =>
    frames.some((frame) => frame.id === frameId),
  );
  if (!known) {
    return {
      session,
      issues: [{ code: 'unknown-frame', message: `no stack frame ${frameId} in this session` }],
    };
  }
  return { session: { ...session, activeFrameId: frameId }, issues: [] };
}

export function activeStackFrame(session: DebugSession): DebugStackFrame | undefined {
  if (session.activeThreadId === undefined || session.activeFrameId === undefined) return undefined;
  return (session.framesByThread[session.activeThreadId] ?? []).find(
    (frame) => frame.id === session.activeFrameId,
  );
}

/** Editor stack-frame highlight target for the active frame. */
export function stoppedLocation(
  session: DebugSession,
): { source: string; line: number; column: number } | undefined {
  const frame = activeStackFrame(session);
  if (!frame?.source) return undefined;
  return { source: frame.source, line: frame.line, column: frame.column };
}

export function setFrameScopes(
  session: DebugSession,
  frameId: number,
  scopes: DebugScope[],
): DebugSessionResult {
  const known = Object.values(session.framesByThread).some((frames) =>
    frames.some((frame) => frame.id === frameId),
  );
  if (!known) {
    return {
      session,
      issues: [{ code: 'unknown-frame', message: `no stack frame ${frameId} in this session` }],
    };
  }
  return {
    session: { ...session, scopesByFrame: { ...session.scopesByFrame, [frameId]: [...scopes] } },
    issues: [],
  };
}

/** Record the children of one variablesReference (scope or variable). */
export function setVariables(
  session: DebugSession,
  variablesReference: number,
  variables: DebugVariable[],
): DebugSessionResult {
  if (!Number.isInteger(variablesReference) || variablesReference < 1) {
    return {
      session,
      issues: [
        {
          code: 'invalid-variables-reference',
          message: `variablesReference must be a positive integer, got ${variablesReference}`,
        },
      ],
    };
  }
  const seen = new Set<string>();
  for (const variable of variables) {
    if (seen.has(variable.name)) {
      return {
        session,
        issues: [
          {
            code: 'duplicate-variable',
            message: `duplicate variable "${variable.name}" under reference ${variablesReference}`,
          },
        ],
      };
    }
    seen.add(variable.name);
  }
  return {
    session: {
      ...session,
      variablesByReference: {
        ...session.variablesByReference,
        [variablesReference]: [...variables],
      },
    },
    issues: [],
  };
}

export interface DebugVariableRow {
  variable: DebugVariable;
  depth: number;
  expandable: boolean;
  expanded: boolean;
}

/**
 * Flatten one variables tree for the Variables view, honouring the
 * expanded-reference set. A reference already on the current path is
 * shown collapsed, so a self-referential object cannot loop forever.
 */
export function variableTreeRows(
  session: DebugSession,
  variablesReference: number,
  expanded: ReadonlySet<number>,
): DebugVariableRow[] {
  const rows: DebugVariableRow[] = [];
  const walk = (reference: number, depth: number, path: ReadonlySet<number>): void => {
    for (const variable of session.variablesByReference[reference] ?? []) {
      const expandable = variable.variablesReference > 0;
      const isExpanded =
        expandable &&
        expanded.has(variable.variablesReference) &&
        !path.has(variable.variablesReference);
      rows.push({ variable, depth, expandable, expanded: isExpanded });
      if (isExpanded) {
        walk(
          variable.variablesReference,
          depth + 1,
          new Set([...path, variable.variablesReference]),
        );
      }
    }
  };
  walk(variablesReference, 0, new Set([variablesReference]));
  return rows;
}

/**
 * Inline values for one source line: variables of the active frame's
 * scopes whose name appears as a whole word on the line, in order of
 * first appearance, each name once.
 */
export function inlineValuesForLine(
  session: DebugSession,
  lineText: string,
): Array<{ name: string; value: string }> {
  const frame = activeStackFrame(session);
  if (!frame) return [];
  const byName = new Map<string, string>();
  for (const scope of session.scopesByFrame[frame.id] ?? []) {
    for (const variable of session.variablesByReference[scope.variablesReference] ?? []) {
      if (!byName.has(variable.name)) byName.set(variable.name, variable.value);
    }
  }
  const found: Array<{ name: string; value: string }> = [];
  for (const match of lineText.matchAll(/[A-Za-z_$][A-Za-z0-9_$]*/g)) {
    const value = byName.get(match[0]);
    if (value !== undefined && !found.some((entry) => entry.name === match[0])) {
      found.push({ name: match[0], value });
    }
  }
  return found;
}

export function addWatchExpression(
  session: DebugSession,
  id: string,
  expression: string,
): DebugSessionResult {
  const trimmed = expression.trim();
  if (!trimmed) {
    return {
      session,
      issues: [{ code: 'empty-watch-expression', message: 'watch expression is empty' }],
    };
  }
  if (session.watch.some((entry) => entry.expression === trimmed)) {
    return {
      session,
      issues: [{ code: 'duplicate-watch-expression', message: `already watching "${trimmed}"` }],
    };
  }
  return {
    session: { ...session, watch: [...session.watch, { id, expression: trimmed }] },
    issues: [],
  };
}

export function removeWatchExpression(session: DebugSession, id: string): DebugSessionResult {
  if (!session.watch.some((entry) => entry.id === id)) {
    return {
      session,
      issues: [{ code: 'unknown-watch-expression', message: `no watch expression ${id}` }],
    };
  }
  return {
    session: { ...session, watch: session.watch.filter((entry) => entry.id !== id) },
    issues: [],
  };
}

export function moveWatchExpression(
  session: DebugSession,
  id: string,
  direction: 'up' | 'down',
): DebugSessionResult {
  const index = session.watch.findIndex((entry) => entry.id === id);
  if (index === -1) {
    return {
      session,
      issues: [{ code: 'unknown-watch-expression', message: `no watch expression ${id}` }],
    };
  }
  const target = direction === 'up' ? index - 1 : index + 1;
  if (target < 0 || target >= session.watch.length) return { session, issues: [] };
  const watch = [...session.watch];
  const [moved] = watch.splice(index, 1);
  if (moved) watch.splice(target, 0, moved);
  return { session: { ...session, watch }, issues: [] };
}

/** Append one debug-console entry; oldest entries drop past the cap. */
export function appendConsoleEntry(
  session: DebugSession,
  category: DebugConsoleCategory,
  text: string,
  cap = 1000,
): DebugSession {
  const entry: DebugConsoleEntry = { seq: session.nextConsoleSeq, category, text };
  const entries = [...session.consoleEntries, entry];
  return {
    ...session,
    consoleEntries: cap > 0 && entries.length > cap ? entries.slice(entries.length - cap) : entries,
    nextConsoleSeq: session.nextConsoleSeq + 1,
  };
}

export interface DebugReplRequest {
  expression: string;
  frameId: number;
  context: 'repl';
}

/**
 * Begin a debug-console REPL evaluation. Evaluation is scoped to the
 * active frame, so it refuses without a paused session and frame
 * rather than evaluating in a made-up context. The input is recorded
 * in the console either way the adapter answers.
 */
export function beginReplEvaluation(
  session: DebugSession,
  expression: string,
): { session: DebugSession; request?: DebugReplRequest | undefined; issues: DebugSessionIssue[] } {
  const frame = activeStackFrame(session);
  if (session.state !== 'paused' || !frame) {
    return {
      session,
      issues: [
        {
          code: 'repl-without-paused-frame',
          message: 'debug console evaluation needs a paused session with an active frame',
        },
      ],
    };
  }
  return {
    session: appendConsoleEntry(session, 'repl-input', expression),
    request: { expression, frameId: frame.id, context: 'repl' },
    issues: [],
  };
}

export function recordReplOutcome(
  session: DebugSession,
  outcome: { result: string; type?: string | undefined } | { error: string },
): DebugSession {
  if ('error' in outcome) return appendConsoleEntry(session, 'repl-error', outcome.error);
  const text = outcome.type ? `${outcome.result} : ${outcome.type}` : outcome.result;
  return appendConsoleEntry(session, 'repl-result', text);
}

/** Loaded-scripts section: deduplicated by path (or name), name-sorted. */
export function addLoadedScripts(
  session: DebugSession,
  scripts: DebugLoadedScript[],
): DebugSession {
  const byKey = new Map<string, DebugLoadedScript>();
  for (const script of [...session.loadedScripts, ...scripts]) {
    byKey.set(script.path ?? script.name, script);
  }
  return {
    ...session,
    loadedScripts: [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/**
 * Compound `stopAll`: when one member session ends (or is stopped),
 * the other live members of the compound are stopped too. Without
 * stopAll, or for a session outside the group, nothing else stops.
 */
export function compoundSessionsToStop(
  sessions: DebugSession[],
  endedSessionId: string,
  stopAll: boolean,
): string[] {
  if (!stopAll) return [];
  if (!sessions.some((session) => session.id === endedSessionId)) return [];
  return sessions
    .filter(
      (session) =>
        session.id !== endedSessionId &&
        (session.state === 'starting' || session.state === 'running' || session.state === 'paused'),
    )
    .map((session) => session.id);
}
