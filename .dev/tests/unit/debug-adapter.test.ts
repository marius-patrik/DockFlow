import { describe, expect, test } from 'bun:test';
import {
  applyDapResponse,
  buildDapRequest,
  createDapClient,
  DapFrameDecoder,
  dapCommandSupported,
  dapHandshakePlan,
  disconnectArgs,
  encodeDapMessage,
  evaluateArgs,
  initializeArgs,
  isKnownDapEvent,
  launchArgs,
  parseBreakpointResults,
  parseEvaluate,
  parseScopes,
  parseStackTrace,
  parseThreads,
  parseVariables,
  scopesArgs,
  setBreakpointsArgs,
  setExceptionBreakpointsArgs,
  setFunctionBreakpointsArgs,
  stackTraceArgs,
  threadArgs,
  validateDapMessage,
  variablesArgs,
  type DapCapabilities,
  type DapResponse,
} from '../../../packages/client/src/lib/debug-adapter';
import type { Breakpoint } from '../../../packages/client/src/lib/debug-breakpoints';

const caps: DapCapabilities = {
  supportsConfigurationDoneRequest: true,
  supportsFunctionBreakpoints: true,
  supportsConditionalBreakpoints: true,
  supportsHitConditionalBreakpoints: true,
  supportsLogPoints: true,
  supportsDataBreakpoints: true,
  exceptionBreakpointFilters: [
    { filter: 'uncaught', label: 'Uncaught Exceptions', default: true },
    { filter: 'caught', label: 'Caught Exceptions' },
  ],
};

const line = (id: string, source: string, at: number, extra?: Partial<Breakpoint>): Breakpoint => ({
  id,
  kind: 'line',
  enabled: true,
  source,
  line: at,
  ...extra,
});

