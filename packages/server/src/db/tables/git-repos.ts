import { sql } from 'drizzle-orm';
import { check, index, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { appSchema } from '../namespaces';
import { nodes } from '../nodes-schema';
import { workspaces } from '../workspace-schema';

/**
 * Git metadata mirror (database.md §1, PLAN row 17): git objects stay
 * in real git on disk; Postgres holds one `git_repos` subtype row per
 * repo node (storage path, default branch, HEAD oid, GitHub full
 * name) plus `git_refs`, populated by the repo scan
 * (`packages/server/src/git-repo-mirror.ts`) so repo lists and search
 * read rows instead of shelling out per read. `repo_id` is the
 * allowlisted selector id (`local:<name>` / `clone:<owner>/<repo>`);
 * one mirror row per (owner, repo_id).
 */
export const gitRepos = appSchema.table(
  'git_repos',
  {
    nodeId: uuid('node_id')
      .primaryKey()
      .references(() => nodes.id, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    repoId: text('repo_id').notNull(),
    storagePath: text('storage_path').notNull(),
    defaultBranch: text('default_branch'),
    headOid: text('head_oid'),
    githubFullName: text('github_full_name'),
    lastScannedAt: timestamp('last_scanned_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('git_repos_owner_repo_idx').on(table.ownerId, table.repoId),
    index('git_repos_workspace_idx').on(table.workspaceId, table.repoId),
    index('git_repos_github_full_name_idx').on(table.githubFullName),
    check('git_repos_repo_id_nonempty', sql`length(btrim(${table.repoId})) > 0`),
    check('git_repos_storage_path_nonempty', sql`length(btrim(${table.storagePath})) > 0`),
    check(
      'git_repos_head_oid_hex',
      sql`${table.headOid} is null or ${table.headOid} ~ '^[0-9a-f]{40}([0-9a-f]{24})?$'`,
    ),
  ],
);

export type GitRepo = typeof gitRepos.$inferSelect;
