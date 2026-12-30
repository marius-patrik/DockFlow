import { describe, expect, test } from 'bun:test';
import { resolveRequestId, withRequestIdHeader } from '../../../packages/server/src/request-id';
import { trpcErrorLogLine } from '../../../packages/server/src/trpc-error-log';

/**
 * PLAN row 16 (database.md §21): request_id propagated into
 * audit/outbox/logs. The id is resolved once at the HTTP boundary;
 * a caller token is kept, anything unsafe to log/store is replaced
 * with a minted id, and the tRPC error log line carries it.
 */
describe('resolveRequestId (§21)', () => {
  test('keeps a plain caller token', () => {
    expect(resolveRequestId('req-123_ABC.def', () => 'minted')).toBe('req-123_ABC.def');
    expect(resolveRequestId('  req-1  ', () => 'minted')).toBe('req-1');
  });

  test('mints when the header is absent or empty', () => {
    expect(resolveRequestId(null, () => 'minted')).toBe('minted');
    expect(resolveRequestId(undefined, () => 'minted')).toBe('minted');
    expect(resolveRequestId('   ', () => 'minted')).toBe('minted');
  });

  test('mints instead of echoing log-injection or oversized headers', () => {
    for (const hostile of [
      'abc\nFAKE LOG LINE',
      'abc def',
      'abc;drop',
      '-leading-dash',
      'x'.repeat(129),
      'a/b',
    ]) {
      expect(resolveRequestId(hostile, () => 'minted')).toBe('minted');
    }
  });

  test('default mint produces distinct ids', () => {
    const first = resolveRequestId(null);
    const second = resolveRequestId(null);
    expect(first.length).toBeGreaterThan(0);
    expect(first).not.toBe(second);
  });
});

describe('trpcErrorLogLine request_id (§21)', () => {
  test('internal error line carries the resolved request id', () => {
    expect(
      trpcErrorLogLine({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'boom',
        path: 'settings.get',
        type: 'query',
        requestId: 'req-42',
      }),
    ).toBe('tRPC query settings.get failed: boom request_id=req-42');
  });

  test('line without a request id is unchanged', () => {
    expect(
      trpcErrorLogLine({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'boom',
        path: 'settings.get',
        type: 'query',
      }),
    ).toBe('tRPC query settings.get failed: boom');
  });
});

describe('withRequestIdHeader (§21 response echo)', () => {
  test('echoes the resolved id, preserving status and body', async () => {
    const echoed = withRequestIdHeader(
      Response.json({ ok: true }, { status: 201, headers: { 'x-other': 'kept' } }),
      'req-42',
    );
    expect(echoed.status).toBe(201);
    expect(echoed.headers.get('x-request-id')).toBe('req-42');
    expect(echoed.headers.get('x-other')).toBe('kept');
    expect(await echoed.json()).toEqual({ ok: true });
  });

  test('overwrites a stale downstream header with the resolved id', () => {
    const echoed = withRequestIdHeader(
      new Response(null, { headers: { 'x-request-id': 'stale' } }),
      'req-43',
    );
    expect(echoed.headers.get('x-request-id')).toBe('req-43');
  });
});
