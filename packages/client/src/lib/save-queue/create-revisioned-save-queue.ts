import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import type { RevisionedSaveQueue, SaveTask } from './save-queue-types';

/**
 * The one save-sequencing pattern for the whole app
 * (.agents/notes/requirements/async-ownership.md): single-flight, coalescing (only the
 * newest queued save runs), monotonic revisions, and a generation
 * tombstone for delete/account-switch so stale completions are
 * recognisable and never resurrect or clobber newer state.
 */
export function createRevisionedSaveQueue(): RevisionedSaveQueue {
  let revision = 0;
  let savedRevision = 0;
  let generation = 0;
  let generationStartRevision = 0;
  let running: { revision: number; generation: number } | null = null;
  let queued: { revision: number; generation: number; task: SaveTask } | null = null;
  let idleWaiters: Array<{ resolve: () => void; reject: (error: unknown) => void }> = [];

  function settleIdle(error?: unknown) {
    if (running || queued) return;
    const waiters = idleWaiters;
    idleWaiters = [];
    for (const waiter of waiters) {
      if (error === undefined) waiter.resolve();
      else waiter.reject(error);
    }
  }

  function runNext() {
    if (running || !queued) return;
    const next = queued;
    queued = null;
    running = { revision: next.revision, generation: next.generation };
    fireAndForget(
      'run queued save',
      (async () => {
        let failure: unknown;
        let failed = false;
        try {
          await next.task(next.revision);
        } catch (error) {
          failed = true;
          failure = error;
        }
        running = null;
        if (!failed && next.generation === generation && next.revision > savedRevision) {
          savedRevision = next.revision;
        }
        runNext();
        settleIdle(failed && !queued ? failure : undefined);
      })(),
    );
  }

  return {
    enqueue(task) {
      revision += 1;
      queued = { revision, generation, task };
      runNext();
      return revision;
    },
    flush() {
      runNext();
      if (!running && !queued) return Promise.resolve();
      return new Promise<void>((resolve, reject) => {
        idleWaiters.push({ resolve, reject });
      });
    },
    cancelPending() {
      queued = null;
      settleIdle();
    },
    invalidate() {
      queued = null;
      generation += 1;
      generationStartRevision = revision;
      settleIdle();
      return generation;
    },
    isCurrent(candidate) {
      return candidate > generationStartRevision;
    },
    get revision() {
      return revision;
    },
    get savedRevision() {
      return savedRevision;
    },
    get pending() {
      return running !== null || queued !== null;
    },
  };
}
