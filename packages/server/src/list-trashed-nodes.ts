import { and, asc, desc, eq, gt, isNotNull, lt, or } from 'drizzle-orm';
import { nodes } from './db/schema';
import { type Db, NODE_TRASH_LIST_MAX, type TrashedNode } from './node-trash';
import { requireOwner } from './node-trash-require-owner';

/** The owner's trash, most recently trashed first, bounded. */
export async function listTrashedNodes(
  db: Db,
  input: {
    ownerId: string;
    limit?: number;
    cursor?: { deletedAt: Date; id: string } | null;
  },
): Promise<TrashedNode[]> {
  requireOwner(input.ownerId);
  const limit = Math.min(
    NODE_TRASH_LIST_MAX,
    Math.max(1, Math.trunc(input.limit ?? NODE_TRASH_LIST_MAX)),
  );
  const rows = await db
    .select({
      id: nodes.id,
      kind: nodes.kind,
      name: nodes.name,
      parentId: nodes.parentId,
      version: nodes.version,
      deletedAt: nodes.deletedAt,
      updatedAt: nodes.updatedAt,
    })
    .from(nodes)
    .where(
      and(
        eq(nodes.ownerId, input.ownerId),
        isNotNull(nodes.deletedAt),
        // Keyset resume for (deletedAt desc, id asc).
        input.cursor
          ? or(
              lt(nodes.deletedAt, input.cursor.deletedAt),
              and(eq(nodes.deletedAt, input.cursor.deletedAt), gt(nodes.id, input.cursor.id)),
            )
          : undefined,
      ),
    )
    .orderBy(desc(nodes.deletedAt), asc(nodes.id))
    .limit(limit);
  return rows.flatMap((row) =>
    row.deletedAt === null ? [] : [{ ...row, deletedAt: row.deletedAt }],
  );
}
