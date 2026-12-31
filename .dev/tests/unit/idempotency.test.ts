import { describe, expect, test } from 'bun:test';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { idempotencyKeys } from '../../../packages/server/src/db/idempotency-schema';
import { decideIdempotency } from '../../../packages/server/src/decide-idempotency';
import { hashIdempotentProcedureRequest } from '../../../packages/server/src/hash-idempotent-procedure-request';
import { hashIdempotentRequest } from '../../../packages/server/src/hash-idempotent-request';
import {
  type IdempotencyClaim,
  IdempotencyConflictError,
  IdempotencyInProgressError,
  IdempotencyReplayUnavailableError,
  type IdempotencyStore,
  type StoredIdempotencyKey,
} from '../../../packages/server/src/idempotency';
import { idempotencyBatchRefusal } from '../../../packages/server/src/idempotency-batch-refusal';
import { idempotencyExpiry } from '../../../packages/server/src/idempotency-expiry';
import { idempotencyRefusalReason } from '../../../packages/server/src/idempotency-refusal-reason';
import { buildToolRegistry } from '../../../packages/server/src/mcp/build-tool-registry';
import { protectedProcedure, publicProcedure, t } from '../../../packages/server/src/procedure';
import { resolveIdempotencyTtlMs } from '../../../packages/server/src/resolve-idempotency-ttl-ms';
import { runIdempotent } from '../../../packages/server/src/run-idempotent';
import { sweepExpiredIdempotencyKeys } from '../../../packages/server/src/sweep-expired-idempotency-keys';
import { validateIdempotencyClaim } from '../../../packages/server/src/validate-idempotency-claim';

const hash = hashIdempotentRequest('{"a":1}');
const WS_A = '11111111-1111-4111-8111-111111111111';
const WS_B = '22222222-2222-4222-8222-222222222222';
const claim = { workspaceId: WS_A, actorId: 'user-1', key: 'req-1', requestHash: hash };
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
    expect(() => validateIdempotencyClaim({ ...claim, workspaceId: ' ' })).toThrow('workspaceId');
    expect(() => validateIdempotencyClaim({ ...claim, workspaceId: 'not-a-uuid' })).toThrow(
      'workspaceId',
    );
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
    expect(config.primaryKeys[0]?.columns.map((c) => c.name)).toEqual([
      'workspace_id',
      'actor_id',
      'key',
    ]);
    const workspaceColumn = config.columns.find((c) => c.name === 'workspace_id');
    expect(workspaceColumn?.notNull).toBe(true);
    expect(config.indexes.map((i) => i.config.name)).toContain('idempotency_keys_expires_idx');
    expect(config.checks.map((check) => check.name)).toEqual([
      'idempotency_keys_status_check',
      'idempotency_keys_actor_check',
      'idempotency_keys_key_check',
      'idempotency_keys_hash_check',
      'idempotency_keys_response_check',
      'idempotency_keys_expiry_check',
      'idempotency_keys_schema_version_positive',
      'idempotency_keys_response_size_cap',
    ]);
  });
});

