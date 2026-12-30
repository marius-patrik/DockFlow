import { sql } from 'drizzle-orm';
import { check, index, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { appSchema } from '../namespaces';
import { workspaces } from '../workspace-schema';
import { gitRepos } from './git-repos';

/**
 * Mirrored git refs (database.md §1, PLAN row 17): `name -> oid` for
 * every branch/tag/remote ref the repo scan reads, replaced wholesale
 * per repo on each scan so a deleted ref disappears from the mirror
 * in the same transaction that records the new set.
 */
export const GIT_REF_KINDS = ['branch', 'tag', 'remote', 'other'] as const;
export type GitRefKind = (typeof GIT_REF_KINDS)[number];

export const gitRefs = appSchema.table(
  'git_refs',
  {
    repoNodeId: uuid('repo_node_id')
      .notNull()
      .references(() => gitRepos.nodeId, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    oid: text('oid').notNull(),
    kind: text('kind').notNull().default('other'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.repoNodeId, table.name] }),
    index('git_refs_workspace_idx').on(table.workspaceId, table.repoNodeId),
    index('git_refs_oid_idx').on(table.oid),
    index('git_refs_name_idx').on(table.name),
    check('git_refs_name_nonempty', sql`length(btrim(${table.name})) > 0`),
    check('git_refs_oid_hex', sql`${table.oid} ~ '^[0-9a-f]{40}([0-9a-f]{24})?$'`),
    check('git_refs_kind', sql`${table.kind} in ('branch', 'tag', 'remote', 'other')`),
  ],
);

export type GitRef = typeof gitRefs.$inferSelect;
