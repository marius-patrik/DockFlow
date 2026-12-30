import { nodes } from '@dockflow/client/db/schema';
import { and, eq, lt, or, type SQL, sql } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import type { CreatorCursor } from './encode-creator-cursor';
import type { NodeBackfillKind } from './nodes-backfill';

/**
 * Shared WHERE for the creator lists (database.md §22):
 * owner scope, trashed identity rows anti-joined in SQL
 * before paging (the deterministic node id is computed by
 * `dockflow_legacy_node_id`, migration 0051 — a kind-panel
 * delete stamps `nodes.deleted_at` and the row leaves the
 * list without a post-fetch filter), and the keyset resume
 * strictly after the cursor tuple in the measured
 * `(updated_at, id)` desc order. Slide passes its pinned
 * expression (pinned lives in the deck JSON): a pinned
 * cursor continues into remaining pinned decks then all
 * unpinned; an unpinned cursor stays unpinned — and a
 * cursor without `pinned` fails closed there, since it
 * cannot have been minted by that list.
 */
export function creatorListWhere(input: {
  userId: PgColumn;
  updatedAt: PgColumn;
  id: PgColumn;
  ownerId: string;
  kind: NodeBackfillKind;
  cursor: CreatorCursor | null;
  pinned?: SQL<boolean>;
}): SQL {
  const { cursor } = input;
  const afterTuple = cursor
    ? or(
        lt(input.updatedAt, new Date(cursor.updatedAt)),
        and(eq(input.updatedAt, new Date(cursor.updatedAt)), lt(input.id, cursor.id)),
      )
    : undefined;
  let resume: SQL | undefined;
  if (cursor && input.pinned) {
    if (cursor.pinned === undefined) throw new Error('Invalid pagination cursor');
    resume = cursor.pinned
      ? or(sql`not (${input.pinned})`, and(input.pinned, afterTuple))
      : and(sql`not (${input.pinned})`, afterTuple);
  } else {
    resume = afterTuple;
  }
  return and(
    eq(input.userId, input.ownerId),
    sql`not exists (
      select 1 from ${nodes}
      where ${nodes.id} = dockflow_legacy_node_id(${input.ownerId}, ${input.kind}, ${input.id})
        and ${nodes.deletedAt} is not null
    )`,
    resume,
  ) as SQL;
}