/** In-memory store with the Postgres store's claim semantics. */
function memoryStore(): IdempotencyStore & { rows: Map<string, StoredIdempotencyKey> } {
  const rows = new Map<string, StoredIdempotencyKey>();
  const id = (workspaceId: string, actorId: string, key: string) =>
    `${workspaceId}\0${actorId}\0${key}`;
  return {
    rows,
    async claim(claim: IdempotencyClaim, expiresAt: Date) {
      const rowId = id(claim.workspaceId, claim.actorId, claim.key);
      if (rows.has(rowId)) return 'exists';
      rows.set(rowId, {
        requestHash: claim.requestHash,
        status: 'in_progress',
        response: null,
        expiresAt,
      });
      return 'claimed';
    },
    async get(workspaceId: string, actorId: string, key: string) {
      return rows.get(id(workspaceId, actorId, key)) ?? null;
    },
    async complete(claim: IdempotencyClaim, response: unknown) {
      const row = rows.get(id(claim.workspaceId, claim.actorId, claim.key));
      if (!row || row.requestHash !== claim.requestHash || row.status !== 'in_progress') {
        return false;
      }
      row.status = 'completed';
      row.response = response;
      return true;
    },
    async release(claim: IdempotencyClaim) {
      const row = rows.get(id(claim.workspaceId, claim.actorId, claim.key));
      if (row?.requestHash === claim.requestHash && row.status === 'in_progress') {
        rows.delete(id(claim.workspaceId, claim.actorId, claim.key));
      }
    },
    async deleteExpired(claim: IdempotencyClaim, now: Date) {
      const row = rows.get(id(claim.workspaceId, claim.actorId, claim.key));
      if (!row || row.expiresAt.getTime() > now.getTime()) return false;
      rows.delete(id(claim.workspaceId, claim.actorId, claim.key));
      return true;
    },
  };
}

const procedureClaim = (actorId: string, key: string, input: unknown, workspaceId = WS_A) => ({
  workspaceId,
  actorId,
  key,
  requestHash: hashIdempotentProcedureRequest('notes.create', input),
});

