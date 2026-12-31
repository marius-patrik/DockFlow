import { describe, expect, test } from 'bun:test';
import {
  type DapMessage,
  DapRequestTracker,
  DapSession,
  DapStreamDecoder,
  encodeDapMessage,
  parseDapCapabilities,
  planReverseRequest,
  renderDapError,
  validateDapMessage,
} from '../../../packages/client/src/lib/debug-adapter-protocol';

const stopped: DapMessage = {
  seq: 7,
  type: 'event',
  event: 'stopped',
  body: { reason: 'breakpoint', threadId: 1 },
};

describe('encodeDapMessage', () => {
  test('Content-Length is the UTF-8 byte length, not string length', () => {
    const frame = new TextDecoder().decode(
      encodeDapMessage({ seq: 1, type: 'event', event: 'output', body: { output: 'čau ☃' } }),
    );
    const [header = '', body = ''] = frame.split('\r\n\r\n');
    const declared = Number(/Content-Length: (\d+)/.exec(header)?.[1]);
    expect(declared).toBe(new TextEncoder().encode(body).length);
    expect(declared).toBeGreaterThan(body.length);
  });
});

describe('DapStreamDecoder', () => {
  test('round-trips a frame fed one byte at a time', () => {
    const decoder = new DapStreamDecoder();
    const frame = encodeDapMessage(stopped);
    const messages: DapMessage[] = [];
    for (const byte of frame) {
      const result = decoder.push(new Uint8Array([byte]));
      expect(result.issues).toEqual([]);
      messages.push(...result.messages);
    }
    expect(messages).toEqual([stopped]);
    expect(decoder.pendingBytes).toBe(0);
  });

  test('splits two frames arriving in one chunk, keeps a partial third', () => {
    const decoder = new DapStreamDecoder();
    const a = encodeDapMessage(stopped);
    const b = encodeDapMessage({ seq: 8, type: 'event', event: 'continued' });
    const joined = new Uint8Array(a.length + b.length + 5);
    joined.set(a, 0);
    joined.set(b, a.length);
    joined.set(a.slice(0, 5), a.length + b.length);
    const result = decoder.push(joined);
    expect(result.messages.map((m) => m.seq)).toEqual([7, 8]);
    expect(decoder.pendingBytes).toBe(5);
    const rest = decoder.push(a.slice(5));
    expect(rest.messages.map((m) => m.seq)).toEqual([7]);
  });

  test('a corrupt JSON body is named and skipped; the next frame survives', () => {
    const decoder = new DapStreamDecoder();
    const bad = new TextEncoder().encode('Content-Length: 5\r\n\r\n{nope');
    const good = encodeDapMessage(stopped);
    const joined = new Uint8Array(bad.length + good.length);
    joined.set(bad, 0);
    joined.set(good, bad.length);
    const result = decoder.push(joined);
    expect(result.issues.map((i) => i.code)).toEqual(['invalid-json']);
    expect(result.messages).toEqual([stopped]);
  });

  test('missing Content-Length is refused by name', () => {
    const decoder = new DapStreamDecoder();
    const result = decoder.push(
      'Content-Type: application/vscode-jsonrpc; charset=utf-8\r\n\r\n{}',
    );
    expect(result.messages).toEqual([]);
    expect(result.issues[0]?.code).toBe('missing-content-length');
  });

  test('non-UTF-8 charset is refused by name', () => {
    const decoder = new DapStreamDecoder();
    const result = decoder.push('Content-Length: 2\r\nContent-Type: x; charset=latin1\r\n\r\n{}');
    expect(result.issues[0]?.code).toBe('unsupported-charset');
  });

  test('oversized frame is refused and skipped once fully arrived', () => {
    const decoder = new DapStreamDecoder({ maxMessageBytes: 10 });
    const big = encodeDapMessage(stopped);
    const first = decoder.push(big.slice(0, 30));
    expect(first.messages).toEqual([]);
    const rest = decoder.push(big.slice(30));
    expect(rest.issues.map((i) => i.code)).toEqual(['message-too-large']);
    // Stream still usable afterwards for an in-cap frame.
    const small = new TextEncoder().encode('Content-Length: 2\r\n\r\n{}');
    expect(decoder.push(small).issues[0]?.code).toBe('invalid-message');
  });

  test('structurally invalid message is named, not delivered', () => {
    const decoder = new DapStreamDecoder();
    const body = JSON.stringify({ seq: 0, type: 'event', event: 'stopped' });
    const result = decoder.push(`Content-Length: ${body.length}\r\n\r\n${body}`);
    expect(result.messages).toEqual([]);
    expect(result.issues[0]?.code).toBe('invalid-message');
  });
});

