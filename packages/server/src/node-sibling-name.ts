import { nodes } from '@dockflow/client/db/schema';
import { and, eq, isNull, ne, sql } from 'drizzle-orm';
import type { requireDb } from './procedure';

/**
 * Unique live sibling names (database.md §1): the partial unique
 * index `nodes_live_parent_lower_name_idx` on
 * `(owner_id, coalesce(parent_id, nil-uuid), lower(name)) WHERE
 * deleted_at IS NULL` is the enforcement; this module is how writers
 * stay inside it. Document-like sources may share a name freely —
 * their node identity rows may not — so every writer that creates or
 * renames a live node allocates the first free sibling name
 * (`Budget`, `Budget (2)`, …) under a per-owner advisory transaction
 * lock, which serialises allocators so the taken-set they read is
 * the taken-set they write against. Allocation excludes the writer's
 * own row, so re-syncing the same document recomputes the same
 * allocated name instead of suffixing itself on every save.
 */

type Db = ReturnType<typeof requireDb>;
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** First free sibling name for `desired` given lower-cased taken names. */
export function allocateNodeSiblingName(takenLower: ReadonlySet<string>, desired: string): string {
  const base = desired.trim() === '' ? 'Untitled' : desired;
  if (!takenLower.has(base.toLowerCase())) return base;
  for (let suffix = 2; ; suffix += 1) {
    const candidate = `${base} (${suffix})`;
    if (!takenLower.has(candidate.toLowerCase())) return candidate;
  }
}

/** Serialise sibling-name allocators for one owner until commit. */
export async function lockNodeSiblingScope(tx: Tx, ownerId: string): Promise<void> {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtext(${`dockflow-node-siblings:${ownerId}`}))`,
  );
}

/** Lower-cased live sibling names in one parent scope, minus `excludeId`. */
export async function liveSiblingNamesLower(
  tx: Tx,
  input: { ownerId: string; parentId: string | null; excludeId?: string },
): Promise<Set<string>> {
  const parentMatch =
    input.parentId === null ? isNull(nodes.parentId) : eq(nodes.parentId, input.parentId);
  const rows = await tx
    .select({ name: nodes.name })
    .from(nodes)
    .where(
      and(
        eq(nodes.ownerId, input.ownerId),
        parentMatch,
        isNull(nodes.deletedAt),
        input.excludeId ? ne(nodes.id, input.excludeId) : undefined,
      ),
    );
  return new Set(rows.map((row) => row.name.toLowerCase()));
}
