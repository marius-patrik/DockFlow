import { describe, expect, test } from 'bun:test';
import {
  buildErrorResponse,
  createDapCorrelation,
  createDapDecoder,
  createSeqAllocator,
  type DapEvent,
  type DapRequest,
  type DapResponse,
  encodeDapMessage,
  formatDapErrorMessage,
  isReverseRequest,
  validateDapMessage,
} from '../../../packages/client/src/lib/debug-adapter-protocol';

const request: DapRequest = {
  seq: 1,
  type: 'request',
  command: 'initialize',
  arguments: { adapterID: 'node' },
};
const response: DapResponse = {
  seq: 1,
  type: 'response',
  request_seq: 1,
  command: 'initialize',
  success: true,
  body: { supportsConfigurationDoneRequest: true },
};
const event: DapEvent = { seq: 2, type: 'event', event: 'initialized' };

describe('debug adapter protocol (PLAN 45)', () => {
  test('encode frames with byte-length header and round-trips', () => {
    const framed = encodeDapMessage(request);
    const text = new TextDecoder().decode(framed);
    const body = JSON.stringify(request);
    expect(text).toBe(`Content-Length: ${body.length}\r\n\r\n${body}`);
    const decoder = createDapDecoder();
    expect(decoder.push(framed)).toEqual({ messages: [request], issues: [] });
    expect(decoder.pendingBytes()).toBe(0);
  });

  test('content-length counts UTF-8 bytes, not characters', () => {
    const unicode: DapEvent = { seq: 3, type: 'event', event: 'output', body: { output: 'čau ✓' } };
    const framed = encodeDapMessage(unicode);
    const header = new TextDecoder().decode(framed.subarray(0, framed.indexOf(0x7b)));
    const declared = Number(/Content-Length: (\d+)/.exec(header)?.[1]);
    expect(declared).toBe(new TextEncoder().encode(JSON.stringify(unicode)).byteLength);
    expect(declared).toBeGreaterThan(JSON.stringify(unicode).length);
    expect(createDapDecoder().push(framed).messages).toEqual([unicode]);
  });

  test('decoder reassembles frames split at every byte boundary', () => {
    const framed = encodeDapMessage(response);
    for (let split = 0; split <= framed.byteLength; split += 1) {
      const decoder = createDapDecoder();
      const first = decoder.push(framed.subarray(0, split));
      const second = decoder.push(framed.subarray(split));
      expect([...first.messages, ...second.messages]).toEqual([response]);
      expect([...first.issues, ...second.issues]).toEqual([]);
    }
  });

  test('decoder splits coalesced frames and keeps partial tail pending', () => {
    const decoder = createDapDecoder();
    const both = new Uint8Array([...encodeDapMessage(request), ...encodeDapMessage(event)]);
    const partialEvent = encodeDapMessage({ seq: 4, type: 'event', event: 'stopped' });
    const chunk = new Uint8Array([...both, ...partialEvent.subarray(0, 10)]);
    const result = decoder.push(chunk);
    expect(result.messages).toEqual([request, event]);
    expect(decoder.pendingBytes()).toBe(10);
    expect(decoder.push(partialEvent.subarray(10)).messages).toEqual([
      { seq: 4, type: 'event', event: 'stopped' },
    ]);
  });

  test('header names are case-insensitive and extra headers are ignored', () => {
    const body = JSON.stringify(event);
    const wire = `content-type: application/vscode-jsonrpc; charset=utf-8\r\nCONTENT-LENGTH: ${body.length}\r\n\r\n${body}`;
    expect(createDapDecoder().push(wire)).toEqual({ messages: [event], issues: [] });
  });

  test('invalid JSON frame is dropped by name, next frame still decodes', () => {
    const bad = 'Content-Length: 5\r\n\r\n{nope';
    const decoder = createDapDecoder();
    const result = decoder.push(
      new Uint8Array([...new TextEncoder().encode(bad), ...encodeDapMessage(event)]),
    );
    expect(result.messages).toEqual([event]);
    expect(result.issues.map((entry) => entry.code)).toEqual(['invalid-json']);
  });

  test('header without content-length fails closed and clears the buffer', () => {
    const decoder = createDapDecoder();
    const result = decoder.push('Content-Type: text/plain\r\n\r\n{}');
    expect(result.messages).toEqual([]);
    expect(result.issues.map((entry) => entry.code)).toEqual(['missing-content-length']);
    expect(decoder.pendingBytes()).toBe(0);
    // A fresh valid frame after the failure decodes normally.
    expect(decoder.push(encodeDapMessage(event)).messages).toEqual([event]);
  });

  test('validate names every malformed shape', () => {
    expect(validateDapMessage(null).issues.map((entry) => entry.code)).toEqual(['not-an-object']);
    expect(
      validateDapMessage({ seq: 0, type: 'request', command: 'x' }).issues.map((e) => e.code),
    ).toEqual(['invalid-seq']);
    expect(validateDapMessage({ seq: 1, type: 'request' }).issues.map((e) => e.code)).toEqual([
      'missing-command',
    ]);
    expect(
      validateDapMessage({ seq: 1, type: 'response', command: 'x' }).issues.map((e) => e.code),
    ).toEqual(['invalid-request-seq', 'missing-success']);
    expect(
      validateDapMessage({ seq: 1, type: 'event', event: ' ' }).issues.map((e) => e.code),
    ).toEqual(['missing-event']);
    expect(validateDapMessage({ seq: 1, type: 'notification' }).issues.map((e) => e.code)).toEqual([
      'unknown-type',
    ]);
    // Unknown extra fields are tolerated, not errors.
    expect(validateDapMessage({ ...event, future: true }).message).toEqual(event);
  });

  test('seq allocator starts at 1 and strictly increases', () => {
    const allocator = createSeqAllocator();
    expect([allocator.next(), allocator.next(), allocator.peek(), allocator.next()]).toEqual([
      1, 2, 3, 3,
    ]);
    expect(createSeqAllocator(0).next()).toBe(1);
  });

  test('correlation matches by request_seq with latency, once only', () => {
    const correlation = createDapCorrelation();
    expect(correlation.register(request, 1000)).toEqual([]);
    expect(correlation.register(request, 1001).map((e) => e.code)).toEqual(['duplicate-seq']);
    const resolved = correlation.resolve(response, 1250);
    expect(resolved.request).toEqual({ seq: 1, command: 'initialize', sentAt: 1000 });
    expect(resolved.issues).toEqual([]);
    if (resolved.request) expect(resolved.latencyMs).toBe(250);
    // Second answer to the same request is a named issue, not a re-match.
    expect(correlation.resolve(response, 1300).issues.map((e) => e.code)).toEqual([
      'unknown-request-seq',
    ]);
    expect(correlation.pending()).toEqual([]);
  });

  test('correlation refuses command mismatch and expires/drains pending', () => {
    const correlation = createDapCorrelation();
    correlation.register({ seq: 1, type: 'request', command: 'launch' }, 0);
    correlation.register({ seq: 2, type: 'request', command: 'threads' }, 500);
    correlation.register({ seq: 3, type: 'request', command: 'stackTrace' }, 900);
    const mismatch = correlation.resolve(
      { seq: 9, type: 'response', request_seq: 1, command: 'attach', success: true },
      1000,
    );
    expect(mismatch.request).toBeNull();
    expect(mismatch.issues.map((e) => e.code)).toEqual(['command-mismatch']);
    expect(correlation.expire(1600, 1000).map((entry) => entry.seq)).toEqual([2]);
    expect(correlation.pending().map((entry) => entry.seq)).toEqual([3]);
    expect(correlation.drain().map((entry) => entry.seq)).toEqual([3]);
    expect(correlation.pending()).toEqual([]);
  });

  test('reverse requests are recognised, ordinary requests are not', () => {
    expect(isReverseRequest({ seq: 1, type: 'request', command: 'runInTerminal' })).toBe(true);
    expect(isReverseRequest({ seq: 1, type: 'request', command: 'startDebugging' })).toBe(true);
    expect(isReverseRequest(request)).toBe(false);
    expect(isReverseRequest(event)).toBe(false);
  });

  test('error responses substitute format variables, unknown stay literal', () => {
    expect(formatDapErrorMessage('cannot {action} {target}', { action: 'launch' })).toBe(
      'cannot launch {target}',
    );
    const built = buildErrorResponse({
      seq: 7,
      request: { seq: 5, type: 'request', command: 'launch' },
      message: 'adapter missing',
      format: 'adapter {id} missing',
      variables: { id: 'node' },
    });
    expect(built).toEqual({
      seq: 7,
      type: 'response',
      request_seq: 5,
      command: 'launch',
      success: false,
      message: 'adapter node missing',
      body: {
        error: {
          id: 5,
          format: 'adapter {id} missing',
          variables: { id: 'node' },
          showUser: true,
        },
      },
    });
    expect(validateDapMessage(built).message).toEqual(built);
  });
});
