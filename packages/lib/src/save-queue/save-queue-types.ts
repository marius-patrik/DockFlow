/**
 * Types for the revisioned save queue (.agents/notes/requirements/async-ownership.md).
 * Type-only file: the implementation lives in
 * `create-revisioned-save-queue.ts`.
 */

/** One save. Receives its revision; resolves when the save landed. */
export type SaveTask = (revision: number) => Promise<void>;

export interface RevisionedSaveQueue {
  /** Queue a save; returns its monotonic revision (1, 2, 3, …). */
  enqueue(task: SaveTask): number;
  /** Run the pending save now; resolves when the queue is idle. */
  flush(): Promise<void>;
  /** Drop the pending save (an in-flight save finishes). */
  cancelPending(): void;
  /**
   * Tombstone the queue: drop the pending save and bump the generation
   * so in-flight completions are recognisably stale. The next enqueue
   * starts a fresh generation. Returns the new generation.
   */
  invalidate(): number;
  /** True while `revision` belongs to the current generation. */
  isCurrent(revision: number): boolean;
  /** Last enqueued revision (0 before the first enqueue). */
  readonly revision: number;
  /** Last revision whose save completed in the current generation. */
  readonly savedRevision: number;
  /** True while a save is queued or running. */
  readonly pending: boolean;
}
