import { layouts } from '@dockflow/client/db/schema';
import { CURRENT_PAYLOAD_SCHEMA_VERSION } from '@dockflow/client/db/schema-version';
import { and, eq, sql } from 'drizzle-orm';
import type { requireDb } from './procedure';

type Db = ReturnType<typeof requireDb>;

/**
 * Unconditional named-layout upsert for backup restore (§1): inserts
 * the named row or replaces its state with a version bump, under the
 * same per-(account, name) advisory lock the layouts router uses, so
 * a restore cannot race a shell save into a duplicate-name error.
 */
export async function upsertNamedLayout(
  db: Db,
  userId: string,
  name: string,
  state: Record<string, unknown>,
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`dockflow-layout:${userId}:${name.toLowerCase()}`}))`,
    );
    const [row] = await tx
      .select({ id: layouts.id })
      .from(layouts)
      .where(and(eq(layouts.userId, userId), sql`lower(${layouts.name}) = lower(${name})`))
      .limit(1);
    const updatedAt = new Date();
    if (row) {
      await tx
        .update(layouts)
        .set({
          state,
          schemaVersion: CURRENT_PAYLOAD_SCHEMA_VERSION,
          updatedAt,
          version: sql`${layouts.version} + 1`,
        })
        .where(eq(layouts.id, row.id));
    } else {
      await tx.insert(layouts).values({
        userId,
        name,
        state,
        schemaVersion: CURRENT_PAYLOAD_SCHEMA_VERSION,
        updatedAt,
      });
    }
  });
}
