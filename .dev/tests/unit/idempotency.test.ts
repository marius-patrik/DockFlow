import { describe, expect, test } from 'bun:test';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { idempotencyKeys } from '../../../packages/client/src/db/idempotency-schema';
import {
  decideIdempotency,
  hashIdempotentRequest,
  idempotencyExpiry,
  sweepExpiredIdempotencyKeys,
  validateIdempotencyClaim,
} from '../../../packages/server/src/idempotency';

const hash = hashIdempotentRequest('{"a":1}');
const claim = { actorId: 'user-1', key: 'req-1', requestHash: hash };
const future = new Date(Date.now() + 60_000);

describe('idempotency decision', () => {
  test('no stored row proceeds; completed same-hash replays', () => {
    expect(decideIdempotency(claim, null)).toEqual({ kind: 'proceed' });
    expect(
      decideIdempotency(claim, {
        requestHash: hash,
        status: 'completed',
        response: { ok: true },
        expiresAt: future,
      }),
    ).toEqual({ kind: 'replay', response: { ok: true } });
  });

  test('hash mismatch conflicts; in-flight never replays; expired proceeds', () => {
    const other = hashIdempotentRequest('{"a":2}');
    expect(
      decideIdempotency(claim, {
        requestHash: other,
        status: 'completed',
        response: {},
        expiresAt: future,
      }),
    ).toEqual({ kind: 'conflict' });
    expect(
      decideIdempotency(claim, {
        requestHash: hash,
        status: 'in_progress',
        response: null,
        expiresAt: future,
      }),
    ).toEqual({ kind: 'in_progress' });
    expect(
      decideIdempotency(claim, {
        requestHash: other,
        status: 'completed',
        response: {},
        expiresAt: new Date(Date.now() - 1),
      }),
    ).toEqual({ kind: 'proceed' });
  });

  test('validation is fail-closed', () => {
    expect(() => validateIdempotencyClaim({ ...claim, actorId: ' ' })).toThrow();
    expect(() => validateIdempotencyClaim({ ...claim, key: '' })).toThrow();
    expect(() => validateIdempotencyClaim({ ...claim, key: 'x'.repeat(256) })).toThrow();
    expect(() => validateIdempotencyClaim({ ...claim, requestHash: 'nope' })).toThrow();
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(idempotencyExpiry(new Date(0)).getTime()).toBe(24 * 60 * 60 * 1000);
  });

  test('expiry sweep validates batching before touching the database', async () => {
    const db = {} as never;
    await expect(sweepExpiredIdempotencyKeys(db, { batchSize: 0 })).rejects.toThrow('batchSize');
    await expect(sweepExpiredIdempotencyKeys(db, { maxBatches: -1 })).rejects.toThrow('maxBatches');
  });

  test('schema shape: composite PK, expiry index, checks', () => {
    const config = getTableConfig(idempotencyKeys);
    expect(config.name).toBe('idempotency_keys');
    expect(config.primaryKeys[0]?.columns.map((c) => c.name)).toEqual(['actor_id', 'key']);
    expect(config.indexes.map((i) => i.config.name)).toContain('idempotency_keys_expires_idx');
    expect(config.checks.length).toBeGreaterThanOrEqual(5);
  });
});
