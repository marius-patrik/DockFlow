/**
 * Shared landing mechanics for land-all.ts and merge-queue.ts
 * (.agents/AGENTS.md § Landing): one designated integrator merges
 * slice branches into `dev` locally, serially, 3-way, verifies the
 * batch once, then pushes `dev` directly. Pull requests serve
 * `dev`->`main` promotion, external contributions and risky
 * changes needing review; external PRs are never auto-merged, so
 * this module creates no PR and arms no auto-merge — flags asking
 * for PR landing are refused with the route that applies.
 *
 * Conflict resolution is a real 3-way merge. Union is reserved for
 * the named append-only files below and only when both sides are
 * pure additions against the merge base; every other conflict
 * (code, YAML, JSON scalars/arrays, Markdown, delete/modify,
 * binary) stays a conflict: that tip is held, the merge is
 * aborted, and the integrator resolves it once in the batch.
 * The PLAN table merges by item (todo-table.ts, keyed by item),
 * never a line union, and the database requirements checklist
 * merges semantically by checkbox title/clauses with counts
 * recomputed (database-requirements-merge.ts). A migration-number
 * collision (parallel slices claiming the same next number) is
 * renumbered mechanically inside the merge instead of holding
 * the tip for a manual renumber round (migration-renumber.ts).
 */
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  isDatabaseRequirementsPath,
  mergeDatabaseRequirements,
} from './database-requirements-merge';
import { isTodoPath } from './is-todo-path';
import { mergeFileText } from './merge-file';
import { mergeTodoTables } from './merge-todo-tables';
import {
  isMigrationCollisionPath,
  MIGRATIONS_DIR,
  type MigrationRenumberPlan,
  mergeFinalSnapshot,
  mergeMigrationJournal,
  planMigrationRenumber,
  rechainSnapshot,
  rewriteTagReferences,
} from './migration-renumber';
import { todoItemKey } from './todo-item-key';
import { todoRowNumber } from './todo-row-number';
import { parseTodoRows } from './todo-table-parse-todo-rows';

/** Repo the integrator lands in (temp repos in tests override). */
export function landingRoot(): string {
  return process.env.DOCKFLOW_LAND_ROOT ?? path.resolve(import.meta.dir, '../..');
}

/** Remote `dev` is pushed to directly. */
export function landingRemote(): string {
  return process.env.DOCKFLOW_LAND_REMOTE ?? 'origin';
}

/**
 * The named append-only files union may touch: the requests log
 * (one append-only file per day) and the what's-new entry parts
 * (entries only ever added). Everything else merges 3-way.
 */
export function isAppendOnlyPath(file: string): boolean {
  return (
    /^\.agents\/requests\/\d{4}-\d{2}-\d{2}\.md$/.test(file) ||
    /^packages\/client\/src\/lib\/help\/whats-new\/part-\d+\.ts$/.test(file)
  );
}

/**
 * Paths whose conflicts the landing rules resolve mechanically
 * (PLAN table merge, append-only union, database checklist
 * semantic merge, migration renumber). The land-queue forecast
 * passes a tip conflicting only here, and a tip held only here
 * requeues when dev advances (land-queue-state.ts) instead of
 * waiting for a new commit on its own branch.
 */
export function isRuleResolvedConflictPath(file: string): boolean {
  return (
    isTodoPath(file) ||
    isAppendOnlyPath(file) ||
    isDatabaseRequirementsPath(file) ||
    isMigrationCollisionPath(file)
  );
}

export const PR_LANDING_FLAGS = [
  '--pr',
  '--create-pr',
  '--open-pr',
  '--auto-merge',
  '--batches',
  '--parallel',
  '--speculative',
  '--no-speculative',
  '--serial',
  '--force-serial',
  '--squash',
  '--rebase',
  '--merge-method',
  '--head',
];

export type ResolveResult =
  { kind: 'resolved'; text: string; via: string } | { kind: 'conflict'; reason: string };

export const MISSING = Symbol('missing');

export type JsonMerge = { ok: true; value: unknown } | { ok: false };

export interface GitResult {
  code: number;
  out: string;
}

export interface MergeOutcome {
  ok: boolean;
  /** Files auto-resolved by the rules above. */
  resolvedFiles: string[];
  /** Files left in conflict (merge aborted, tree untouched). */
  conflictFiles: string[];
}

export interface LandResult {
  landed: string[];
  held: { branch: string; conflictFiles: string[] }[];
  /** dev was pushed to the remote (false: local-only repo). */
  pushed: boolean;
  error: string | null;
}

export interface LandOptions {
  root: string;
  remote: string;
  branches: string[];
  skipVerify: boolean;
  log: (message: string) => void;
  /** Local integration branch checked out in root (default dev). The
   * land-queue daemon uses integrator/dev in its own worktree so a
   * dirty main dev checkout never blocks landing; it still pushes
   * that branch to remote dev, never to a branch of its own name. */
  targetBranch?: string;
  /** Extra gates on the merged tree, before the push; return a failure or null. */
  beforePush?: ((dir: string) => Promise<string | null>) | undefined;
}