describe('idempotent execution (API/MCP wiring)', () => {
  test('first call executes and stores; identical replay returns stored result', async () => {
    const store = memoryStore();
    let executions = 0;
    const execute = async () => {
      executions += 1;
      return { id: `note-${executions}`, tags: ['a'] };
    };
    const first = await runIdempotent(
      store,
      procedureClaim('user-1', 'k1', { title: 'x' }),
      execute,
    );
    expect(first).toEqual({ result: { id: 'note-1', tags: ['a'] }, replayed: false });
    // Key order in the input object does not change the request.
    const replay = await runIdempotent(
      store,
      procedureClaim('user-1', 'k1', { title: 'x' }),
      execute,
    );
    expect(replay).toEqual({ result: { id: 'note-1', tags: ['a'] }, replayed: true });
    expect(executions).toBe(1);
  });

  test('same key with a different request is a typed conflict', async () => {
    const store = memoryStore();
    await runIdempotent(store, procedureClaim('user-1', 'k2', { title: 'x' }), async () => 'done');
    await expect(
      runIdempotent(store, procedureClaim('user-1', 'k2', { title: 'y' }), async () => 'again'),
    ).rejects.toBeInstanceOf(IdempotencyConflictError);
  });

  test('keys are scoped per account: another account executes independently', async () => {
    const store = memoryStore();
    const mine = await runIdempotent(
      store,
      procedureClaim('user-1', 'shared-key', { title: 'x' }),
      async () => 'mine',
    );
    const theirs = await runIdempotent(
      store,
      procedureClaim('user-2', 'shared-key', { title: 'y' }),
      async () => 'theirs',
    );
    expect(mine).toEqual({ result: 'mine', replayed: false });
    expect(theirs).toEqual({ result: 'theirs', replayed: false });
  });

  test('keys are scoped per workspace: same actor + key elsewhere executes independently', async () => {
    const store = memoryStore();
    const mine = await runIdempotent(
      store,
      procedureClaim('user-1', 'shared-key', { title: 'x' }, WS_A),
      async () => 'workspace-a',
    );
    // A different request under the same key in another workspace is
    // neither a replay nor a conflict.
    const other = await runIdempotent(
      store,
      procedureClaim('user-1', 'shared-key', { title: 'y' }, WS_B),
      async () => 'workspace-b',
    );
    expect(mine).toEqual({ result: 'workspace-a', replayed: false });
    expect(other).toEqual({ result: 'workspace-b', replayed: false });
    // And each workspace still replays its own stored response.
    const replayA = await runIdempotent(
      store,
      procedureClaim('user-1', 'shared-key', { title: 'x' }, WS_A),
      async () => 'again',
    );
    expect(replayA).toEqual({ result: 'workspace-a', replayed: true });
  });

  test('a failed execution releases the claim so the same key retries', async () => {
    const store = memoryStore();
    await expect(
      runIdempotent(store, procedureClaim('user-1', 'k3', { title: 'x' }), async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    const retry = await runIdempotent(
      store,
      procedureClaim('user-1', 'k3', { title: 'x' }),
      async () => 'recovered',
    );
    expect(retry).toEqual({ result: 'recovered', replayed: false });
  });

  test('an in-flight claim refuses a concurrent duplicate', async () => {
    const store = memoryStore();
    const claim = procedureClaim('user-1', 'k4', { title: 'x' });
    await store.claim(claim, new Date(Date.now() + 60_000));
    await expect(runIdempotent(store, claim, async () => 'second')).rejects.toBeInstanceOf(
      IdempotencyInProgressError,
    );
  });

  test('an expired claim is taken over and executes fresh', async () => {
    const store = memoryStore();
    const now = new Date();
    await runIdempotent(store, procedureClaim('user-1', 'k5', { title: 'x' }), async () => 'old', {
      now: new Date(now.getTime() - 120_000),
      ttlMs: 60_000,
    });
    const fresh = await runIdempotent(
      store,
      procedureClaim('user-1', 'k5', { title: 'y' }),
      async () => 'fresh',
      { now },
    );
    expect(fresh).toEqual({ result: 'fresh', replayed: false });
  });

  test('an oversized response blocks re-execution instead of duplicating', async () => {
    const store = memoryStore();
    const big = 'x'.repeat(1024 * 1024 + 1);
    const first = await runIdempotent(
      store,
      procedureClaim('user-1', 'k6', { title: 'x' }),
      async () => big,
    );
    expect(first.result).toBe(big);
    let executions = 0;
    await expect(
      runIdempotent(store, procedureClaim('user-1', 'k6', { title: 'x' }), async () => {
        executions += 1;
        return big;
      }),
    ).rejects.toBeInstanceOf(IdempotencyReplayUnavailableError);
    expect(executions).toBe(0);
  });

  test('request hash binds path and canonical input; secret paths refuse keys', () => {
    expect(hashIdempotentProcedureRequest('a.b', { x: 1, y: [2, 3] })).toBe(
      hashIdempotentProcedureRequest('a.b', { y: [2, 3], x: 1 }),
    );
    expect(hashIdempotentProcedureRequest('a.b', { x: 1 })).not.toBe(
      hashIdempotentProcedureRequest('a.c', { x: 1 }),
    );
    expect(idempotencyRefusalReason('keychain.getVault')).toContain('never stored for replay');
    expect(idempotencyRefusalReason('mcp.createToken')).toContain('never stored for replay');
    expect(idempotencyRefusalReason('notes.create')).toBeNull();
  });

  test('request hash refuses circular input and invalid Dates by name', () => {
    const cyclic: Record<string, unknown> = { title: 'x' };
    cyclic.self = cyclic;
    expect(() => hashIdempotentProcedureRequest('a.b', cyclic)).toThrow('circular');
    const cyclicArray: unknown[] = ['x'];
    cyclicArray.push(cyclicArray);
    expect(() => hashIdempotentProcedureRequest('a.b', { items: cyclicArray })).toThrow('circular');
    expect(() => hashIdempotentProcedureRequest('a.b', { at: new Date(Number.NaN) })).toThrow(
      'invalid Date',
    );
    // A shared (non-cyclic) reference hashes exactly like its expansion.
    const shared = { x: 1 };
    expect(hashIdempotentProcedureRequest('a.b', { first: shared, second: shared })).toBe(
      hashIdempotentProcedureRequest('a.b', { first: { x: 1 }, second: { x: 1 } }),
    );
  });

  test('replay window is configurable and invalid values fail closed', () => {
    expect(resolveIdempotencyTtlMs({})).toBe(24 * 60 * 60 * 1000);
    expect(resolveIdempotencyTtlMs({ DOCKFLOW_IDEMPOTENCY_TTL_HOURS: '48' })).toBe(
      48 * 60 * 60 * 1000,
    );
    expect(() => resolveIdempotencyTtlMs({ DOCKFLOW_IDEMPOTENCY_TTL_HOURS: '0' })).toThrow(
      'DOCKFLOW_IDEMPOTENCY_TTL_HOURS',
    );
    expect(() => resolveIdempotencyTtlMs({ DOCKFLOW_IDEMPOTENCY_TTL_HOURS: 'soon' })).toThrow(
      'DOCKFLOW_IDEMPOTENCY_TTL_HOURS',
    );
  });

  test('MCP registry advertises _idempotencyKey on mutations and UI writes', () => {
    const router = t.router({
      notes: t.router({
        create: t.procedure.mutation(async () => ({ title: 'x' })),
        list: t.procedure.query(async () => []),
      }),
    });
    const tools = buildToolRegistry(router);
    const create = tools.find((tool) => tool.path === 'notes.create');
    const list = tools.find((tool) => tool.path === 'notes.list');
    const uiOpen = tools.find((tool) => tool.path === 'ui.openPanel');
    expect(Object.keys(create?.inputSchema.shape ?? {})).toContain('_idempotencyKey');
    expect(Object.keys(uiOpen?.inputSchema.shape ?? {})).toContain('_idempotencyKey');
    expect(list?.type).toBe('query');
    expect(create?.description).toContain('_idempotencyKey');
  });
});

describe('idempotency key refusals at the API surface', () => {
  const router = t.router({
    notes: t.router({
      create: protectedProcedure.mutation(async () => 'created'),
      list: protectedProcedure.query(async () => ['note']),
    }),
    guest: t.router({
      redeem: publicProcedure.mutation(async () => 'redeemed'),
      status: publicProcedure.query(async () => 'open'),
    }),
  });
  const caller = (idempotencyKey?: string | null) =>
    router.createCaller({
      session: { user: { id: 'user-1' } },
      headers: new Headers(),
      idempotencyKey,
    } as Parameters<typeof router.createCaller>[0]);

  test('a present-but-blank header refuses instead of executing unclaimed', async () => {
    await expect(caller('   ').notes.create()).rejects.toThrow('Idempotency-Key must not be empty');
    await expect(caller('').notes.create()).rejects.toThrow('Idempotency-Key must not be empty');
  });

  test('a key on a protected query refuses; no key executes normally', async () => {
    await expect(caller('req-1').notes.list()).rejects.toThrow(
      'Idempotency-Key is only accepted on mutations',
    );
    expect(await caller(null).notes.list()).toEqual(['note']);
    expect(await caller(undefined).notes.create()).toBe('created');
  });

  test('a key on a public procedure refuses; no key executes normally', async () => {
    await expect(caller('req-1').guest.redeem()).rejects.toThrow(
      'Idempotency-Key is not accepted on guest.redeem',
    );
    await expect(caller('req-1').guest.status()).rejects.toThrow(
      'Idempotency-Key is not accepted on guest.status',
    );
    expect(await caller(null).guest.redeem()).toBe('redeemed');
    expect(await caller(null).guest.status()).toBe('open');
  });

  test('one header cannot claim a batched request', () => {
    expect(idempotencyBatchRefusal('/api/trpc/notes.create,notes.list', 'req-1')).toContain(
      'batched request of 2 operations',
    );
    expect(idempotencyBatchRefusal('/api/trpc/notes.create', 'req-1')).toBeNull();
    expect(idempotencyBatchRefusal('/api/trpc/notes.create,notes.list', null)).toBeNull();
    expect(idempotencyBatchRefusal('/api/mcp', 'req-1')).toBeNull();
  });
});
