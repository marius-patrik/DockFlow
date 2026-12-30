/**
 * Lever B landing automation — pure decisions shared by land-all,
 * branch-hygiene, dispatch and merge-queue (2026-12-28:
 * landing/cleanup/sync automatic end-to-end, no manual
 * orchestration). Everything here is deterministic and unit-tested;
 * the scripts own the git/gh side effects.
 */
export interface TipFiles {
  branch: string;
  size: number;
  files: string[];
}

/**
 * Colour tips so tips sharing a file land in different batches
 * (their union merges never fight inside one batch), balancing
 * batch size secondarily. Greedy DSATUR-lite: most-constrained tip
 * first (highest overlap degree, then size), assign the
 * least-loaded colour with no file conflict; if every colour
 * conflicts, the least-conflicting/lightest colour wins (batch
 * count is a CI-wait budget, not a hard constraint).
 * Shared bookkeeping files (.agents tables, AGENTS.md, baselines)
 * are excluded from overlap: every tip touches them and they have
 * dedicated union resolvers — counting them would make the graph
 * a clique and colouring meaningless.
 */
export const OVERLAP_EXEMPT =
  /^(\.agents\/(TODO|BACKLOG|DECISIONS|AGENTS)\.md|.*-baseline\.(ya?ml|json)|ratchets-baseline\..*)$/;

/** Pile above this lands as ONE mega-batch (bisect bounds failure). */
export const MEGA_BATCH_THRESHOLD = 24;

export interface RateLimitVerdict {
  limited: boolean;
  /** Milliseconds to wait before retrying (0 when not limited). */
  waitMs: number;
  reason: string;
}
