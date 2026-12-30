import type { QueueEntry } from './land-queue-state';

/**
 * A clean pre-created slot branch carries no commits of its own: its
 * tip is the dev tip, or (dev has since moved) a first-parent dev
 * commit checked out in a worktree awaiting its agent. Such a
 * branch is an ancestor of dev, so merged-branch cleanup would
 * delete the slot under the agent about to start. A branch the
 * queue itself landed is real merged work and cleans up normally,
 * as does a merged tip off the first-parent chain (a slice merged
 * by merge commit) and a remote-only branch behind dev.
 */
export function isEmptyPreCreated(input: {
  shas: string[];
  devSha: string;
  firstParentDev: ReadonlySet<string>;
  hasWorktree: boolean;
  queueLanded: boolean;
}): boolean {
  if (input.queueLanded || input.shas.length === 0) return false;
  return input.shas.every(
    (sha) => sha === input.devSha || (input.hasWorktree && input.firstParentDev.has(sha)),
  );
}
