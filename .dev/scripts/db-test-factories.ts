/**
 * Per-domain factories for DB integration suites (database.md §20,
 * PLAN row 15): every builder mints process-unique natural keys, so
 * suites sharing one database never collide on shared mutable
 * fixtures; `withRollback` gives transaction-rollback isolation for
 * checks that must leave no rows behind. Scratch-database isolation
 * (schema-per-worker) is db-migration-replay-smoke.ts.
 */
let counter = 0;

export function factorySuffix(domain: string): string {
  counter += 1;
  return `${domain}-${process.pid}-${Date.now().toString(36)}-${counter}`;
}

export function makeUser(domain = 'dbtest') {
  const id = factorySuffix(domain);
  return { id, name: `DB Test ${id}`, email: `${id}@test.invalid`, emailVerified: true };
}

export function makeWorkspace(ownerId: string, kind: 'personal' | 'shared' = 'shared') {
  const suffix = factorySuffix('ws');
  return { ownerId, name: `Workspace ${suffix}`, slug: suffix, kind };
}

export function makeTrack(userId: string, workspaceId: string) {
  const suffix = factorySuffix('track');
  return {
    userId,
    workspaceId,
    title: `Track ${suffix}`,
    artist: 'Factory Artist',
    source: 'catalogue' as const,
    residency: 'remote' as const,
  };
}

export function makeNode(ownerId: string, workspaceId: string, kind = 'folder') {
  return { ownerId, workspaceId, kind, name: `Node ${factorySuffix('node')}` };
}

export function makeSearchChunk(userId: string, workspaceId: string, term: string) {
  return {
    userId,
    workspaceId,
    entityType: 'document',
    entityId: factorySuffix('entity'),
    chunkIndex: 0,
    title: `${term} title`,
    body: `body mentioning ${term} exactly once`,
  };
}

interface RollbackDb<Tx> {
  transaction: (fn: (tx: Tx) => Promise<void>) => Promise<void>;
}

/** Run `fn` in a transaction that always rolls back (§20 isolation). */
export async function withRollback<Tx>(
  db: RollbackDb<Tx>,
  fn: (tx: Tx) => Promise<void>,
): Promise<void> {
  const rollback = new Error('db-test-factories: intentional rollback');
  try {
    await db.transaction(async (tx) => {
      await fn(tx);
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }
}