describe('debug adapter protocol engine (PLAN 48)', () => {
  test('framing round-trips, Content-Length counts UTF-8 bytes', () => {
    const frame = encodeDapMessage({
      seq: 1,
      type: 'event',
      event: 'output',
      body: { output: 'příliš žluťoučký\n' },
    });
    const declared = Number(/Content-Length: (\d+)/.exec(frame)?.[1]);
    expect(declared).toBe(new TextEncoder().encode(frame.split('\r\n\r\n')[1] ?? '').length);
    const decoded = new DapFrameDecoder().push(frame);
    expect(decoded.issues).toEqual([]);
    expect(decoded.messages).toEqual([
      { seq: 1, type: 'event', event: 'output', body: { output: 'příliš žluťoučký\n' } },
    ]);
  });

  test('decoder reassembles split headers, split bodies and batched frames', () => {
    const a = encodeDapMessage({ seq: 1, type: 'request', command: 'threads' });
    const b = encodeDapMessage({ seq: 2, type: 'event', event: 'initialized' });
    const wire = a + b;
    const decoder = new DapFrameDecoder();
    const seen: string[] = [];
    for (const ch of wire) {
      for (const message of decoder.push(ch).messages) {
        seen.push(message.type === 'event' ? message.event : message.command);
      }
    }
    expect(seen).toEqual(['threads', 'initialized']);
    expect(decoder.pendingBytes).toBe(0);
  });

  test('malformed frames and messages are named issues', () => {
    expect(new DapFrameDecoder().push('Content-Length: nope\r\n\r\n{}').issues[0]?.code).toBe(
      'invalid-content-length',
    );
    expect(new DapFrameDecoder().push('Content-Length: 5\r\n\r\n{oops').issues[0]?.code).toBe(
      'invalid-json',
    );
    expect(validateDapMessage({ seq: 0, type: 'request', command: 'x' }).issues[0]?.code).toBe(
      'invalid-seq',
    );
    expect(validateDapMessage({ seq: 1, type: 'response', command: 'x' }).issues.map((i) => i.code)).toEqual([
      'missing-request-seq',
      'invalid-message',
    ]);
    expect(validateDapMessage({ seq: 1, type: 'event' }).issues[0]?.code).toBe('missing-event');
  });

  test('request/response correlation, initialize captures capabilities', () => {
    let state = createDapClient();
    const init = buildDapRequest(state, 'initialize', initializeArgs('node').arguments);
    expect(init.request?.seq).toBe(1);
    expect(init.frame).toContain('"command":"initialize"');
    state = init.state;
    const applied = applyDapResponse(state, {
      seq: 1,
      type: 'response',
      request_seq: 1,
      command: 'initialize',
      success: true,
      body: { ...caps },
    });
    expect(applied.command).toBe('initialize');
    expect(applied.state.capabilities?.supportsLogPoints).toBe(true);
    state = applied.state;

    // Unsupported gated command refused by name; core command allowed.
    expect(buildDapRequest(state, 'stepBack').issues[0]?.code).toBe('unsupported-command');
    const threads = buildDapRequest(state, 'threads');
    expect(threads.request?.seq).toBe(2);
    state = threads.state;

    const unknown = applyDapResponse(state, {
      seq: 9,
      type: 'response',
      request_seq: 99,
      command: 'threads',
      success: true,
    });
    expect(unknown.issues[0]?.code).toBe('unknown-response');

    const done = applyDapResponse(state, {
      seq: 2,
      type: 'response',
      request_seq: 2,
      command: 'threads',
      success: true,
    });
    expect(done.command).toBe('threads');
    const again = applyDapResponse(done.state, {
      seq: 3,
      type: 'response',
      request_seq: 2,
      command: 'threads',
      success: true,
    });
    expect(again.issues[0]?.code).toBe('duplicate-response');
  });

  test('capability gating: core always, gated by flag, unknown refused', () => {
    expect(dapCommandSupported({}, 'continue')).toBe(true);
    expect(dapCommandSupported({}, 'configurationDone')).toBe(false);
    expect(dapCommandSupported(caps, 'configurationDone')).toBe(true);
    expect(dapCommandSupported(caps, 'teleport')).toBe(false);
  });

  test('handshake plan follows advertised capabilities and breakpoint kinds', () => {
    const bps: Breakpoint[] = [
      line('a', 'src/main.ts', 1),
      { id: 'b', kind: 'function', enabled: true, functionName: 'main' },
      { id: 'c', kind: 'exception', enabled: true, exceptionFilters: ['uncaught'] },
      { id: 'd', kind: 'data', enabled: true, dataId: 'x' },
    ];
    expect(dapHandshakePlan(caps, 'launch', bps)).toEqual([
      'initialize',
      'launch',
      'setBreakpoints',
      'setFunctionBreakpoints',
      'setExceptionBreakpoints',
      'setDataBreakpoints',
      'configurationDone',
    ]);
    expect(dapHandshakePlan({}, 'attach', bps)).toEqual([
      'initialize',
      'attach',
      'setBreakpoints',
      'setExceptionBreakpoints',
    ]);
  });

  test('setBreakpoints groups by source, sorts lines, gates fields by capability', () => {
    const results = setBreakpointsArgs(
      [
        line('a', 'src/b.ts', 10, { condition: 'x>1', hitCondition: '>=2', logMessage: 'x={x}' }),
        line('b', 'src/a.ts', 5),
        line('c', 'src/b.ts', 2),
        { ...line('d', 'src/a.ts', 9), enabled: false },
      ],
      caps,
    );
    expect(results.map((r) => (r.arguments?.source as { path: string }).path)).toEqual([
      'src/a.ts',
      'src/b.ts',
    ]);
    expect(results[1]?.arguments?.breakpoints).toEqual([
      { line: 2 },
      { line: 10, condition: 'x>1', hitCondition: '>=2', logMessage: 'x={x}' },
    ]);
    const refused = setBreakpointsArgs([line('a', 'src/b.ts', 10, { logMessage: 'hi' })], {});
    expect(refused[0]?.arguments).toBeUndefined();
    expect(refused[0]?.issues[0]?.message).toContain('supportsLogPoints');
  });

  test('function/exception breakpoint args validate against the adapter', () => {
    expect(
      setFunctionBreakpointsArgs([
        { id: 'f', kind: 'function', enabled: true, functionName: 'main', condition: 'n>0' },
      ]).arguments,
    ).toEqual({ breakpoints: [{ name: 'main', condition: 'n>0' }] });
    expect(
      setExceptionBreakpointsArgs(
        [{ id: 'e', kind: 'exception', enabled: true, exceptionFilters: ['uncaught', 'uncaught'] }],
        caps,
      ).arguments,
    ).toEqual({ filters: ['uncaught'] });
    expect(
      setExceptionBreakpointsArgs(
        [{ id: 'e', kind: 'exception', enabled: true, exceptionFilters: ['everything'] }],
        caps,
      ).issues[0]?.message,
    ).toContain('everything');
  });

  test('argument builders validate ids and expressions', () => {
    expect(threadArgs('continue', 1).arguments).toEqual({ threadId: 1, singleThread: false });
    expect(threadArgs('next', 0).issues[0]?.code).toBe('invalid-argument');
    expect(stackTraceArgs(1, 0, 20).arguments).toEqual({ threadId: 1, startFrame: 0, levels: 20 });
    expect(scopesArgs(-1).issues[0]?.code).toBe('invalid-argument');
    expect(variablesArgs(100, 0, 50, 'indexed').arguments).toEqual({
      variablesReference: 100,
      start: 0,
      count: 50,
      filter: 'indexed',
    });
    expect(variablesArgs(100, 0).issues[0]?.message).toContain('together');
    expect(evaluateArgs('x + 1', 7, 'watch').arguments).toEqual({
      expression: 'x + 1',
      frameId: 7,
      context: 'watch',
    });
    expect(evaluateArgs('  ').issues[0]?.code).toBe('invalid-argument');
    expect(disconnectArgs(false, true).arguments).toEqual({
      restart: false,
      terminateDebuggee: true,
      suspendDebuggee: false,
    });
    expect(launchArgs({ name: 'Run', type: 'node', request: 'launch', program: 'a.js' }, 'launch').arguments).toEqual({
      type: 'node',
      request: 'launch',
      program: 'a.js',
      noDebug: false,
    });
    expect(launchArgs({ type: 'node', request: 'attach' }, 'launch').issues[0]?.code).toBe(
      'invalid-argument',
    );
  });

  test('response body parsers map exact shapes and name malformed entries', () => {
    const response = (command: string, body: Record<string, unknown>): DapResponse => ({
      seq: 1,
      type: 'response',
      request_seq: 1,
      command,
      success: true,
      body,
    });
    expect(parseThreads(response('threads', { threads: [{ id: 1, name: 'main' }] })).items).toEqual([
      { id: 1, name: 'main' },
    ]);
    const trace = parseStackTrace(
      response('stackTrace', {
        totalFrames: 2,
        stackFrames: [
          { id: 7, name: 'main', source: { path: 'src/main.ts' }, line: 42, column: 3 },
          { id: 'junk' },
        ],
      }),
    );
    expect(trace.items).toEqual([
      { id: 7, name: 'main', sourcePath: 'src/main.ts', line: 42, column: 3 },
    ]);
    expect(trace.totalFrames).toBe(2);
    expect(trace.issues[0]?.message).toContain('stackFrames[1]');
    expect(
      parseScopes(response('scopes', { scopes: [{ name: 'Locals', variablesReference: 5 }] })).items,
    ).toEqual([{ name: 'Locals', variablesReference: 5, expensive: false }]);
    expect(
      parseVariables(
        response('variables', {
          variables: [{ name: 'x', value: '42', type: 'number', variablesReference: 0 }],
        }),
      ).items,
    ).toEqual([{ name: 'x', value: '42', type: 'number', variablesReference: 0 }]);
    expect(
      parseBreakpointResults(
        response('setBreakpoints', { breakpoints: [{ verified: true, line: 10 }] }),
      ).items,
    ).toEqual([{ verified: true, line: 10, message: undefined }]);
    expect(parseEvaluate(response('evaluate', { result: '42', variablesReference: 0 }))).toEqual({
      result: '42',
      type: undefined,
      variablesReference: 0,
      issues: [],
    });
    const failed = parseThreads({
      seq: 1,
      type: 'response',
      request_seq: 1,
      command: 'threads',
      success: false,
      message: 'not stopped',
    });
    expect(failed.issues[0]?.message).toContain('not stopped');
    expect(isKnownDapEvent('stopped')).toBe(true);
    expect(isKnownDapEvent('customThing')).toBe(false);
  });
});