describe('validateDapMessage', () => {
  test('accepts request/response/event shapes', () => {
    expect(validateDapMessage({ seq: 1, type: 'request', command: 'next' }).ok).toBe(true);
    expect(
      validateDapMessage({
        seq: 2,
        type: 'response',
        request_seq: 1,
        command: 'next',
        success: true,
      }).ok,
    ).toBe(true);
    expect(validateDapMessage(stopped).ok).toBe(true);
  });

  test('rejects unknown type, empty command, non-boolean success', () => {
    expect(validateDapMessage({ seq: 1, type: 'ping' }).ok).toBe(false);
    expect(validateDapMessage({ seq: 1, type: 'request', command: '' }).ok).toBe(false);
    expect(
      validateDapMessage({ seq: 1, type: 'response', request_seq: 1, command: 'x', success: 'yes' })
        .ok,
    ).toBe(false);
    expect(validateDapMessage(null).ok).toBe(false);
    expect(validateDapMessage([1]).ok).toBe(false);
  });
});

describe('renderDapError', () => {
  test('substitutes format variables, keeps unknown placeholders visible', () => {
    const text = renderDapError({
      seq: 2,
      type: 'response',
      request_seq: 1,
      command: 'launch',
      success: false,
      message: 'fallback',
      body: {
        error: { id: 1, format: 'Cannot launch {program}: {why}', variables: { program: 'app' } },
      },
    });
    expect(text).toBe('Cannot launch app: {why}');
  });

  test('falls back to message, then a generic line', () => {
    const base = {
      seq: 2,
      type: 'response' as const,
      request_seq: 1,
      command: 'x',
      success: false,
    };
    expect(renderDapError({ ...base, message: 'nope' })).toBe('nope');
    expect(renderDapError(base)).toContain('failed');
  });
});

describe('DapRequestTracker', () => {
  test('allocates increasing seq and resolves by request_seq', () => {
    const tracker = new DapRequestTracker();
    const a = tracker.createRequest('threads');
    const b = tracker.createRequest('stackTrace', { threadId: 1 });
    expect([a.seq, b.seq]).toEqual([1, 2]);
    const resolved = tracker.resolve({
      seq: 9,
      type: 'response',
      request_seq: b.seq,
      command: 'stackTrace',
      success: true,
    });
    expect(resolved.ok).toBe(true);
    expect(tracker.pendingRequests).toEqual([{ seq: 1, command: 'threads' }]);
  });

  test('unknown / double response and command mismatch are named', () => {
    const tracker = new DapRequestTracker();
    const a = tracker.createRequest('threads');
    const wrong = tracker.resolve({
      seq: 9,
      type: 'response',
      request_seq: a.seq,
      command: 'variables',
      success: true,
    });
    expect(wrong.ok).toBe(false);
    if (!wrong.ok) expect(wrong.issue.code).toBe('command-mismatch');
    expect(tracker.pendingRequests).toHaveLength(1);
    const unknown = tracker.resolve({
      seq: 10,
      type: 'response',
      request_seq: 99,
      command: 'threads',
      success: true,
    });
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.issue.code).toBe('unknown-response');
  });

  test('cancel plan only when supported and pending; failAll drains', () => {
    const tracker = new DapRequestTracker();
    const a = tracker.createRequest('evaluate');
    const noCap = parseDapCapabilities({});
    expect(tracker.cancelPlan(a.seq, noCap)).toBeNull();
    const cap = parseDapCapabilities({ supportsCancelRequest: true });
    const cancel = tracker.cancelPlan(a.seq, cap);
    expect(cancel?.command).toBe('cancel');
    expect(cancel?.arguments).toEqual({ requestId: a.seq });
    expect(tracker.cancelPlan(999, cap)).toBeNull();
    expect(tracker.failAll().map((r) => r.command)).toEqual(['evaluate', 'cancel']);
    expect(tracker.pendingRequests).toEqual([]);
  });
});

