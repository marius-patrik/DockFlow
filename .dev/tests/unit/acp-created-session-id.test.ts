import { describe, expect, test } from 'bun:test';
import { createdSessionId } from '../../../packages/server/src/acp/created-session-id';

describe('createdSessionId', () => {
  test('returns the session id from a session/new response', () => {
    expect(createdSessionId({ sessionId: 'sess-1' })).toBe('sess-1');
    expect(createdSessionId({ sessionId: 'sess-2', modes: [] })).toBe('sess-2');
  });

  test('rejects responses without a non-empty string session id', () => {
    const invalid: unknown[] = [
      null,
      undefined,
      'sess-1',
      42,
      [],
      {},
      { sessionId: '' },
      { sessionId: null },
      { sessionId: 42 },
    ];
    for (const created of invalid) {
      expect(() => createdSessionId(created)).toThrow(
        'Agent did not return a session id from session/new',
      );
    }
  });
});
