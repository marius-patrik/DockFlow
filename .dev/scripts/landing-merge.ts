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
