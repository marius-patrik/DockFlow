import { describe, expect, test } from 'bun:test';
import { createRateLimiter } from '../../../packages/server/src/create-rate-limiter';
import { mcpActor } from '../../../packages/server/src/mcp/mcp-actor';
import {
  NOTIFY_PAYLOAD_MAX_BYTES,
  notifyPayload,
} from '../../../packages/server/src/notify-payload';

/**
 * database.md §22: rate-limit counters outside the main tables, MCP
 * write audit actor identity, and NOTIFY wake-up payloads bounded to
 * ids under the 8,000-byte Postgres limit.
 */
describe('rate limiter (§22)', () => {
  test('allows up to the limit, then refuses with a retry delay, then refills', () => {
    let now = 0;
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: () => now });
    expect(limiter.take('token:a')).toEqual({ allowed: true });
    expect(limiter.take('token:a')).toEqual({ allowed: true });
    const refused = limiter.take('token:a');
    expect(refused.allowed).toBe(false);
    if (!refused.allowed) expect(refused.retryAfterMs).toBe(500);
    // A different actor has its own bucket.
    expect(limiter.take('token:b')).toEqual({ allowed: true });
    now = 500;
    expect(limiter.take('token:a')).toEqual({ allowed: true });
  });
});

describe('mcp actor (§22)', () => {
  test('token sessions audit as token with the token id', () => {
    expect(mcpActor({ user: { id: 'user-1' }, session: { id: 'mcp-token:tok-42' } })).toEqual({
      actorType: 'token',
      actorId: 'tok-42',
      userId: 'user-1',
    });
  });

  test('interactive sessions audit as the user; anonymous has no actor', () => {
    expect(mcpActor({ user: { id: 'user-1' }, session: { id: 'sess-1' } })).toEqual({
      actorType: 'user',
      actorId: 'user-1',
      userId: 'user-1',
    });
    expect(mcpActor(null)).toBeNull();
  });
});

describe('notify payload (§22)', () => {
  test('ids pass through; oversized payloads throw before the notify', () => {
    expect(notifyPayload('settings:v1:ws:ws-9:user-1:self')).toBe(
      'settings:v1:ws:ws-9:user-1:self',
    );
    expect(() => notifyPayload('x'.repeat(NOTIFY_PAYLOAD_MAX_BYTES))).toThrow(
      'wake-up pokes carry ids only',
    );
  });
});