describe('parseDapCapabilities', () => {
  test('only literal true enables a flag; unknown keys preserved', () => {
    const caps = parseDapCapabilities({
      supportsConfigurationDoneRequest: true,
      supportsStepBack: 'yes',
      exceptionBreakpointFilters: [{ filter: 'uncaught' }],
    });
    expect(caps.supportsConfigurationDoneRequest).toBe(true);
    expect(caps.supportsStepBack).toBe(false);
    expect(caps.extra.exceptionBreakpointFilters).toEqual([{ filter: 'uncaught' }]);
    expect(parseDapCapabilities(undefined).supportsCancelRequest).toBe(false);
  });
});

describe('planReverseRequest', () => {
  test('known reverse requests are served, unknown refused with error response', () => {
    expect(planReverseRequest({ seq: 3, type: 'request', command: 'runInTerminal' }, 10)).toEqual({
      action: 'serve',
      command: 'runInTerminal',
    });
    const refused = planReverseRequest({ seq: 4, type: 'request', command: 'teleport' }, 11);
    expect(refused.action).toBe('refuse');
    if (refused.action === 'refuse') {
      expect(refused.response.success).toBe(false);
      expect(refused.response.request_seq).toBe(4);
      expect(refused.response.seq).toBe(11);
      expect(refused.issue.code).toBe('unsupported-reverse-request');
    }
  });
});

describe('DapSession', () => {
  function toStarting(supportsConfigurationDone: boolean): DapSession {
    const session = new DapSession();
    expect(session.advance({ kind: 'send-initialize' }).send).toEqual(['initialize']);
    session.advance({
      kind: 'initialize-response',
      capabilities: parseDapCapabilities({
        supportsConfigurationDoneRequest: supportsConfigurationDone,
      }),
    });
    expect(session.advance({ kind: 'send-start', mode: 'attach' }).send).toEqual(['attach']);
    return session;
  }

  test('full handshake with configurationDone support', () => {
    const session = toStarting(true);
    const configuring = session.advance({ kind: 'initialized-event' });
    expect(configuring.state).toBe('configuring');
    expect(configuring.send).toEqual(['configurationDone']);
    // Cannot shortcut past the configurationDone response.
    expect(session.markConfigured().issue?.code).toBe('illegal-transition');
    expect(session.advance({ kind: 'configuration-done-response' }).state).toBe('running');
    expect(session.mode).toBe('attach');
    expect(session.advance({ kind: 'terminated-event' }).send).toEqual(['disconnect']);
    expect(session.advance({ kind: 'disconnect' }).state).toBe('disconnected');
  });

  test('without configurationDone support, markConfigured runs the session', () => {
    const session = toStarting(false);
    expect(session.advance({ kind: 'initialized-event' }).send).toEqual([]);
    expect(session.markConfigured().state).toBe('running');
    const exited = session.advance({ kind: 'exited-event', exitCode: 3 });
    expect(exited.state).toBe('terminated');
    expect(exited.exitCode).toBe(3);
  });

  test('out-of-order steps are refused and keep state', () => {
    const session = new DapSession();
    const early = session.advance({ kind: 'send-start', mode: 'launch' });
    expect(early.issue?.code).toBe('illegal-transition');
    expect(session.state).toBe('idle');
    expect(session.advance({ kind: 'initialized-event' }).issue?.code).toBe('illegal-transition');
    expect(session.advance({ kind: 'disconnect' }).state).toBe('disconnected');
    expect(session.advance({ kind: 'disconnect' }).issue?.code).toBe('illegal-transition');
  });
});
