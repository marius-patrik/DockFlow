import type { RollbackDb } from './db-test-factories';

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
